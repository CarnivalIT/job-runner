import { runSyncAxBridge } from './index.js';

runSyncAxBridge()
  .then(() => {
    process.exit(0);
  })
  .catch((err) => {
    console.error('CLI execution failed for syncAxBridge:', err);
    process.exit(1);
  });
