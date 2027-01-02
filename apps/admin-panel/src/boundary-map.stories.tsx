import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryMapProps, BoundaryPlace } from '@msrp/map';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { Suspense, useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { LazyMap } from './boundary-map.tsx';
import { eastNow, gap, overlap, westDrafted, westNow } from './boundary-story-kit.tsx';
import styles from './boundary.module.css';
import { texts } from './story-kit.tsx';

const FILES = ['/no-such-west.pmtiles', '/no-such-east.pmtiles'];
const DISTRICTS = [westNow, eastNow];
const PLACE: BoundaryPlace = { outlines: [gap.outline], highlighted: true };
const PROBLEMS = [overlap, gap];
const NONE: readonly never[] = [];

interface Given {
  readonly onError: () => void;
  readonly onBackgroundError: () => void;
}
let change: (next: Partial<BoundaryMapProps>) => void;
/** The real map. Its files do not exist, so only the borders are drawn. */
function RealMap(given: Given) {
  const { t, i18n } = useTranslation();
  const [more, setMore] = useState<Partial<BoundaryMapProps>>({});
  change = (next) => setMore((before) => ({ ...before, ...next }));
  return (
    <main>
      <div className={styles.map}>
        <Suspense fallback={null}>
          <LazyMap
            {...given}
            // A page makes this list again each time it is drawn.
            tilesUrls={[...FILES]}
            published={DISTRICTS}
            draft={NONE}
            problems={NONE}
            place={null}
            locale={toLocale(i18n.language)}
            labels={{
              map: t('admin.boundary.mapTitle'),
              zoomIn: t('map.zoomIn'),
              zoomOut: t('map.zoomOut'),
            }}
            {...more}
          />
        </Suspense>
      </div>
    </main>
  );
}
const meta: Meta<typeof RealMap> = {
  title: 'Admin/District boundaries: map',
  component: RealMap,
  args: { onError: fn(), onBackgroundError: fn() },
};
export default meta;
type Story = StoryObj<typeof RealMap>;

/** So that the picture can be read after it was drawn. */
function keepPictures() {
  const { prototype } = HTMLCanvasElement;
  const original = Object.getOwnPropertyDescriptor(prototype, 'getContext')!;
  const getContext = original.value as (kind: string, more?: object) => unknown;
  Object.defineProperty(prototype, 'getContext', {
    ...original,
    value(this: HTMLCanvasElement, kind: string, more?: object) {
      const kept = kind.startsWith('webgl') ? { ...more, preserveDrawingBuffer: true } : more;
      return getContext.call(this, kind, kept);
    },
  });
  return () => Object.defineProperty(prototype, 'getContext', original);
}
/** How many points of the picture have nearly this colour. */
function pointsOf(canvas: HTMLCanvasElement, colour: readonly [number, number, number]) {
  const copy = document.createElement('canvas');
  Object.assign(copy, { width: canvas.width, height: canvas.height });
  const picture = copy.getContext('2d')!;
  picture.drawImage(canvas, 0, 0);
  const { data } = picture.getImageData(0, 0, copy.width, copy.height);
  let count = 0;
  for (let at = 0; at < data.length; at += 4) {
    if (colour.every((part, index) => Math.abs(part - data[at + index]!) <= 12)) count += 1;
  }
  return count;
}
const PUBLISHED = [0x4c, 0x6a, 0x70] as const;
const DRAFT = [0x8a, 0x14, 0x63] as const;
const OVERLAP = [0xb3, 0x26, 0x1e] as const;
const GAP = [0x1f, 0x4f, 0xa3] as const;
const MARK = [0x17, 0x30, 0x3a] as const;

/** stage3-boundary-page AC-02 AC-03 AC-04 AC-NFR-01 (borders on an empty map) G-6 G-7 */
export const Drawn: Story = {
  beforeEach: keepPictures,
  play: async ({ canvasElement, args, globals }) => {
    const t = texts(globals);
    const map = await within(canvasElement).findByRole('region', {
      name: t('admin.boundary.mapTitle'),
    });
    const canvas = canvasElement.querySelector('canvas')!;
    const many = (colour: readonly [number, number, number], least = 20) =>
      waitFor(() => expect(pointsOf(canvas, colour)).toBeGreaterThan(least), { timeout: 10_000 });
    // A button of MapLibre that our maps never show. Its text would fail the check of languages.
    canvasElement.querySelector('.maplibregl-ctrl-attrib-button')?.remove();
    await waitFor(() => expect(args.onBackgroundError).toHaveBeenCalled(), { timeout: 10_000 });
    await many(PUBLISHED);
    await expect(pointsOf(canvas, DRAFT)).toBe(0);
    await expect(pointsOf(canvas, OVERLAP)).toBe(0);

    change({ draft: [westDrafted], problems: PROBLEMS });
    await many(DRAFT);
    await many(OVERLAP);
    await many(GAP);
    await many(PUBLISHED);
    const marked = pointsOf(canvas, MARK);
    change({ place: PLACE });
    // It fills the map, with its wide line around it.
    await many(MARK, marked + 500);
    await many(GAP, 2_000);
    change({ draft: [], problems: [], place: null });
    await waitFor(() => expect(pointsOf(canvas, GAP)).toBe(0), { timeout: 10_000 });

    change({ locale: globals.locale === 'en' ? 'uk' : 'en' });
    await many(PUBLISHED);

    // Neither new data, another language nor a new list of the same files makes another map.
    await expect(canvasElement.querySelector('canvas')).toBe(canvas);
    await expect(args.onError).not.toHaveBeenCalled();
    map.focus();
    for (const key of ['map.zoomIn', 'map.zoomOut'] as const) {
      await userEvent.tab();
      await expect(within(canvasElement).getByRole('button', { name: t(key) })).toHaveFocus();
    }
  },
};

/** As a page that edits gives it, for the wide squares. */
const points = westNow.outline.coordinates[0]![0]!.slice(0, -1);
const editing: NonNullable<BoundaryMapProps['editing']> = {
  ...{ points, chosen: points[2]!, sides: [], lookAt: null, armed: false, locked: false },
  ...{ onChoose: fn(), onMove: fn(), onPointsShown: fn(), onMiddle: fn() },
};
/** stage3-boundary-move AC-01 AC-NFR-02 (points and files on an empty map) ADM-02 G-13 */
export const Points: Story = {
  beforeEach: keepPictures,
  play: async ({ canvasElement, args, globals }) => {
    await within(canvasElement).findByRole('region', {
      name: texts(globals)('admin.boundary.mapTitle'),
    });
    const canvas = canvasElement.querySelector('canvas')!;
    canvasElement.querySelector('.maplibregl-ctrl-attrib-button')?.remove();
    const many = (colour: readonly [number, number, number], least = 20) =>
      waitFor(() => expect(pointsOf(canvas, colour)).toBeGreaterThan(least), { timeout: 10_000 });
    await many(PUBLISHED);
    const shown = fn();
    let middle: (() => readonly [number, number]) | null = null;
    const given = {
      ...editing,
      ...{ onPointsShown: shown, onMiddle: (next: typeof middle) => void (middle = next) },
    };
    // The whole city is in sight, so its points are not.
    change({ editing: given });
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(false));
    await expect(pointsOf(canvas, DRAFT)).toBe(0);

    change({ editing: { ...given, chosen: null, lookAt: { at: points[2]! } } });
    await waitFor(() => expect(shown).toHaveBeenLastCalledWith(true));
    await many(DRAFT);
    const there = middle as (() => readonly [number, number]) | null;
    await expect(there?.()[0]).toBeCloseTo(points[2]![0], 5);
    await expect(there?.()[1]).toBeCloseTo(points[2]![1], 5);
    // The chosen one is larger, over the others.
    const marked = pointsOf(canvas, MARK);
    change({ editing: given });
    await many(MARK, marked + 100);

    const border = pointsOf(canvas, PUBLISHED);
    const failures = () => (args.onBackgroundError as ReturnType<typeof fn>).mock.calls.length;
    await waitFor(() => expect(failures()).toBeGreaterThan(0), { timeout: 10_000 });
    const before = failures();
    change({ tilesUrls: ['/no-such-release.pmtiles'] });
    await waitFor(() => expect(failures()).toBeGreaterThan(before), { timeout: 10_000 });
    await waitFor(() => expect(pointsOf(canvas, PUBLISHED)).toBe(border));
    await expect(there?.()[0]).toBeCloseTo(points[2]![0], 5);
    await expect(canvasElement.querySelector('canvas')).toBe(canvas);
    await expect(args.onError).not.toHaveBeenCalled();
  },
};
