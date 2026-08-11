import 'dotenv/config';

import { checkPostgresStatus } from './verification';

checkPostgresStatus()
  .then((status) => {
    if (!status.ok) {
      console.error(`Postgres check failed. Missing tables: ${status.missingTables.join(', ') || 'none'}`);
      process.exit(1);
    }

    console.log(`Postgres check passed. ${status.existingTables}/${status.requiredTables} required tables found.`);
  })
  .catch((error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
