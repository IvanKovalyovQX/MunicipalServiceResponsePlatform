import { expect, test } from 'vitest';
import { IncompleteReadError, type PreparedCity } from '../domain/published.ts';
import type { CatalogWriter, PublishedCities } from './catalog.ts';
import { synchronise } from './synchronise.ts';

const clock = { now: () => new Date('2027-01-01T10:00:00Z') };
const district = { id: 'district-1', name: { uk: 'Район', en: 'District' } };
const waiting = (id: string): PreparedCity => ({ id, districts: [district] });

interface Given {
  readonly open?: readonly string[];
  readonly prepared?: readonly PreparedCity[] | Error;
  /** What fails, by the name of the step as it is recorded. */
  readonly failing?: Readonly<Record<string, Error>>;
}
/** One run. `steps` is everything that was read and written, in its order. */
async function run({ open = [], prepared = [], failing = {} }: Given) {
  const steps: string[] = [];
  const step = <T>(name: string, answer: T): Promise<T> => {
    steps.push(name);
    const failure = failing[name];
    return failure ? Promise.reject(failure) : Promise.resolve(answer);
  };
  const published: PublishedCities = {
    preparedCities: () =>
      step('read prepared', prepared).then((answer) => {
        if (answer instanceof Error) throw answer;
        return [...answer];
      }),
    cityIds: () => step('read list', [...open]),
    districts: (id) => step(`read ${id}`, [district]),
  };
  const writer: CatalogWriter = {
    applyCityList: (ids) => step(`list ${ids.join()}`, undefined),
    applyCity: (id) => step(`open ${id}`, undefined),
    applyPreparedCity: ({ id }) => step(`prepare ${id}`, undefined),
    keepPrepared: (ids) => step(`keep ${ids.join()}`, undefined),
    markSynced: () => step('ready', undefined),
  };
  const exclusively = (work: (writer: CatalogWriter) => Promise<void>) =>
    work(writer).then(() => step('unlock', true));
  return { outcome: await synchronise(published, { exclusively }, clock), steps };
}

test('stage3-new-city-catalog AC-09 (order of a run) ADM-01: cities that wait are read before the public list and saved after the open ones', async () => {
  const { outcome, steps } = await run({ open: ['a'], prepared: [waiting('p')] });
  expect(steps).toEqual([
    ...['read prepared', 'read list', 'list a', 'read a', 'open a', 'ready'],
    ...['prepare p', 'keep a,p', 'unlock'],
  ]);
  expect(outcome).toEqual({ outcome: 'APPLIED', cities: 1, applied: 1, prepared: 1 });
});

test('stage3-new-city-catalog AC-09 (on both lists) ADM-01: a city opened between the two readings is open', async () => {
  const { outcome, steps } = await run({ open: ['a', 'p'], prepared: [waiting('p')] });
  expect(steps).toContain('open p');
  expect(steps).not.toContain('prepare p');
  expect(outcome).toEqual({ outcome: 'APPLIED', cities: 2, applied: 2 });
});

test('stage3-new-city-catalog AC-07 (on neither list) ADM-01: a city that is opened and disabled between two runs is kept by none', async () => {
  const before = await run({ open: ['a'], prepared: [waiting('p')] });
  expect(before.steps).toContain('keep a,p');
  const after = await run({ open: ['a'] });
  expect(after.steps).toContain('keep a');
  expect(after.outcome).toEqual({ outcome: 'APPLIED', cities: 1, applied: 1 });
});

