import 'dotenv/config';

import { checkPostgresStatus, runPostgresSmoke } from './verification';

async function main() {
  const status = await checkPostgresStatus();
  if (!status.ok) {
    throw new Error(`Postgres smoke requires migrated tables. Missing: ${status.missingTables.join(', ')}`);
  }

  const result = await runPostgresSmoke();
  console.log(`Postgres smoke passed for ${result.userId}. Verified ${result.verifiedJsonFields.join(', ')}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
