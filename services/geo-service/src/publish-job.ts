import { dirname } from 'node:path';
import { describeError, requireEnv, systemClock } from '@msrp/service-kit';
import pg from 'pg';
import { MAP_DATA_VERSION } from './domain/map.ts';
import { runBoundaryPublication } from './map-import/boundary-publication.ts';
import { instanceOf, publicationTool } from './map-import/containers.ts';
import { jobConnection } from './map-import/job-session.ts';
import { checkOutside, storageSettings } from './map-import/outside.ts';
import { runPublication, type OutsideOptions } from './map-import/publication.ts';
import { markDownload } from './map-import/saved-data.ts';
import { UpdateFailure } from './map-import/source-check.ts';
import type { JobOutcome } from './map-import/supervisor.ts';
import { buildTiles, openStorage, putTiles } from './map-import/tiles.ts';

/** One publication, in a process of its own that `import-main.ts` starts and ends. */
const [id = '', holder = '', kind = ''] = process.argv.slice(2);
// Without the parent nobody would watch the limits.
process.on('disconnect', () => process.exit(1));

const folder = requireEnv('MAP_UPDATE_FOLDER');
const instance = instanceOf(dirname(folder));
const db = new pg.Client(jobConnection(requireEnv('GEO_DATABASE_URL'), id));
// Losing the connection fails the statement that runs.
db.on('error', () => undefined);

const unavailable = () => {
  throw new UpdateFailure('PUBLISH_UNAVAILABLE');
};

async function upload(files: ReadonlyMap<string, string>): Promise<void> {
  const storage = openStorage(storageSettings());
  try {
    await putTiles(files, requireEnv('TILES_BUCKET'), (command) => storage.send(command));
  } finally {
    storage.destroy();
  }
}

async function work(): Promise<JobOutcome> {
  try {
    await db.connect();
    const tool = publicationTool({ updateId: id, instance, uid: process.getuid?.() ?? 1_000 });
    const options: OutsideOptions = {
      ...{ update: { id, holder }, clock: systemClock },
      ready: () => checkOutside(instance).catch(unavailable),
      draw: (cityId, releaseId) => buildTiles(db, cityId, releaseId, `${folder}/tiles`, tool),
      upload: (files) => upload(files).catch(unavailable),
    };
    if (kind === 'borders') {
      await runBoundaryPublication(db, options);
      return { kind: 'done' };
    }
    const { isPublished, isSaved } = await runPublication(db, {
      ...{ ...options, dataVersion: MAP_DATA_VERSION },
      saveMark: (mark) => markDownload(folder, mark),
    });
    return { kind: 'done', ...(isPublished && !isSaved && { isUnsaved: true }) };
  } catch (error) {
    if (error instanceof UpdateFailure) {
      return { kind: 'failed', code: error.code, districts: error.districts };
    }
    // Without the message, which can repeat what the source or the database wrote.
    const { type, code } = describeError(error);
    const reason = { type, ...(code && { code }) };
    return { kind: 'failed', code: 'INTERNAL', districts: [], reason };
  }
}

const outcome = await work();
await db.end().catch(() => undefined);
process.send?.(outcome, () => process.exit(0));
