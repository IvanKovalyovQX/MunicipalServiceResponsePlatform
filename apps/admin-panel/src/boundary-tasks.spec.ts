import type { BoundaryDraft } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { at, cityOf, EAST, savedCity, shape, WEST } from './boundary-example.ts';
import {
  discardSaved,
  openSaved,
  saveWork,
  takeOver,
  TASK_LIMIT_MS,
  type Outcome,
  type Reading,
  type TaskInput,
} from './boundary-tasks.ts';
import {
  begin,
  BoundaryWorks,
  choose,
  isSameMap,
  move,
  settle,
  unsavedIn,
} from './boundary-work.ts';

const CITY = cityOf().cityId;
const city = { id: CITY, name: { uk: 'Місто', en: 'City' } };
const westMoved = shape([0, 0], [400, 0], [400, 400], [0, 410]);
const stored = savedCity(2, { [WEST]: westMoved });
const conflict = () => new ApiError(409, 'VERSION_CONFLICT');

/** A promise that the test answers, and how often it was asked for. */
function held<T>() {
  let give: (value: T) => void = () => undefined;
  let refuse: (error: Error) => void = () => undefined;
  const promise = new Promise<T>((resolve, reject) => {
    give = resolve;
    refuse = reject;
  });
  return { give, refuse, ask: vi.fn(() => promise) };
}
const readingOf = (data: BoundaryDraft): Reading => ({ data, error: null });

