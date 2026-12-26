import { getStoryContext, type TestRunnerConfig } from '@storybook/test-runner';
import { checkA11y, injectAxe } from 'axe-playwright';

const WIDTHS = [360, 1280];
const LOCALES = ['uk', 'en'];

/** `parameters.windowSize`: for a story that checks what is in the window during its play. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/** Data typed by people in the stories. It stays as it was written in both languages. */
const TYPED_DATA =
  /Petro Koval|Unknown person|Андрій Бондар|Ірина Мельник|Олена Шевчук|Олександра-Вікторія|Подільський район|Печерський район/g;

/** Everything a person reads or hears, except the language switch, which names both languages. */
function readTexts(): string[] {
  const texts: string[] = [];
  const add = (text: string | null) => {
    if (text?.trim()) texts.push(text.trim());
  };
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) add(node.textContent);
    if (!(node instanceof Element)) return;
    if (node.matches('style, script, code, button[aria-pressed]')) return;
    for (const name of ['aria-label', 'placeholder', 'title', 'alt']) add(node.getAttribute(name));
    node.childNodes.forEach(visit);
  };
  const root = document.querySelector('#storybook-root');
  if (root) visit(root);
  return [document.title, ...texts];
}

/** After the play function, checks every story at both widths and in both languages. */
const config: TestRunnerConfig = {
  async preVisit(page, context) {
    const { parameters } = await getStoryContext(page, context);
    const size = parameters.windowSize as WindowSize | undefined;
    if (size) await page.setViewportSize(size);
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
      // AC-NFR-01: no text of the other language, whether from a wrong key or written in the code.
      const wrong = (await page.evaluate(readTexts))
        .map((text) => text.replaceAll(TYPED_DATA, ''))
        .filter((text) =>
          locale === 'en' ? /\p{Script=Cyrillic}/u.test(text) : /[a-z]{2,} [a-z]{2,}/i.test(text),
        );
      if (wrong.length > 0) throw new Error(`Not in ${locale}: ${wrong.join(' | ')}`);
      // AC-NFR-03, AC-NFR-05: width and axe.
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) throw new Error(`Overflows by ${overflow}px at ${width}px (${locale})`);
        // The page does not grow when the content of a dialog or a card is too wide for it.
        const clipped = await page.evaluate(() =>
          [...document.querySelectorAll('dialog[open], main, article, fieldset')]
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => element.tagName.toLowerCase()),
        );
        if (clipped.length > 0) {
          throw new Error(`Content is wider than ${clipped.join(', ')} at ${width}px (${locale})`);
        }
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
