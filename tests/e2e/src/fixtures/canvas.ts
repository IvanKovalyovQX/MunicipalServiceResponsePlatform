import type { Page } from '@playwright/test';
import { MAP_COLOURS } from '@msrp/map/colours';

export type MapColour = keyof typeof MAP_COLOURS;

/** A part of the window, in its pixels. */
export interface Area {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

export interface Highlight {
  /** The map shows objects. */
  readonly drawn: boolean;
  /** Width in pixels of everything that has the colour of the selection. */
  readonly width: number;
}

const canvasBox = async (page: Page) => {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('The map has no size');
  return box;
};

/**
 * What stands over the map is made invisible, and not cut off: an object under the panel then
 * shows where it really is.
 */
const MAP_ALONE =
  '[data-testid="map-panel"], dialog, .maplibregl-control-container { visibility: hidden !important; }';

/** A picture of the map alone, or of a part of it. */
export const picture = async (page: Page, area?: Area): Promise<Buffer> => {
  const box = await canvasBox(page);
  const clip = area
    ? { x: area.left, y: area.top, width: area.right - area.left, height: area.bottom - area.top }
    : box;
  return page.screenshot({ clip, style: MAP_ALONE });
};

/** Where the map has each of the colours, or null. */
export async function drawn<T extends MapColour>(
  page: Page,
  ...names: T[]
): Promise<Record<T, Area | null>> {
  const { x, y } = await canvasBox(page);
  const png = (await picture(page)).toString('base64');
  const colours = names.map((name) => [name, MAP_COLOURS[name]] as const);
  const found = await page.evaluate(
    async ({ png, colours, x, y }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const { width, height } = image;
      const context = new OffscreenCanvas(width, height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const channels = (colour: string) =>
        [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16));
      return colours.map(([name, colour]) => {
        const wanted = channels(colour);
        const area = { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity };
        for (let at = 0; at < data.length; at += 4) {
          if (!wanted.every((value, index) => Math.abs(data[at + index]! - value) < 6)) continue;
          const [column, row] = [(at / 4) % width, Math.floor(at / 4 / width)];
          area.left = Math.min(area.left, x + column);
          area.right = Math.max(area.right, x + column + 1);
          area.top = Math.min(area.top, y + row);
          area.bottom = Math.max(area.bottom, y + row + 1);
        }
        return [name, area.right > area.left ? area : null] as const;
      });
    },
    { png, colours, x, y },
  );
  return Object.fromEntries(found) as Record<T, Area | null>;
}

/** Looks at the pixels of the map, without what stands over it. */
export async function highlighted(page: Page): Promise<Highlight> {
  const { selected, building } = await drawn(page, 'selected', 'building');
  return { drawn: building !== null, width: selected ? selected.right - selected.left : 0 };
}

/** The part of the map that the panel leaves free: on a phone all of it. */
export async function freePart(page: Page): Promise<Area> {
  const { x, y, width, height } = await canvasBox(page);
  const panel = await page.getByTestId('map-panel').boundingBox();
  const isOver = panel !== null && panel.y < y + height - 1;
  return {
    left: isOver ? panel.x + panel.width : x,
    right: x + width,
    top: y,
    bottom: y + height,
  };
}

export const middleOf = ({ left, right, top, bottom }: Area) => ({
  x: (left + right) / 2,
  y: (top + bottom) / 2,
});