function setUp(data = cityOf()) {
  const works = new BoundaryWorks();
  works.claim('a');
  const result = move(choose(begin(data), WEST, 'all', 3), at(0, 410));
  if (result.kind !== 'moved') throw new Error('The point was not moved');
  works.keep(result.work, city.name);
  const told: Outcome[] = [];
  const state = { isOpen: true };
  const api = {
    saveBoundaryDraft: vi.fn<TaskInput['api']['saveBoundaryDraft']>(),
    discardBoundaryDraft: vi.fn<TaskInput['api']['discardBoundaryDraft']>(),
  };
  const page = {
    ...{ isOpen: () => state.isOpen, onAnswer: vi.fn(), stopReading: vi.fn() },
    reread: vi.fn<() => Promise<Reading>>(),
    tell: (outcome: Outcome) => void told.push(outcome),
  };
  const input: TaskInput = { api, works, city, page };
  const now = () => works.read(CITY)!;
  return { works, told, state, api, page, input, now, work: result.work };
}
/** Everything that waits for a promise which has been answered. */
const settled = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('no answer', () => {
  const noAnswer: Outcome = { kind: 'refused', refusal: { kind: 'noAnswer' } };
  const noDiscard: Outcome = { kind: 'discarded', result: 'noAnswer' };
  type Kit = ReturnType<typeof setUp>;
  const removal = () => {
    // The point goes back to where it is published, so nothing is left to send.
    const kit = setUp(savedCity(1, { [WEST]: shape([0, 0], [400, 0], [400, 400], [0, 405]) }));
    const back = move(kit.work, at(0, 400));
    if (back.kind !== 'moved') throw new Error('The point was not moved');
    kit.works.keep(back.work, city.name);
    return { ...kit, work: back.work };
  };
  const cases: readonly {
    readonly what: string;
    readonly make?: () => Kit;
    readonly begin: (kit: Kit, last: () => Promise<never>) => Promise<void>;
    readonly says: readonly Outcome[];
  }[] = [
    {
      ...{ what: 'the save', says: [noAnswer] },
      begin: ({ api, input, work }, last) => {
        api.saveBoundaryDraft.mockImplementation(last);
        return saveWork(input, work);
      },
    },
    {
      ...{ what: 'the reading after a conflict', says: [noAnswer] },
      begin: ({ api, page, input, work }, last) => {
        api.saveBoundaryDraft.mockRejectedValue(conflict());
        page.reread.mockImplementation(last);
        return saveWork(input, work);
      },
    },
    {
      ...{ what: 'the second save', says: [noAnswer] },
      begin: ({ api, page, input, work }, last) => {
        api.saveBoundaryDraft.mockRejectedValueOnce(conflict()).mockImplementation(last);
        page.reread.mockResolvedValue(readingOf(cityOf()));
        return saveWork(input, work);
      },
    },
    {
      ...{ what: 'the reading after an empty save', says: [noAnswer], make: removal },
      begin: ({ api, page, input, work }, last) => {
        api.saveBoundaryDraft.mockResolvedValue({ ...cityOf(), version: 2 });
        page.reread.mockImplementation(last);
        return saveWork(input, work);
      },
    },
    {
      ...{ what: 'the reading of the saved draft', says: [] },
      begin: ({ page, input }, last) => {
        page.reread.mockImplementation(last);
        return openSaved(input, null);
      },
    },
    {
      ...{ what: 'the discard', says: [noDiscard] },
      begin: ({ api, input }, last) => {
        api.discardBoundaryDraft.mockImplementation(last);
        return discardSaved(input, cityOf());
      },
    },
    {
      ...{ what: 'the reading after a discard', says: [noDiscard] },
      begin: ({ api, page, input }, last) => {
        api.discardBoundaryDraft.mockResolvedValue({ ...cityOf(), version: 2 });
        page.reread.mockImplementation(last);
        return discardSaved(input, cityOf());
      },
    },
  ];
  test.each(cases)(
    'stage3-boundary-preview AC-09(a) ADM-11 O-5 G-8: the city is free 30 s after the press when $what has no answer',
    async ({ make = setUp, begin: start, says }) => {
      for (const late of ['give', 'refuse'] as const) {
        const kit = make();
        const { works, told, api, page } = kit;
        const last = held<never>();
        const task = start(kit, last.ask);
        await vi.advanceTimersByTimeAsync(TASK_LIMIT_MS - 1);
        expect(last.ask).toHaveBeenCalledOnce();
        expect([works.isSaving(CITY), told]).toEqual([true, []]);
        await vi.advanceTimersByTimeAsync(1);
        await task;
        expect([works.isSaving(CITY), told]).toEqual([false, says]);
        // Without anything to say the page shows that the reading has failed.
        expect(page.stopReading).toHaveBeenCalledExactlyOnceWith(says.length === 0);

        const before = works.read(CITY);
        const sent = [api.saveBoundaryDraft, api.discardBoundaryDraft, page.reread];
        const counts = sent.map((it) => it.mock.calls.length);
        const endOfNext = works.beginSaving(CITY);
        if (late === 'give') last.give(stored as never);
        else last.refuse(conflict());
        await settled();
        expect(sent.map((it) => it.mock.calls.length)).toEqual(counts);
        expect([works.isSaving(CITY), told]).toEqual([true, says]);
        expect(works.read(CITY)).toBe(before);
        endOfNext();
      }
    },
  );

  test('stage3-boundary-preview AC-09(a) ADM-11 O-5 G-8: the time runs from the press, over all requests', async () => {
    const { works, told, api, page, input, work } = setUp();
    const [first, second] = [held<BoundaryDraft>(), held<Reading>()];
    api.saveBoundaryDraft.mockImplementation(first.ask);
    page.reread.mockImplementation(second.ask);
    const task = saveWork(input, work);
    await vi.advanceTimersByTimeAsync(20_000);
    first.refuse(conflict());
    await vi.advanceTimersByTimeAsync(9_999);
    expect(second.ask).toHaveBeenCalledOnce();
    expect(works.isSaving(CITY)).toBe(true);
    await vi.advanceTimersByTimeAsync(1);
    await task;
    expect([works.isSaving(CITY), told]).toEqual([false, [noAnswer]]);
  });

  test('stage3-boundary-preview AC-09(a) ADM-11 G-8: a save without an answer is found stored, and nobody else is named', async () => {
    const { told, api, page, input, now, work } = setUp();
    api.saveBoundaryDraft.mockImplementation(held<never>().ask);
    const task = saveWork(input, work);
    await vi.advanceTimersByTimeAsync(TASK_LIMIT_MS);
    await task;
    expect(unsavedIn(now())).toHaveLength(1);
    expect(now().unanswered).toHaveLength(1);
    expect(settle(stored, now())).toMatchObject({ wasStored: true });
    expect(settle(stored, now()).conflict).toBeUndefined();

    // The next save: the server has a newer version, which is this work.
    api.saveBoundaryDraft.mockReset().mockRejectedValue(conflict());
    page.reread.mockResolvedValue(readingOf(stored));
    await saveWork(input, now());
    expect(api.saveBoundaryDraft).toHaveBeenCalledOnce();
    expect(told.at(-1)).toEqual({ kind: 'saved', state: 'CURRENT' });
    expect(unsavedIn(now())).toEqual([]);
  });

  test('stage3-boundary-preview AC-09 ADM-11: a task in time tells its result, and no clock runs on', async () => {
    const { told, api, page, input, work, now } = setUp();
    api.saveBoundaryDraft.mockResolvedValue(stored);
    await saveWork(input, work);
    expect(told).toEqual([{ kind: 'saved', state: 'CURRENT' }]);
    expect(unsavedIn(now())).toEqual([]);
    api.discardBoundaryDraft.mockRejectedValue(new ApiError(503, 'SERVICE_UNAVAILABLE'));
    await expect(discardSaved(input, stored)).rejects.toMatchObject({ status: 503 });
    api.discardBoundaryDraft.mockRejectedValue(conflict());
    page.reread.mockResolvedValue(readingOf(cityOf()));
    await discardSaved(input, stored);
    expect(told.at(-1)).toEqual({ kind: 'discarded', result: 'gone' });
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('a page that was left', () => {
  test('stage3-boundary-preview AC-09(b) ADM-11 G-9: its result waits for the next page, which says it once and looks', async () => {
    const { works, told, state, api, page, input, work } = setUp();
    const answer = held<BoundaryDraft>();
    api.saveBoundaryDraft.mockImplementation(answer.ask);
    const task = saveWork(input, work);
    state.isOpen = false;
    answer.give(stored);
    await task;
    expect(told).toEqual([]);
    expect(page.reread).not.toHaveBeenCalled();

    state.isOpen = true;
    page.reread.mockResolvedValue(readingOf(stored));
    await takeOver(input, works.takeLeft(CITY)!);
    expect(told).toEqual([{ kind: 'saved', state: 'CURRENT' }]);
    expect(page.reread).toHaveBeenCalledOnce();
    expect(works.takeLeft(CITY)).toBeUndefined();
  });

  test('stage3-boundary-preview AC-09(b) ADM-11 G-9: after a conflict it sends nothing more, and the next page says that nothing was saved', async () => {
    const { works, told, state, api, page, input, work } = setUp();
    const answer = held<BoundaryDraft>();
    api.saveBoundaryDraft.mockImplementation(answer.ask);
    const task = saveWork(input, work);
    state.isOpen = false;
    answer.refuse(conflict());
    await task;
    expect(api.saveBoundaryDraft).toHaveBeenCalledOnce();
    expect(page.reread).not.toHaveBeenCalled();
    const outcome = works.takeLeft(CITY)!;
    expect(outcome).toEqual({ kind: 'notSaved' });

    state.isOpen = true;
    const said = async (data: BoundaryDraft) => {
      told.length = 0;
      page.reread.mockResolvedValue(readingOf(data));
      await takeOver(input, outcome);
      return told.slice(1);
    };
    expect(await said(cityOf())).toEqual([{ kind: 'refused', refusal: { kind: 'failed' } }]);
    // What stands in the way is shown by the page itself.
    expect(await said(savedCity(2, { [EAST]: westMoved }, false))).toEqual([]);
    expect(api.saveBoundaryDraft).toHaveBeenCalledOnce();
  });

  test('stage3-boundary-preview AC-09(b) ADM-11 D-05 G-9: its result belongs to one person', async () => {
    for (const change of [
      (works: BoundaryWorks) => works.doubtOwner(),
      (works: BoundaryWorks) => works.claim('b'),
      (works: BoundaryWorks) => works.clear(),
    ]) {
      const { works, state, api, input, work } = setUp();
      api.saveBoundaryDraft.mockResolvedValue(stored);
      state.isOpen = false;
      await saveWork(input, work);
      expect(works.left(CITY)).toEqual({ kind: 'saved', state: 'CURRENT' });
      change(works);
      expect(works.left(CITY)).toBeUndefined();
      expect(works.takeLeft(CITY)).toBeUndefined();
    }
  });
});

test('stage3-boundary-preview AC-10(a) (the rule only) ADM-11 G-11: what was asked about other districts is not done', () => {
  const data = cityOf();
  expect(isSameMap(data, data.base)).toBe(true);
  expect(isSameMap({ ...data, state: 'CURRENT', version: 9 }, data.base)).toBe(true);
  expect(isSameMap({ ...data, state: 'OUT_OF_DATE' }, data.base)).toBe(false);
  expect(isSameMap({ ...data, base: 'c'.repeat(64) }, data.base)).toBe(false);
});

test('stage3-boundary-points AC-10 (the saving flag only) ADM-11 D-07: only the last save of a city frees it', () => {
  const works = new BoundaryWorks();
  const first = works.beginSaving('one');
  expect([works.isSaving('one'), works.isSaving('two')]).toEqual([true, false]);
  const second = works.beginSaving('one');
  first();
  expect(works.isSaving('one')).toBe(true);
  second();
  expect(works.isSaving('one')).toBe(false);
  const third = works.beginSaving('one');
  works.clear();
  expect(works.isSaving('one')).toBe(false);
  const next = works.beginSaving('one');
  third();
  expect(works.isSaving('one')).toBe(true);
  next();
});
