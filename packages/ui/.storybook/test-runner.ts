import type { TestRunnerConfig } from '@storybook/test-runner';
import { checkA11y, injectAxe } from 'axe-playwright';

const WIDTHS = [360, 1280];
const LOCALES = ['uk', 'en'];

/** After the play function, checks every story at both widths and in both languages. */
const config: TestRunnerConfig = {
  async preVisit(page) {
    await injectAxe(page);
  },
  async postVisit(page) {
    for (const locale of LOCALES) {
      await page.evaluate((value) => {
        const { __STORYBOOK_ADDONS_CHANNEL__: channel } = window as unknown as {
          __STORYBOOK_ADDONS_CHANNEL__: { emit(event: string, payload: unknown): void };
        };
        channel.emit('updateGlobals', { globals: { locale: value } });
      }, locale);
      await page.waitForFunction((value) => document.documentElement.lang === value, locale);
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) throw new Error(`Overflows by ${overflow}px at ${width}px (${locale})`);
        await checkA11y(page, '#storybook-root', {
          detailedReport: true,
          verbose: false,
          axeOptions: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        });
      }
    }
  },
};
export default config;
