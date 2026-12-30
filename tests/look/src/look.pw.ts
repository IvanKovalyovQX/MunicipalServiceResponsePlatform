import { join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { LOCALES, pictureOf, STORIES, WIDTHS } from './stories.ts';

const BUILT = fileURLToPath(new URL('../../../packages/ui/storybook-static', import.meta.url));

interface Preview {
  readonly currentRender?: {
    readonly phase?: string;
    readonly story?: { readonly parameters: { readonly windowSize?: Size } };
  };
}
interface Size {
  readonly width: number;
  readonly height: number;
}
interface Channel {
  on(event: string, listener: (error?: unknown) => void): void;
}
interface Watched {
  __STORYBOOK_ADDONS_CHANNEL__?: Channel | undefined;
  storyErrors?: string[];
}

/** A story whose play fails still ends as `finished`, so its errors are collected from the start. */
function collectErrors(): void {
  const watched = window as unknown as Watched;
  const errors: string[] = [];
  const textOf = (error: unknown): string =>
    Array.isArray(error)
      ? error.map(textOf).join('; ')
      : ((error as { message?: string } | undefined)?.message ?? '');
  watched.storyErrors = errors;
  let channel: Channel | undefined;
  Object.defineProperty(window, '__STORYBOOK_ADDONS_CHANNEL__', {
    configurable: true,
    get: () => channel,
    set: (value: Channel | undefined) => {
      channel = value;
      for (const event of [
        'playFunctionThrewException',
        'unhandledErrorsWhilePlaying',
        'storyThrewException',
        'storyErrored',
        'storyMissing',
      ]) {
        value?.on(event, (error) => errors.push(`${event}: ${textOf(error)}`));
      }
    },
  });
}

const NOW = new Date('2026-12-30T12:00:00Z');
const PLAY_SIZE: Size = { width: 1280, height: 720 };

for (const story of STORIES) {
  for (const locale of LOCALES) {
    test(`NFR-02: ${story} in ${locale}`, async ({ page }) => {
      // The built files, without a server. Nothing else is reachable.
      await page.route('**/*', async (route) => {
        const { hostname, pathname } = new URL(route.request().url());
        if (hostname !== 'localhost') return route.abort();
        await route.fulfill({ path: join(BUILT, normalize(pathname)) }).catch(() => route.abort());
      });
      // Some pages say how long ago something was.
      await page.clock.setSystemTime(NOW);
      await page.addInitScript(collectErrors);
      await page.setViewportSize(PLAY_SIZE);
      const play = async () => {
        await page.goto(`/iframe.html?id=${story}&viewMode=story&globals=locale:${locale}`);
        const ended = await page.waitForFunction(() => {
          const { __STORYBOOK_PREVIEW__: preview } = window as { __STORYBOOK_PREVIEW__?: Preview };
          const { phase = '', story } = preview?.currentRender ?? {};
          const isEnded = ['finished', 'errored', 'aborted'].includes(phase);
          return isEnded && { phase, size: story?.parameters.windowSize };
        });
        return ended.jsonValue();
      };
      let ended = await play();
      // Some stories play in a window of their own size, as in `packages/ui/.storybook/test-runner.ts`.
      if (ended && ended.size) {
        await page.setViewportSize(ended.size);
        ended = await play();
      }
      expect(ended && ended.phase, 'the story has played').toBe('finished');
      const { errors, isWatched } = await page.evaluate(() => {
        const watched = window as unknown as Watched;
        const isWatched = watched.__STORYBOOK_ADDONS_CHANNEL__ !== undefined;
        return { errors: watched.storyErrors, isWatched };
      });
      expect(isWatched, 'the errors of the story are heard').toBe(true);
      expect(errors, 'the story has played without an error').toEqual([]);
      expect(await page.evaluate(() => document.documentElement.lang)).toBe(locale);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        // Pictures differ by one colour step of 255 now and then. More than that has to count.
        await expect.soft(page).toHaveScreenshot(pictureOf(story, locale, width), {
          ...{ fullPage: true, animations: 'disabled', threshold: 0.01, maxDiffPixels: 0 },
        });
      }
    });
  }
}
