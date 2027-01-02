import type {
  BoundaryChanges,
  BoundaryDraft,
  CityBoundaryPublication,
  ConfirmBoundaryDraft,
} from '@msrp/contracts';
import { stackEnv } from '../../stack/env.ts';
import { expectSchema } from '../openapi.ts';
import { area, readChanges } from './boundary-changes.ts';
import { saveDraft, type BoundaryCity, type Outlines } from './boundary-city.ts';
import { inGeo } from './map-update.ts';
import { expect } from './test.ts';
import type { Visitor } from './visitor.ts';
import { holding } from './waiting-city.ts';

type Place = Pick<BoundaryCity, 'path'>;

/** The shared border of West and East at `x`, in both districts. */
export const border = (
  { districts: [west, east] }: Pick<BoundaryCity, 'districts'>,
  x: number,
): Outlines => ({ [west!]: area(0, 0, x, 400), [east!]: area(x, 0, 800 - x, 400) });

/** What an admin has seen: the draft, its changes and how many problems are new. */
export interface Seen {
  readonly draft: BoundaryDraft;
  readonly changes: BoundaryChanges;
  readonly wanted: ConfirmBoundaryDraft;
}
export async function seen(
  visitor: Visitor,
  city: BoundaryCity,
  outlines: Outlines,
): Promise<Seen> {
  const draft = await saveDraft(visitor, city, outlines);
  const changes = await readChanges(visitor, city, draft);
  const { version, base, releaseId } = changes;
  const newProblems = draft.problems!.newTotal;
  return { draft, changes, wanted: { version, base, releaseId, newProblems } };
}

export async function readPublication(
  visitor: Visitor,
  { path }: Place,
): Promise<CityBoundaryPublication> {
  const answer = await visitor.get(`${path}/publication`, 200);
  expect(answer.headers()['cache-control']).toBe('no-store');
  const text = await answer.text();
  // It is asked every few seconds, so it never has an outline.
  expect(text).not.toContain('coordinates');
  return expectSchema('CityBoundaryPublication', JSON.parse(text));
}
export const sendConfirmation = (
  visitor: Visitor,
  { path }: Place,
  body: object,
  expected?: number,
) => visitor.post(`${path}/publication`, body, expected);
/** Accepted. Returns the ID of the publication. */
export async function confirm(
  visitor: Visitor,
  city: Place,
  wanted: ConfirmBoundaryDraft,
): Promise<string> {
  const answer = await sendConfirmation(visitor, city, wanted, 202);
  const { publication } = expectSchema('CityBoundaryPublication', await answer.json());
  expect(publication).toMatchObject({ confirmedByMe: true });
  return publication!.id;
}
/** The state as soon as it is this one. */
export async function untilState(
  visitor: Visitor,
  city: Place,
  wanted: Partial<NonNullable<CityBoundaryPublication['publication']>>,
): Promise<void> {
  const state = async () => (await readPublication(visitor, city)).publication;
  await expect.poll(state, { timeout: 60_000, intervals: [200] }).toMatchObject(wanted);
}
/** Waits for the end, whatever it is. */
export async function publicationEnded(visitor: Visitor, city: Place) {
  const state = async () => (await readPublication(visitor, city)).publication?.state;
  await expect
    .poll(state, { timeout: 90_000, intervals: [300] })
    .not.toMatch(/CONFIRMED|PUBLISHING/);
  return (await readPublication(visitor, city)).publication!;
}

export interface BoundaryEntry {
  readonly id: string;
  readonly actor_id: string;
  readonly old_value: { readonly releaseId: string; readonly districts: readonly object[] };
  readonly new_value: Record<string, unknown>;
}
export const logEntries = (cityId: string) =>
  inGeo<BoundaryEntry>(
    `SELECT id, actor_id, old_value, new_value FROM boundary_log WHERE city_id = $1
     ORDER BY created_at`,
    [cityId],
  );
export const draftRows = (cityId: string) =>
  inGeo(
    `SELECT b::text AS draft, (SELECT json_agg(d::text ORDER BY district_id)
       FROM boundary_draft_district d WHERE d.city_id = b.city_id) AS districts
     FROM boundary_draft b WHERE city_id = $1`,
    [cityId],
  );

/** Keeps a publication from going on, at one of two places. */
export function publicationHold() {
  const { hold, letGo } = holding(() => stackEnv().GEO_DATABASE_URL);
  return {
    letGo,
    /** As another import does: the job has begun, but holds neither the city nor its draft. */
    beforeStart: () => hold(`SELECT pg_advisory_lock(hashtext('osm-import'))`),
    /** Everything is done and the map is drawn. Only the release is not written. */
    beforeRelease: () => hold('LOCK TABLE map_release IN EXCLUSIVE MODE', [], null),
  };
}
