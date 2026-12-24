import type { Page } from '@playwright/test';
import { MAP_COLOURS } from '@msrp/map/colours';

export interface Highlight {
  /** The map shows objects. */
  readonly drawn: boolean;
  /** Width in pixels of everything that has the colour of the selection. */
  readonly width: number;
}

/** Looks at the pixels of the map, without its buttons and the line with its sources. */
export async function highlighted(page: Page): Promise<Highlight> {
  const box = await page.locator('canvas').boundingBox();
  if (!box) throw new Error('The map has no size');
  const clip = { x: box.x, y: box.y, width: box.width - 60, height: box.height - 30 };
  const png = (await page.screenshot({ clip })).toString('base64');
  return page.evaluate(
    async ({ png, selected, building }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${png}`;
      await image.decode();
      const { width, height } = image;
      const context = new OffscreenCanvas(width, height).getContext('2d')!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      const channels = (colour: string) =>
        [1, 3, 5].map((start) => Number.parseInt(colour.slice(start, start + 2), 16));
      const columns = (colour: string) => {
        const wanted = channels(colour);
        const found = new Set<number>();
        for (let at = 0; at < data.length; at += 4) {
          if (wanted.every((value, index) => Math.abs(data[at + index]! - value) < 6))
            found.add((at / 4) % width);
        }
        return found;
      };
      const marked = [...columns(selected)];
      return {
        drawn: columns(building).size > 0,
        width: marked.length === 0 ? 0 : Math.max(...marked) - Math.min(...marked) + 1,
      };
    },
    { png, selected: MAP_COLOURS.selected, building: MAP_COLOURS.building },
  );
}
