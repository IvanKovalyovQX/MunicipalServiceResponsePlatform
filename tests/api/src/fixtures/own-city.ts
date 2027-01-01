import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { innerUrl, stackEnv } from '../../stack/env.ts';
import { CITY_A, unitsOf } from './people.ts';

export interface OwnCity {
  readonly id: string;
  /** Two districts with one building each. */
  readonly places: readonly { readonly districtId: string; readonly objectId: string }[];
  /** Nobody finds the city any more. */
  readonly close: () => Promise<void>;
}
const names = (uk: string, en: string) => JSON.stringify({ uk, en });
const inGeo = async <T>(work: (geo: pg.Client) => Promise<T>): Promise<T> => {
  const geo = new pg.Client({ connectionString: stackEnv().GEO_DATABASE_URL });
  await geo.connect();
  try {
    return await work(geo);
  } finally {
    await geo.end();
  }
};

/**
 * A published city with the initial catalog, for tests that change categories: others compare
 * those of the seeded cities. In the time zone of the first of them, unless said otherwise.
 */
export async function ownCity(timeZone?: string): Promise<OwnCity> {
  const id = randomUUID();
  const places = [0, 1].map(() => ({ districtId: randomUUID(), objectId: randomUUID() }));
  await inGeo(async (geo) => {
    await geo.query(
      `INSERT INTO city (id, name, timezone, boundary, status)
       SELECT $1, $2, coalesce($4, timezone), boundary, 'ACTIVE' FROM city WHERE id = $3`,
      [id, names('Власне місто', 'Own City'), CITY_A, timeZone ?? null],
    );
    for (const [index, { districtId, objectId }] of places.entries()) {
      await geo.query(
        `INSERT INTO district (id, city_id, name, boundary, status)
         SELECT $1, $2, $3, boundary, 'ACTIVE' FROM city WHERE id = $2`,
        [districtId, id, names(`Район ${index + 1}`, `District ${index + 1}`)],
      );
      await geo.query(
        `INSERT INTO geo_object (id, city_id, district_id, type, address, geometry, status, title,
           detail, title_kind)
         SELECT $1, $2, $3, type, address, geometry, status, title, detail, title_kind
         FROM geo_object WHERE city_id = $4 AND type = 'BUILDING' AND status = 'ACTIVE'
         ORDER BY id LIMIT 1`,
        [objectId, id, districtId, CITY_A],
      );
    }
    await geo.query('INSERT INTO map_release (id, city_id, published_at) VALUES ($1, $2, now())', [
      randomUUID(),
      id,
    ]);
  });
  const close = async () => {
    await inGeo((geo) => geo.query(`UPDATE city SET status = 'DISABLED' WHERE id = $1`, [id]));
  };
  return { id, places, close };
}

/** Another district, as a map import adds it. The catalog reads it within a second. */
export const addDistrict = (cityId: string, name: string) =>
  inGeo(async (geo) => {
    const id = randomUUID();
    await geo.query(
      `INSERT INTO district (id, city_id, name, boundary, status)
       SELECT $1, $2, $3, boundary, 'ACTIVE' FROM city WHERE id = $2`,
      [id, cityId, names(`Район ${name}`, `District ${name}`)],
    );
    return id;
  });

/** Five departments in both districts. Empty until the catalog has read the city. */
export const unitCount = (cityId: string) =>
  unitsOf(cityId).then(
    (units) => units.length,
    () => 0,
  );

export const renameDistrict = (districtId: string, { uk, en }: { uk: string; en: string }) =>
  inGeo((geo) =>
    geo.query('UPDATE district SET name = $2 WHERE id = $1', [districtId, names(uk, en)]),
  );

/** What a map import does: residents see the district or not. The catalog reads it within a second. */
export const showDistrict = (districtId: string, isShown: boolean) =>
  inGeo((geo) =>
    geo.query('UPDATE district SET status = $2 WHERE id = $1', [
      ...[districtId, isShown ? 'ACTIVE' : 'HIDDEN'],
    ]),
  );

/** An enabled city that is not on the public list, as before its first map import. */
export const withoutMap = (cityId: string) =>
  inGeo((geo) => geo.query('DELETE FROM map_release WHERE city_id = $1', [cityId]));

/** The internal list of geo-service, which has every city. */
export const askAllCities = (token = stackEnv().GEO_IDENTITY_TOKEN) =>
  fetch(`${innerUrl('geo')}/internal/cities`, { headers: { 'x-msrp-service-token': token } });
