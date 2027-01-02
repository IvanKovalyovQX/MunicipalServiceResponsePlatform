import type {
  BoundaryChanges,
  BoundaryDraft,
  BoundaryDraftChange,
  BoundaryProblem,
  CityBoundaryPublication,
  Locale,
  Outline,
  Position,
} from '@msrp/contracts';
import type { BoundaryMapProps } from '@msrp/map';
import type { StoryObj } from '@storybook/react-vite';
import { useEffect } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import type { BoundaryApi } from './boundary-page.tsx';
import { boundaryWorks } from './session.ts';
import { adminCityA, east, failsWith, hidden, texts, west } from './story-kit.tsx';

const square = (x: number, size = 1): Outline => {
  const ring: Position[] = [
    [x, 50],
    [x + size, 50],
    [x + size, 50 + size],
    [x, 50 + size],
    [x, 50],
  ];
  return { type: 'MultiPolygon', coordinates: [[ring]] };
};
const publishedOf = ({ id, name }: typeof west, x: number) => ({
  ...{ districtId: id, name, outline: square(x), tilesUrl: `http://localhost/${id}.pmtiles` },
});
export const westNow = publishedOf(west, 30);
export const eastNow = publishedOf(east, 31);
export const westDrafted = { districtId: west.id, name: west.name, outline: square(30, 1.1) };
/** Not on the map any more. */
export const hiddenDrafted = { districtId: hidden.id, name: hidden.name, outline: square(33) };

export const overlap: BoundaryProblem = {
  ...{ kind: 'OVERLAP', districtIds: [west.id, east.id], areaM2: 4_000, published: false },
  outline: square(31, 0.1),
};
export const gap: BoundaryProblem = {
  ...{ kind: 'GAP', districtIds: [west.id], areaM2: 900, published: true },
  outline: square(30.5, 0.05),
};

export const noDraft: BoundaryDraft = {
  ...{ cityId: adminCityA.id, version: 3, base: 'b'.repeat(64), state: 'NONE' },
  ...{ districts: [westNow, eastNow], problems: { total: 1, newTotal: 0, items: [gap] } },
};
export const ownDraft: BoundaryDraft = {
  ...{ ...noDraft, state: 'CURRENT', version: 4, base: 'a'.repeat(64) },
  draft: { savedAt: '2027-01-01T23:30:00.000Z', savedByMe: true, districts: [westDrafted] },
  problems: { total: 2, newTotal: 1, items: [overlap, gap] },
};
export const othersDraft: BoundaryDraft = {
  ...ownDraft,
  draft: { ...ownDraft.draft!, savedByMe: false },
};
/** Far from every time zone that the browser of the tests may have. */
const farCity = { ...adminCityA, timezone: 'Pacific/Auckland' };
export const SAVED = { uk: '2 січня 2027 р. о 12:30', en: '2 January 2027 at 12:30' } as const;

/** Without the overlaps and gaps, as the server answers when it has not looked for them. */
export const unchecked = (draft: BoundaryDraft): BoundaryDraft => {
  const rest = { ...draft };
  Reflect.deleteProperty(rest, 'problems');
  return rest;
};
export const outdated: BoundaryDraft = {
  ...unchecked(othersDraft),
  state: 'OUT_OF_DATE',
  draft: { ...othersDraft.draft!, districts: [westDrafted, hiddenDrafted] },
};

/** What publishing this draft would change. Nothing, unless it is given. */
export const changesOf = (
  { version, base }: Pick<BoundaryDraft, 'version' | 'base'>,
  over: Partial<BoundaryChanges> = {},
): BoundaryChanges => ({
  ...{ version, base, releaseId: '5a0c9e52-7f1d-4d0c-8a53-1c2d3e4f5a01' },
  moved: { total: 0, groups: [], items: [] },
  outside: { total: 0, groups: [], items: [] },
  ...{ emptiedDistrictIds: [], openComplaints: 0, ...over },
});

