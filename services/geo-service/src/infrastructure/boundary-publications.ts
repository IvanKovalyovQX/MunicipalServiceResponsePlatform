import type pg from 'pg';
import type {
  BoundaryPublicationStore,
  Confirming,
  NewPublication,
} from '../application/boundary-publications.ts';
import { answered } from './admin-database.ts';
import { find, inLimits, lockCity } from './postgres-boundary-store.ts';
import { deadJobs, findMapUpdate, lockMapUpdates } from './postgres-map-update-store.ts';

export class PostgresBoundaryPublications implements BoundaryPublicationStore {
  constructor(private readonly pool: pg.Pool) {}

  read = (cityId: string) => answered(findMapUpdate(this.pool, cityId));

  confirming<T>(cityId: string, work: (confirming: Confirming) => Promise<T>): Promise<T | null> {
    return inLimits(this.pool, async (client) => {
      // First the city, then the jobs, as a change of the city does.
      const { rowCount } = await client.query(lockCity, [cityId]);
      const facts = rowCount ? await find(client, cityId) : null;
      if (!facts) return null;
      await lockMapUpdates(client);
      const found = await findMapUpdate(client, cityId);
      if (!found) return null;
      return work({
        ...{ facts, found, ...deadJobs(client) },
        confirm: (publication) => insert(client, cityId, publication),
      });
    });
  }
}

async function insert(
  client: pg.PoolClient,
  cityId: string,
  { id, confirmedBy, at, wanted }: NewPublication,
): Promise<void> {
  await client.query('DELETE FROM osm_import.boundary_publication WHERE city_id = $1', [cityId]);
  await client.query(
    `INSERT INTO osm_import.boundary_publication (city_id, id, state, draft_version, base,
       release_id, new_problems, confirmed_by, confirmed_at)
     VALUES ($1, $2, 'CONFIRMED', $3, $4, $5, $6, $7, $8)`,
    [
      ...[cityId, id, wanted.version, wanted.base, wanted.releaseId, wanted.newProblems],
      ...[confirmedBy, at],
    ],
  );
}