test.each([
  ['unreachable', new IncompleteReadError('UNREACHABLE'), { reason: 'UNREACHABLE' }],
  ['too slow', new IncompleteReadError('TIMEOUT'), { reason: 'TIMEOUT' }],
  ['refused', new IncompleteReadError('STATUS', 401), { reason: 'STATUS', status: 401 }],
  ['not there', new IncompleteReadError('NOT_FOUND', 404), { reason: 'NOT_FOUND', status: 404 }],
  ['of a wrong shape', new IncompleteReadError('INVALID'), { reason: 'INVALID' }],
])(
  'stage3-new-city-catalog AC-09 (reading fails) DF-04: a list of waiting cities that is %s changes nothing for the open ones',
  async (_name, error, reason) => {
    const { outcome, steps } = await run({ open: ['a'], prepared: error });
    expect(steps).toEqual([
      ...['read prepared', 'read list', 'list a', 'read a', 'open a', 'ready', 'unlock'],
    ]);
    expect(outcome).toEqual({
      ...{ outcome: 'APPLIED', cities: 1, applied: 1 },
      failures: [{ prepared: true, ...reason }],
    });
  },
);

test('stage3-new-city-catalog AC-09 (just opened, steps only) DF-04: a city whose districts cannot be read stays as it is, its mark too', async () => {
  const failing = { 'read p': new IncompleteReadError('TIMEOUT') };
  const { outcome, steps } = await run({
    ...{ open: ['a', 'p'], prepared: [waiting('p')], failing },
  });
  expect(steps).toContain('keep a,p,p');
  for (const step of ['open p', 'prepare p']) expect(steps).not.toContain(step);
  expect(outcome).toEqual({
    ...{ outcome: 'APPLIED', cities: 2, applied: 1 },
    failures: [{ cityId: 'p', reason: 'TIMEOUT' }],
  });
});

test('stage3-new-city-catalog AC-09 (saving fails) DF-04: the other cities are still saved, and the log has no text of the error', async () => {
  const secret = new Error('name of the city');
  const given = { open: ['a'], prepared: [waiting('p'), waiting('q')] };
  const { outcome, steps } = await run({ ...given, failing: { 'prepare p': secret } });
  expect(steps.slice(-4)).toEqual(['prepare p', 'prepare q', 'keep a,p,q', 'unlock']);
  expect(outcome).toMatchObject({
    ...{ outcome: 'APPLIED', cities: 1, applied: 1, prepared: 1 },
    failures: [{ cityId: 'p', prepared: true, reason: 'ERROR' }],
  });
  const marks = await run({ ...given, failing: { 'keep a,p,q': secret } });
  expect(marks.outcome).toMatchObject({
    ...{ outcome: 'APPLIED', prepared: 2, failures: [{ prepared: true, reason: 'ERROR' }] },
  });
  for (const one of [outcome, marks.outcome]) {
    expect(JSON.stringify(one)).not.toContain(secret.message);
  }
});

test('stage3-new-city-catalog AC-09 (late error) DF-04: an error after the open cities were saved is reported, and the run stays successful', async () => {
  const failing = { unlock: new Error('connection lost') };
  const { outcome, steps } = await run({ open: ['a'], prepared: [waiting('p')], failing });
  expect(steps.slice(-2)).toEqual(['keep a,p', 'unlock']);
  expect(outcome).toMatchObject({ outcome: 'APPLIED', applied: 1, prepared: 1 });
  expect(outcome.failures).toHaveLength(1);
});

test('stage3-new-city-catalog AC-09 (public list fails) DF-04: nothing is saved without the public list', async () => {
  const failing = { 'read list': new IncompleteReadError('UNREACHABLE') };
  const { outcome, steps } = await run({ prepared: [waiting('p')], failing });
  expect(steps).toEqual(['read prepared', 'read list']);
  expect(outcome).toMatchObject({ outcome: 'FAILED', failures: [{ reason: 'UNREACHABLE' }] });
});

test('stage3-new-city-catalog AC-09 (readiness) DF-04: a waiting city does not make a failed run successful', async () => {
  const failing = { 'read a': new IncompleteReadError('TIMEOUT') };
  const { outcome, steps } = await run({ open: ['a'], prepared: [waiting('p')], failing });
  expect(steps).toContain('prepare p');
  expect(steps).not.toContain('ready');
  expect(outcome).toMatchObject({ outcome: 'FAILED', cities: 1, applied: 0, prepared: 1 });
});
