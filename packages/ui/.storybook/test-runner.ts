import { getStoryContext, type TestRunnerConfig } from '@storybook/test-runner';
import { checkA11y, injectAxe } from 'axe-playwright';
import type { Page } from 'playwright';
import {
  checkAcross,
  checkRounds,
  checkStill,
  checkEscape,
  checkLook,
  checkNarrow,
  checkTurns,
  setSize,
} from './look-checks.ts';
import { checkHalfTyped, checkPresses } from './list-checks.ts';
import { checkMouse } from './mouse-check.ts';

const WIDTHS = [360, 1280];
const LOCALES = ['uk', 'en'];
/** The language in which this run plays the stories. `run-tests.mjs` starts one run for each. */
const PLAYED = process.env.STORY_LOCALE ?? 'uk';

/** `parameters.windowSize`: for a story that checks what is in the window during its play. */
interface WindowSize {
  readonly width: number;
  readonly height: number;
}

/**
 * `parameters.ownLanguage`: the product decides the language of the page, and the story says which
 * one it expects. The runner then looks at the page as the story left it, and changes nothing.
 */
const hasOwnLanguage = (parameters: Record<string, unknown>) => parameters.ownLanguage === true;

/** Data typed by people in the stories. It stays as it was written in both languages. */
const TYPED_DATA =
  /Petro Koval|Olena Test|Unknown person|Андрій Бондар|Ірина Мельник|Олена Шевчук|Олександра-Вікторія|Довге-ім’я|Подільський район|Печерський район|Східний район \/ East(?:ern)? District/g;

/**
 * Everything a person reads or hears, except the names of the languages in themselves: in the
 * language switch, and alone in an element that says so with its own `lang`.
 */
function readTexts(): string[] {
  const texts: string[] = [];
  const add = (text: string | null) => {
    if (text?.trim()) texts.push(text.trim());
  };
  const visit = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) add(node.textContent);
    if (!(node instanceof Element)) return;
    if (node.matches('style, script, code, button[aria-pressed]')) return;
    const named = { uk: 'Українська', en: 'English' }[node.getAttribute('lang') ?? ''];
    if (named !== undefined && node.textContent === named) return;
    for (const name of ['aria-label', 'placeholder', 'title', 'alt']) add(node.getAttribute(name));
    node.childNodes.forEach(visit);
  };
  const root = document.querySelector('#storybook-root');
  if (root) visit(root);
  return [document.title, ...texts];
}

async function setLocale(page: Page, locale: string): Promise<void> {
  await page.evaluate((value) => {
    const { __STORYBOOK_ADDONS_CHANNEL__: channel } = window as unknown as {
      __STORYBOOK_ADDONS_CHANNEL__: { emit(event: string, payload: unknown): void };
    };
    channel.emit('updateGlobals', { globals: { locale: value } });
  }, locale);
}
async function inLocale(page: Page, locale: string): Promise<void> {
  await page.waitForFunction((value) => document.documentElement.lang === value, locale);
  // The title changes in an effect after that, which in Safari may still be to come.
  await page.evaluate(
    () => new Promise<void>((done) => requestAnimationFrame(() => setTimeout(done))),
  );
}

/**
 * Plays every story in the language of the run. The run in Ukrainian then checks each story at
 * both widths and in both languages.
 */
const config: TestRunnerConfig = {
  async preVisit(page, context) {
    const { parameters } = await getStoryContext(page, context);
    const size = parameters.windowSize as WindowSize | undefined;
    // No story inherits the size of the one before it.
    await page.setViewportSize(size ?? { width: 1280, height: 720 });
    // No story inherits the language of the one before it.
    await setLocale(page, PLAYED);
    await injectAxe(page);
  },
  async postVisit(page, context) {
    const { parameters } = await getStoryContext(page, context);
    const played = await page.evaluate(() => document.documentElement.lang);
    const own = hasOwnLanguage(parameters);
    if (!own && played !== PLAYED) throw new Error(`Played in ${played}, not in ${PLAYED}`);
    // The checks below look at both languages, so one run of them is enough.
    if (PLAYED !== 'uk') return;
    await checkEscape(page, parameters);
    await checkTurns(page, parameters);
    await checkAcross(page, parameters);
    await checkStill(page, parameters);
    await checkRounds(page, parameters);
    await checkMouse(page, parameters);
    await checkPresses(page, parameters);
    await checkHalfTyped(page, parameters);
    if (own && !LOCALES.includes(played)) throw new Error(`No language: ${played}`);
    for (const locale of own ? [played] : LOCALES) {
      if (!own) await setLocale(page, locale);
      await inLocale(page, locale);
      // AC-NFR-01: no text of the other language, whether from a wrong key or written in the code.
      const wrong = (await page.evaluate(readTexts))
        .map((text) => text.replaceAll(TYPED_DATA, ''))
        .filter((text) =>
          locale === 'en' ? /\p{Script=Cyrillic}/u.test(text) : /[a-z]{2,} [a-z]{2,}/i.test(text),
        );
      if (wrong.length > 0) throw new Error(`Not in ${locale}: ${wrong.join(' | ')}`);
      // AC-NFR-03, AC-NFR-05: width and axe.
      for (const width of [...WIDTHS, ...((parameters.axeAt as number[] | undefined) ?? [])]) {
        await setSize(page, parameters, [width, 800]);
        const overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - window.innerWidth,
        );
        if (overflow > 0) throw new Error(`Overflows by ${overflow}px at ${width}px (${locale})`);
        // The page does not grow when the content of a dialog or a card is too wide for it.
        const clipped = await page.evaluate(() =>
          [...document.querySelectorAll('dialog[open], main, nav, article, fieldset')]
            .filter((element) => element.scrollWidth > element.clientWidth + 1)
            .map((element) => element.tagName.toLowerCase()),
        );
        if (clipped.length > 0) {
          throw new Error(`Content is wider than ${clipped.join(', ')} at ${width}px (${locale})`);
        }
        await checkLook(page, parameters, `${width}px (${locale})`);
        await checkA11y(page, '#storybook-root', {
          detailedReport: true,
          verbose: false,
          axeOptions: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
        });
      }
      await checkNarrow(page, parameters, locale);
    }
    if (own) return;
    // The story that is still on the page has finished changing before the next one starts.
    await setLocale(page, PLAYED);
    await inLocale(page, PLAYED);
  },
};
export default config;
