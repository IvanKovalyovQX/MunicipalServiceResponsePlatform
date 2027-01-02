import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { MAP_UPDATES } from '../stack/env.ts';
import { districtOf, keep, releaseOfBorders } from './fixtures/kept-district.ts';
import { inGeo, readUpdate, report, requests } from './fixtures/map-update.ts';
import { requestSearch } from './fixtures/map.ts';
import { changed } from './fixtures/new-city.ts';
import {
  age,
  filesOf,
  newestOf,
  outdatedIds,
  renew,
  savedOf,
  unage,
  untilSaved,
} from './fixtures/panel-renewal.ts';
import { rootVisitor } from './fixtures/people.ts';
import { expect, test } from './fixtures/test.ts';
import type { Visitor } from './fixtures/visitor.ts';
import { closeAll, fullData, newMapCity, publishMap } from './fixtures/waiting-city.ts';

/** stage3-edited-borders AC-06. Its command renews every outdated city of the panel. */
test.describe.configure({ mode: 'serial', timeout: 240_000 });
const EAST = 'Східний район';
const made: string[] = [];
let admin: Visitor;
let root: Visitor;
let cityId: string;

test.beforeAll(async () => {
  [admin, root] = await Promise.all([rootVisitor('adminPanel'), rootVisitor()]);
  expect(await outdatedIds()).toEqual([]);
  cityId = (await newMapCity(admin, made, fullData())).id;
  await publishMap(admin, cityId);
  await untilSaved(cityId);
  // Search is for open cities only.
  await changed(admin, cityId, { enabled: true });
  await expect.poll(searchStatus, { timeout: 30_000, intervals: [300] }).toBe(200);
  await keep((await districtOf(cityId, EAST)).id, [350, 800]);
});
test.afterAll(async () => {
  for (const id of made) await unage(id);
  await closeAll(admin, made);
});
const searchStatus = async () =>
  (await requestSearch(root.api, 'Центральна 3', { cityId })).status();
const dataOf = async () =>
  (
    await inGeo<{ data_release_id: string | null }>(
      'SELECT data_release_id FROM map_release WHERE city_id = $1 ORDER BY published_at DESC LIMIT 1',
      [cityId],
    )
  )[0]!.data_release_id;
const markOf = async () =>
  JSON.parse((await filesOf(savedOf(cityId)))['release.json']!) as Record<string, string>;

test('stage3-edited-borders AC-06 (report and renewal) ADM-02 ADM-04 G-3: after a release of borders the city is renewed from its saved data', async () => {
  await report(admin, cityId);
  expect((await readUpdate(admin, cityId)).update?.state).toBe('READY');
  const east = await districtOf(cityId, EAST);
  for (const round of [1, 2]) {
    const old = await newestOf(cityId);
    const borders = await releaseOfBorders(cityId);
    expect(await dataOf()).toBe(old.id);
    expect((await readUpdate(admin, cityId)).update?.state).toBe('OUT_OF_DATE');
    await age(cityId);
    expect(await outdatedIds()).toEqual([cityId]);
    const asked = (await requests()).length;
    const { code, output } = await renew();
    expect(code, output).toBe(0);
    expect(output, `round ${round}`).toContain(
      'Cities added in the panel: 1 updated, 0 not updated',
    );
    expect((await requests()).length).toBe(asked);

    const fresh = await newestOf(cityId);
    expect(fresh.id).not.toBe(borders);
    expect([fresh.update_id, fresh.data_date]).toEqual([old.update_id, old.data_date]);
    expect(await dataOf()).toBeNull();
    expect(await markOf()).toEqual({ cityId, releaseId: fresh.id });
    expect(await outdatedIds()).toEqual([]);
    expect(await searchStatus()).toBe(200);
    expect(await districtOf(cityId, EAST)).toEqual(east);
  }
});

test('stage3-edited-borders AC-06 (the move of a download) ADM-04 G-3: a download that a release of borders overtook is still saved', async () => {
  const data = await newestOf(cityId);
  await releaseOfBorders(cityId);
  // Complete before the import process can see it.
  const place = await mkdtemp(`${tmpdir()}/msrp-kept-`);
  const work = new URL(`${randomUUID()}/`, MAP_UPDATES);
  await cp(savedOf(cityId), `${place}/download`, { recursive: true });
  await writeFile(`${place}/download/extra.json`, '{}');
  await writeFile(`${place}/download/release.json`, JSON.stringify({ cityId, releaseId: data.id }));
  await rename(`${place}/download`, work);
  await rm(place, { recursive: true });
  await expect.poll(() => existsSync(work), { timeout: 30_000, intervals: [200] }).toBe(false);
  expect((await filesOf(savedOf(cityId)))['extra.json']).toBe('{}');
  expect(await markOf()).toEqual({ cityId, releaseId: data.id });
});
