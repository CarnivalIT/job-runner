import { runSyncAxBridge } from '../tasks/syncAxBridge/index.js';
import { runSyncManufacturingBreakdown } from '../tasks/syncManufacturingBreakdown/index.js';
import { runUpdateInventory } from '../tasks/updateInventory/index.js';
import { runUpdateDimensions } from '../tasks/updateDimensions/index.js';
import { runLivedashPush } from '../tasks/livedashPush/index.js';
import { runLogbookUpdateDB } from '../tasks/logbookUpdateDB/index.js';
import { runStylesAge } from '../tasks/stylesAge/index.js';

export interface ScheduledJob {
  id: string;
  name: string;
  cronExpression: string;
  description: string;
  enabled: boolean;
  run: () => Promise<void>;
}

export const SCHEDULED_JOBS: ScheduledJob[] = [
  {
    id: 'update-inventory',
    name: 'Update Inventory',
    cronExpression: '0 7,12 * * 1-5', // Mon-Fri at 7:00 AM and 12:00 PM
    description: 'Synchronizes ERP inventory to stylesInformation API',
    enabled: true,
    run: runUpdateInventory,
  },
  // {
  //   id: 'update-dimensions',
  //   name: 'Update Product Dimensions',
  //   cronExpression: '0 6 * * 1-5', // Mon-Fri at 6:00 AM
  //   description: 'Synchronizes style sizes and color variations from ECORESPRODUCT',
  //   enabled: true,
  //   run: runUpdateDimensions,
  // },
  {
    id: 'livedash-push',
    name: 'LiveDash Metrics Push',
    cronExpression: '0 */2 * * 1-5', // Mon-Fri every 2 hours
    description: 'Extracts AvanceOEI, EficienciaColaborador, and EficienciaOperacion metrics and pushes to LiveDash',
    enabled: true, // Set to true when ready to enable in scheduler
    run: runLivedashPush,
  },
  // {
  //   id: 'logbook-sync',
  //   name: 'Logbook & Orders Sync (The Courier)',
  //   cronExpression: '0 13,19 * * 1-5', // Mon-Fri at 1:00 PM and 7:00 PM
  //   description: 'Extracts sales orders, tracking details, and order status from AX and SQL Server',
  //   enabled: false, // Set to true when ready to enable in scheduler
  //   run: runLogbookUpdateDB,
  // },
  {
    id: 'styles-age',
    name: 'Styles Age Calculation',
    cronExpression: '0 22 * * 1-5', // Every Monday to Friday at 10:00 PM
    description: 'Calculates style inventory aging from first entry cascade and enriches with CSV catalog',
    enabled: true,
    run: runStylesAge,
  },
  {
    id: 'sync-manufacturing-breakdown',
    name: 'Sync Manufacturing Breakdown',
    cronExpression: '59 23 * * *', // Every day at 11:59 PM
    description: 'Extracts daily manufacturing cost breakdown snapshots from Estilos.dbo.CostoTotales and pushes to Rentabilidad API',
    enabled: true,
    run: runSyncManufacturingBreakdown,
  },
  {
    id: 'sync-ax-bridge',
    name: 'Sync AX Bridge',
    cronExpression: '0 5 * * *', // Every day at 5:00 AM
    description: 'Extracts full ccvw_LiquidacionAX and ccvw_DiariosCobro views and pushes atomically to Data API Bridge',
    enabled: true,
    run: runSyncAxBridge,
  },
];
