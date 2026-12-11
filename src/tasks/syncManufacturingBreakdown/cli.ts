import { runSyncManufacturingBreakdown } from './index.js';

const fullSync = process.argv.includes('--all');

runSyncManufacturingBreakdown({ fullSync })
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('CLI execution failed for syncManufacturingBreakdown:', err);
    process.exit(1);
  });
