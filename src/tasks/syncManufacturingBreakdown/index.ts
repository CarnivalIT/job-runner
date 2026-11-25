import axios from 'axios';
import mssql from 'mssql';
import { createConnectionPool } from '../../config/database.js';
import { ENV } from '../../config/env.js';
import { logger } from '../../utils/logger.js';
import type {
  RawSyncManufacturingBreakdownItem,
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

export async function runSyncManufacturingBreakdown(): Promise<void> {
  const startTime = new Date();
  logger.info('[syncManufacturingBreakdown] Starting daily Manufacturing Cost Breakdown sync...');

  let pool: mssql.ConnectionPool | undefined;
  try {
    pool = await createConnectionPool('ESTILOS');

    const result = await pool.request().query<RawSyncManufacturingBreakdownItem>(`
      SELECT
        [Id],
        [Estilo],
        [Materiales],
        [Corte],
        [Manufactura],
        [GastosOpe],
        [FechaMod]
      FROM dbo.CostoTotales
      WHERE [FechaMod] >= CAST(GETDATE() AS DATE)
        AND [FechaMod] < DATEADD(DAY, 1, CAST(GETDATE() AS DATE))
      ORDER BY [FechaMod] ASC, [Id] ASC
    `);

    const records = result.recordset;
    logger.info(`[syncManufacturingBreakdown] Fetched ${records.length} daily records from Estilos.dbo.CostoTotales.`);

    const payload: SyncManufacturingBreakdownPayloadItem[] = [];
    for (const item of records) {
      const style = (item.Estilo ?? '').trim();
      const registeredAt = toIsoDate(item.FechaMod);
      if (!style || !registeredAt) {
        continue;
      }

      payload.push({
        style,
        materialsCost: Number(item.Materiales ?? 0),
        cuttingCost: Number(item.Corte ?? 0),
        manufacturingCost: Number(item.Manufactura ?? 0),
        operatingExpensesCost: Number(item.GastosOpe ?? 0),
        registeredAt,
      });
    }

    if (payload.length === 0) {
      const durationSeconds = (new Date().getTime() - startTime.getTime()) / 1000;
      const msg = `[${startTime.toISOString()}] No new daily records found in Estilos.dbo.CostoTotales (${durationSeconds}s).`;
      logger.info(`[syncManufacturingBreakdown] ${msg}`);
      logger.logToFile('syncManufacturingBreakdown', msg);
      return;
    }

    const targetUrl = ENV.API.MANUFACTURING_BREAKDOWN_URL;
    logger.info(`[syncManufacturingBreakdown] Pushing ${payload.length} records to ${targetUrl}...`);

    const batches = chunkArray(payload, BATCH_SIZE);
    let totalInserted = 0;
    let totalSkipped = 0;

    for (let i = 0; i < batches.length; i++) {
      const body: SyncManufacturingBreakdownPayload = { records: batches[i]! };
      const response = await axios.post<{
        insertedCount?: number;
        skippedDuplicates?: number;
      }>(targetUrl, body, {
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': ENV.API.MANUFACTURING_BREAKDOWN_SYNC_KEY,
        },
        timeout: 60000,
      });

      totalInserted += response.data?.insertedCount ?? batches[i]!.length;
      totalSkipped += response.data?.skippedDuplicates ?? 0;
    }

    const endTime = new Date();
    const durationSeconds = (endTime.getTime() - startTime.getTime()) / 1000;

    const logMsg = `[${startTime.toISOString()}] Sent ${payload.length} records (${totalInserted} inserted, ${totalSkipped} skipped) in ${durationSeconds}s.`;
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
