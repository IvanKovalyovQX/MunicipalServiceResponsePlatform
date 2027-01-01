import { requireEnv, systemClock } from '@msrp/service-kit';
import pg from 'pg';
import { downloadForUpdate } from './map-import/download.ts';
import { JOB_DATABASE_LIMITS, jobName, runJob } from './map-import/job.ts';
import { UpdateFailure } from './map-import/source-check.ts';
import type { JobOutcome } from './map-import/supervisor.ts';

/** One update, in a process of its own that `import-main.ts` starts and ends. */
const [id = '', holder = ''] = process.argv.slice(2);
// Without the parent nobody would watch the limits.
process.on('disconnect', () => process.exit(1));

const db = new pg.Client({
  connectionString: requireEnv('GEO_DATABASE_URL'),
  application_name: jobName(id),
  options: Object.entries(JOB_DATABASE_LIMITS)
    .map(([name, ms]) => `-c ${name}=${ms}`)
    .join(' '),
});
// Losing the connection fails the statement that runs.
db.on('error', () => undefined);

async function work(): Promise<JobOutcome> {
  try {
    await db.connect();
    await runJob(db, {
      update: { id, holder },
      clock: systemClock,
      download: (city) =>
        downloadForUpdate(city, {
          url: requireEnv('OVERPASS_URL'),
          folder: requireEnv('MAP_UPDATE_FOLDER'),
        }),
    });
    return { kind: 'done' };
  } catch (error) {
    if (!(error instanceof UpdateFailure)) return null;
    return { kind: 'failed', code: error.code, districts: error.districts };
  }
}

const outcome = await work();
await db.end().catch(() => undefined);
if (outcome) process.send?.(outcome, () => process.exit(0));
else process.exit(1);
