import axios from 'axios';
import mssql from 'mssql';
import { createConnectionPool } from '../../config/database.js';
import { ENV } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import type {
  RawSyncManufacturingBreakdownItem,
  SyncManufacturingBreakdownOptions,
  SyncManufacturingBreakdownPayload,
  SyncManufacturingBreakdownPayloadItem,
} from './types.js';

const BATCH_SIZE = 500;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function toIsoDate(value: Date | string | null | undefined): string | null {
  if (!value) return null;
  const parsed = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

function toNullableNumber(value: number | null | undefined): number | null {
  if (value == null) return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export async function runSyncManufacturingBreakdown(
  options: SyncManufacturingBreakdownOptions = {}
): Promise<void> {
  const fullSync = Boolean(options.fullSync);
  const modeLabel = fullSync ? 'full backfill' : 'daily';
  const startTime = new Date();
  logger.info(`[syncManufacturingBreakdown] Starting ${modeLabel} Manufacturing Cost Breakdown sync...`);

  let pool: mssql.ConnectionPool | undefined;
  try {
    pool = await createConnectionPool('ESTILOS');

    const dateFilter = fullSync
      ? ''
      : `WHERE [FechaMod] >= CAST(GETDATE() AS DATE)
        AND [FechaMod] < DATEADD(DAY, 1, CAST(GETDATE() AS DATE))`;

    const result = await pool.request().query<RawSyncManufacturingBreakdownItem>(`
      SELECT
        [Id],
        [Clasificacion],
        [Estilo],
        [Materiales],
        [Corte],
        [Manufactura],
        [Minutos],
        [CostoMinuto],
        [GastosOpe],
        [FechaMod]
      FROM dbo.CostoTotales
      ${dateFilter}
      ORDER BY [FechaMod] ASC, [Id] ASC
    `);

    const records = result.recordset;
    logger.info(`[syncManufacturingBreakdown] Fetched ${records.length} ${modeLabel} records from Estilos.dbo.CostoTotales.`);

    const payload: SyncManufacturingBreakdownPayloadItem[] = [];
    for (const item of records) {
      const style = (item.Estilo ?? '').trim();
      const registeredAt = toIsoDate(item.FechaMod);
      if (!style || !registeredAt) {
        continue;
      }

      const cleanClassification = (item.Clasificacion ?? '').trim() || null;

      payload.push({
        classification: cleanClassification,
        style,
        materialsCost: Number(item.Materiales ?? 0),
        cuttingCost: Number(item.Corte ?? 0),
        manufacturingCost: Number(item.Manufactura ?? 0),
        minutes: toNullableNumber(item.Minutos),
        costPerMinute: toNullableNumber(item.CostoMinuto),
        operatingExpenses: toNullableNumber(item.GastosOpe),
        registeredAt,
      });
    }

    if (payload.length === 0) {
      const durationSeconds = (new Date().getTime() - startTime.getTime()) / 1000;
      const msg = `[${startTime.toISOString()}] No ${modeLabel} records found in Estilos.dbo.CostoTotales (${durationSeconds}s).`;
      logger.info(`[syncManufacturingBreakdown] ${msg}`);
      logger.logToFile('syncManufacturingBreakdown', msg);
      return;
    }

    const targetUrl = ENV.API.MANUFACTURING_BREAKDOWN_URL;
    logger.info(`[syncManufacturingBreakdown] Pushing ${payload.length} records to ${targetUrl}...`);

    const batches = chunkArray(payload, BATCH_SIZE);
    let totalInserted = 0;
    let totalUpdated = 0;
    let totalSkipped = 0;

    for (let i = 0; i < batches.length; i++) {
      const body: SyncManufacturingBreakdownPayload = { records: batches[i]! };
      const response = await axios.post<{
        insertedCount?: number;
        updatedCount?: number;
        skippedDuplicates?: number;
      }>(targetUrl, body, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ENV.API.MANUFACTURING_BREAKDOWN_SYNC_KEY,
        },
        timeout: 60000,
      });

      totalInserted += response.data?.insertedCount ?? 0;
      totalUpdated += response.data?.updatedCount ?? 0;
      totalSkipped += response.data?.skippedDuplicates ?? 0;
    }

    const endTime = new Date();
    const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;

    const logMsg = `[${startTime.toISOString()}] [${modeLabel}] Sent ${payload.length} records (${totalInserted} inserted, ${totalUpdated} updated, ${totalSkipped} skipped) in ${durationSeconds}s.`;
    logger.logToFile('syncManufacturingBreakdown', logMsg);
    logger.success(`[syncManufacturingBreakdown] ${logMsg}`);
  } catch (err) {
    logger.error('[syncManufacturingBreakdown] Task encountered an error:', err);
    logger.logToFile('syncManufacturingBreakdown', `[${new Date().toISOString()}] Error: ${err}`);
    throw err;
  } finally {
    if (pool) {
      await pool.close();
    }
  }
}
