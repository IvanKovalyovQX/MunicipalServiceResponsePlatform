import { describeError, systemClock } from '@msrp/service-kit';
import { rebuild } from './application/read-history.ts';
import { openPool } from './infrastructure/database.ts';
import { HistoryError, HttpHistory } from './infrastructure/http-history.ts';
import { PostgresFactStore } from './infrastructure/postgres-fact-store.ts';
import { readSources } from './settings.ts';

const { databaseUrl, complaintUrl, complaintToken } = readSources();
const pool = openPool(databaseUrl);
const store = new PostgresFactStore(pool);
const source = new HttpHistory(complaintUrl, complaintToken);
try {
  const { isComplete, complaints, closings } = await rebuild({ source, store, clock: systemClock });
  console.log(`Facts were built again: ${complaints} complaints, ${closings} closings`);
  if (!isComplete) {
    console.error('Some events of the history were refused, so it is not complete. See above');
    process.exitCode = 1;
  }
} catch (error) {
  const reason =
    error instanceof HistoryError
      ? `complaint-service gave no history (${error.code})`
      : 'the database failed';
  console.error(`Facts were not built again: ${reason}`);
  console.error(JSON.stringify(describeError(error)));
  process.exitCode = 1;
} finally {
  await pool.end();
}
