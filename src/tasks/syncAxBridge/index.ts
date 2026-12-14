import axios from 'axios';
import mssql from 'mssql';
import { createConnectionPool } from '../../config/database.js';
import { ENV } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import type {
  AxBridgeSyncPayload,
  AxBridgeSyncResponse,
  DiarioCobroPayloadItem,
  LiquidacionAXPayloadItem,
  RawDiarioCobroItem,
  RawLiquidacionAXItem,
} from './types.js';

const SAFE_DB_NAME_REGEX = /^[A-Za-z0-9_]+$/;

function assertSafeDbName(dbName: string, envVarName: string): string {
  const trimmed = dbName.trim();
  if (!trimmed) {
    throw new Error(`Missing required environment variable: ${envVarName}`);
  }
  if (!SAFE_DB_NAME_REGEX.test(trimmed)) {
    throw new Error(`Invalid SQL database identifier in ${envVarName}: "${trimmed}"`);
  }
  return trimmed;
}

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function toSafeNumber(value: number | null | undefined): number {
  if (value == null) return 0;
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

export async function runSyncAxBridge(): Promise<void> {
  const startTime = new Date();
  logger.info('[syncAxBridge] Starting full daily sync for ccvw_LiquidacionAX & ccvw_DiariosCobro...');

  if (!ENV.DB.AX_BRIDGE_SERVER.trim()) {
    throw new Error('Missing required environment variable: AX_BRIDGE_DB_SERVER');
  }
  const dbLiquidacion = assertSafeDbName(
    ENV.DB.AX_BRIDGE_DB_LIQUIDACION,
    'AX_BRIDGE_DB_LIQUIDACION'
  );
  const dbDiarios = assertSafeDbName(
    ENV.DB.AX_BRIDGE_DB_DIARIOS,
    'AX_BRIDGE_DB_DIARIOS'
  );
  if (!ENV.API.DATA_API_BRIDGE_SYNC_KEY.trim()) {
    throw new Error('Missing required environment variable: DATA_API_BRIDGE_SYNC_KEY');
  }

  let pool: mssql.ConnectionPool | undefined;
  let liquidaciones: LiquidacionAXPayloadItem[] = [];
  let diariosCobro: DiarioCobroPayloadItem[] = [];

  try {
    pool = await createConnectionPool('AX_BRIDGE');

    const [liqResult, diariosResult] = await Promise.all([
      pool.request().query<RawLiquidacionAXItem>(`
        SET DATEFORMAT dmy;
        SELECT
          [Cliente],
          [Nota],
          [MontoNota],
          [NotaUUID],
          [Asiento],
          [Fecha],
          [INVOICE],
          [FacUUID],
          [FacAsiento],
          [Monto]
        FROM [${dbLiquidacion}].dbo.ccvw_LiquidacionAX
      `),
      pool.request().query<RawDiarioCobroItem>(`
        SET DATEFORMAT dmy;
        SELECT
          [Fecha],
          [NLD],
          [Cliente],
          [DCC],
          [Asiento],
          [Factura],
          [FacUUID],
          [Cedito]
        FROM [${dbDiarios}].dbo.ccvw_DiariosCobro
      `),
    ]);

    logger.info(
      `[syncAxBridge] Extracted ${liqResult.recordset.length} liquidaciones and ${diariosResult.recordset.length} diarios de cobro.`
    );

    liquidaciones = liqResult.recordset.reduce<LiquidacionAXPayloadItem[]>((acc, row) => {
      const cliente = (row.Cliente ?? '').trim();
      const nota = (row.Nota ?? '').trim();
      const fecha = toIsoDate(row.Fecha);
      if (!cliente || !nota || !fecha) {
        return acc;
      }
      acc.push({
        cliente,
        nota,
        montoNota: toSafeNumber(row.MontoNota),
        notaUuid: (row.NotaUUID ?? '').trim(),
        asiento: (row.Asiento ?? '').trim(),
        fecha,
        invoice: (row.INVOICE ?? '').trim(),
        facUuid: (row.FacUUID ?? '').trim(),
        facAsiento: (row.FacAsiento ?? '').trim(),
        monto: toSafeNumber(row.Monto),
      });
      return acc;
    }, []);

    diariosCobro = diariosResult.recordset.reduce<DiarioCobroPayloadItem[]>((acc, row) => {
      const cliente = (row.Cliente ?? '').trim();
      const fecha = toIsoDate(row.Fecha);
      if (!cliente || !fecha) {
        return acc;
      }
      acc.push({
        fecha,
        nld: (row.NLD ?? '').trim(),
        cliente,
        dcc: (row.DCC ?? '').trim(),
        asiento: (row.Asiento ?? '').trim(),
        factura: (row.Factura ?? '').trim(),
        facUuid: (row.FacUUID ?? '').trim(),
        credito: toSafeNumber(row.Cedito),
      });
      return acc;
    }, []);
  } finally {
    if (pool) {
      await pool.close();
    }
  }

  try {
    const targetUrl = `${ENV.API.DATA_API_BRIDGE_URL}/api/v1/ingest/ax-sync`;
    logger.info(
      `[syncAxBridge] Pushing atomic transaction (${liquidaciones.length} liquidaciones, ${diariosCobro.length} diariosCobro) to ${targetUrl}...`
    );

    const body: AxBridgeSyncPayload = {
      liquidaciones,
      diariosCobro,
    };

    const response = await axios.post<AxBridgeSyncResponse>(targetUrl, body, {
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': ENV.API.DATA_API_BRIDGE_SYNC_KEY,
      },
      timeout: 180000,
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    const durationSeconds = (new Date().getTime() - startTime.getTime()) / 1000;
    const liqStats = response.data?.liquidaciones;
    const diarioStats = response.data?.diariosCobro;

    const logMsg = `[${startTime.toISOString()}] Atomic sync OK in ${durationSeconds}s — liquidaciones(inserted=${liqStats?.inserted ?? liquidaciones.length}, dedup=${liqStats?.deduplicated ?? 0}), diariosCobro(inserted=${diarioStats?.inserted ?? diariosCobro.length}, dedup=${diarioStats?.deduplicated ?? 0}).`;
    logger.logToFile('syncAxBridge', logMsg);
    logger.success(`[syncAxBridge] ${logMsg}`);
  } catch (err) {
    logger.error('[syncAxBridge] Task encountered an error:', err);
    logger.logToFile('syncAxBridge', `[${new Date().toISOString()}] Error: ${err}`);
    throw err;
  }
}
