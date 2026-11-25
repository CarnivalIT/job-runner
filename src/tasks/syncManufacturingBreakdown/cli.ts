import { runSyncManufacturingBreakdown } from './index.js';

runSyncManufacturingBreakdown()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('CLI execution failed for syncManufacturingBreakdown:', err);
    process.exit(1);
  });