type Publication = NonNullable<CityBoundaryPublication['publication']>;
/** No borders are published and the import process answers, unless it is given. */
export const publicationOf = (
  publication?: Partial<Publication>,
  over: Partial<CityBoundaryPublication> = {},
): CityBoundaryPublication => ({
  ...{ cityId: adminCityA.id, processAnswers: true, reportWaits: false, ...over },
  ...(publication && {
    publication: {
      ...{ id: '7b1f0c52-3c1d-4b0a-9a53-1c2d3e4f5b02', state: 'CONFIRMED' },
      ...{ confirmedAt: '2027-01-01T23:30:00.000Z', confirmedByMe: true },
      ...{ waitingForImport: false, ...publication },
    },
  }),
});

/** A server that keeps what it is told. `store` is what happens there meanwhile. */
export function fakeBoundaries(start: BoundaryDraft = ownDraft, over: Partial<BoundaryApi> = {}) {
  let now = start;
  let publication = publicationOf();
  const follow: BoundaryApi['followOpenStreetMap'] = (_cityId, districtId, wanted) => {
    const edited = now.districts.find((it) => it.districtId === districtId)?.edited;
    if (edited?.version !== wanted.version) return failsWith(409, 'VERSION_CONFLICT')();
    const next = { ...edited, version: edited.version + 1 };
    Reflect.deleteProperty(next, 'followRequestedAt');
    if (wanted.follow) Object.assign(next, { followRequestedAt: '2027-01-01T23:30:00.000Z' });
    now = {
      ...now,
      districts: now.districts.map((it) =>
        it.districtId === districtId ? { ...it, edited: next } : it,
      ),
    };
    return Promise.resolve();
  };
  const save = ({ version, base, districts }: BoundaryDraftChange): Promise<BoundaryDraft> => {
    if (version !== now.version) return failsWith(409, 'VERSION_CONFLICT')();
    if (base !== now.base) {
      return failsWith(409, 'CONFLICT', { errors: [{ field: 'base', reason: 'INVALID' }] })();
    }
    const rest = { ...now, version: version + 1 };
    Reflect.deleteProperty(rest, 'draft');
    now = districts.length
      ? {
          ...{ ...rest, state: 'CURRENT', problems: { total: 0, newTotal: 0, items: [] } },
          draft: {
            ...{ savedAt: '2027-01-01T23:30:00.000Z', savedByMe: true },
            districts: districts.map(({ districtId, outline }) => ({
              ...{ districtId, outline },
              name: now.districts.find((it) => it.districtId === districtId)!.name,
            })),
          },
        }
      : { ...rest, state: 'NONE', problems: { total: 0, newTotal: 0, items: [] } };
    return Promise.resolve(districts.length ? now : unchecked(now));
  };
  return {
    listAdminCities: fn<BoundaryApi['listAdminCities']>(
      over.listAdminCities ?? (() => Promise.resolve([farCity])),
    ),
    getBoundaryDraft: fn<BoundaryApi['getBoundaryDraft']>(
      over.getBoundaryDraft ?? (() => Promise.resolve(now)),
    ),
    discardBoundaryDraft: fn<BoundaryApi['discardBoundaryDraft']>(
      over.discardBoundaryDraft ??
        ((_cityId, { version }) => {
          if (version !== now.version) return failsWith(409, 'VERSION_CONFLICT')();
          now = { ...noDraft, version: version + 1 };
          return Promise.resolve(unchecked(now));
        }),
    ),
    saveBoundaryDraft: fn<BoundaryApi['saveBoundaryDraft']>(
      over.saveBoundaryDraft ?? ((_cityId, change) => save(change)),
    ),
    getBoundaryChanges: fn<BoundaryApi['getBoundaryChanges']>(
      over.getBoundaryChanges ??
        ((_cityId, { version, base }) =>
          version === now.version && base === now.base
            ? Promise.resolve(changesOf(now))
            : failsWith(409, 'VERSION_CONFLICT')()),
    ),
    getBoundaryPublication: fn<BoundaryApi['getBoundaryPublication']>(
      over.getBoundaryPublication ?? (() => Promise.resolve(publication)),
    ),
    publishBoundaryDraft: fn<BoundaryApi['publishBoundaryDraft']>(
      over.publishBoundaryDraft ??
        (() => {
          publication = publicationOf({});
          return Promise.resolve(publication);
        }),
    ),
    followOpenStreetMap: fn<BoundaryApi['followOpenStreetMap']>(over.followOpenStreetMap ?? follow),
    /** What the import process does meanwhile. */
    setPublication: (next: CityBoundaryPublication) => (publication = next),
    store: (next: BoundaryDraft) => (now = next),
    now: () => now,
    /** As the server does it. */
    save,
  };
}

/** The unsaved work outlives a story, as it outlives a page. For `beforeEach`. */
export const withoutWork = () => boundaryWorks.clear();

let given: BoundaryMapProps | undefined;
/** Where the middle of the stand-in map is. */
export const standIn: { middle: Position } = { middle: [30, 50] };
/** In place of the real map. What it is given is asked with `onMap`. */
export function StandInMap(props: BoundaryMapProps) {
  useEffect(() => {
    given = props;
    return () => {
      given = undefined;
    };
  });
  useEffect(() => {
    given?.editing?.onMiddle(() => standIn.middle);
  }, []);
  return <div data-stand-in="" />;
}
/** What the map was given last. */
export function onMap(): BoundaryMapProps {
  if (!given) throw new Error('No map is open');
  return given;
}

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}
export function open({ canvasElement, globals }: Shown) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const city = adminCityA.name[locale];
  const title = () =>
    canvas.findByRole('heading', { level: 1, name: t('admin.boundary.title', { city }) });
  const time = SAVED[locale];
  const has = async (text: string) => expect(await canvas.findByText(text)).toBeVisible();
  const hasNot = (text: string) => expect(canvas.queryByText(text)).toBeNull();
  /** The entries of one list, from top to bottom. */
  const entries = (key: 'districts' | 'problems.title') => {
    const heading = canvas.getByRole('heading', { level: 2, name: t(`admin.boundary.${key}`) });
    return [...heading.parentElement!.querySelectorAll<HTMLElement>('li')];
  };
  const show = (entry: HTMLElement) =>
    within(entry).getByRole('button', { name: new RegExp(`^${t('admin.boundary.show')}: `) });
  const announced = async (...what: string[]) => {
    const text = t('admin.boundary.shown', { what: what.join(', ') });
    const found = await canvas.findByText(text);
    await expect(found.closest('[role=status]')).not.toBeNull();
  };
  const discard = () => canvas.findByRole('button', { name: t('admin.boundary.discard.action') });
  const dialog = async () =>
    within(
      await waitFor(() => {
        const found = canvasElement.querySelector<HTMLElement>('dialog[open]');
        if (!found) throw new Error('No dialog is open');
        return found;
      }),
    );
  const ask = async () => {
    await userEvent.click(await discard());
    return dialog();
  };
  const confirm = async () =>
    userEvent.click(
      (await dialog()).getByRole('button', { name: t('admin.boundary.discard.action') }),
    );
  const closed = () => waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  return {
    ...{ t, canvas, locale, city, title, time, has, hasNot, entries, show, announced },
    ...{ discard, dialog, ask, confirm, closed },
  };
}

/**
 * A button of MapLibre that our maps never show. Its text would fail the check of languages, also
 * on a map that the runner makes again in the other one. For `beforeEach`, where the real map is.
 */
export function withoutUnusedButton() {
  const remove = () =>
    document.querySelectorAll('.maplibregl-ctrl-attrib-button').forEach((it) => it.remove());
  const watch = new MutationObserver(remove);
  watch.observe(document.body, { childList: true, subtree: true });
  return () => watch.disconnect();
}

/**
 * The runner plays a story again when it sets the language, and goes on to the next one without
 * waiting. What such an ended play finds is about a page that has gone, and would be counted as a
 * failure of the next story.
 */
export function endQuietly(...stories: readonly Pick<StoryObj<{ path: string }>, 'play'>[]) {
  for (const story of stories) {
    const play = story.play!;
    story.play = async (context) => {
      try {
        await play(context);
      } catch (error) {
        if (!context.abortSignal.aborted) throw error;
      }
    };
  }
}
