import type { Page } from 'playwright';

/** From this width a list of entries is a table (stage1-look-lists D-04). */
const WIDE = 1024;

/** A table or cards, never both, and the table is one for a screen reader too. */
export function listProblems(wide: number = WIDE): string[] {
  const problems: string[] = [];
  const displays = {
    ...{ TABLE: 'table', THEAD: 'table-header-group', TBODY: 'table-row-group' },
    ...{ TR: 'table-row', TH: 'table-cell', TD: 'table-cell' },
  } as Record<string, string>;
  for (const list of document.querySelectorAll('main [data-list]')) {
    // A fact of an entry may be a list of its own.
    const count = (part: string) => list.querySelectorAll(`:scope > ${part}`).length;
    const found = `${count('table')} tables, ${count('ul')} lists`;
    const wanted = innerWidth >= wide ? '1 tables, 0 lists' : '0 tables, 1 lists';
    if (found !== wanted) problems.push(`${found} at ${innerWidth}px`);
    if (!list.querySelector('[data-entry]')) problems.push('a list without entries');
    // Another `display` takes the meaning of a table away.
    for (const part of list.querySelectorAll('table, thead, tbody, tr, th, td')) {
      const { display } = getComputedStyle(part);
      if (display !== displays[part.tagName]) problems.push(`${part.tagName} is ${display}`);
    }
    // The frame in which a table of an article scrolls is not for these.
    for (let at: Element | null = list.querySelector('table'); at; at = at.parentElement) {
      const isScrolled = /^(?:auto|scroll|hidden|clip)$/.test(getComputedStyle(at).overflowX);
      if (isScrolled && !at.matches('body, html')) problems.push('the table scrolls sideways');
    }
  }
  return problems;
}

/**
 * stage1-look-lists AC-NFR-02: a date that is half typed when the window crosses 1024 px, and is
 * finished after that with real keys. The digits of an unfinished date cannot be read.
 */
export async function checkHalfTyped(
  page: Page,
  { halfTyped }: { readonly halfTyped?: string },
): Promise<void> {
  // The date fields of this Safari take no single digits.
  if (!halfTyped || page.context().browser()?.browserType().name() === 'webkit') return;
  const before = page.viewportSize();
  const field = page.locator(halfTyped);
  await page.setViewportSize({ width: 1280, height: 800 });
  await field.focus();
  const same = await field.elementHandle();
  await page.keyboard.type('0102');
  if (await field.inputValue()) throw new Error('Half-typed date: it is whole already');
  for (const width of [1023, 1024]) {
    await page.setViewportSize({ width, height: 768 });
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  }
  await page.keyboard.type('2026');
  const value = await field.inputValue();
  const isSame = await field.evaluate((element, first) => element === first, same);
  if (!/^2026-0[12]-0[12]$/.test(value) || !isSame)
    throw new Error(`Half-typed date: "${value}", ${isSame ? 'the same field' : 'another field'}`);
  if (before) await page.setViewportSize(before);
}

/**
 * stage1-look-lists AC-03 AC-04 AC-NFR-01: entries that open where they are pressed, with a real
 * mouse and real keys. A click that a story sends marks no text, and gives a focus that Safari does
 * not give. The story shows two pages of entries.
 */
export async function checkPresses(
  page: Page,
  { presses = false }: { readonly presses?: boolean },
): Promise<void> {
  if (!presses) return;
  const before = page.viewportSize();
  const settle = () => page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
  for (const [width, height] of [
    [1280, 800],
    [360, 640],
  ] as const) {
    await page.setViewportSize({ width, height });
    await settle();
    const entry = page.locator('main [data-entry]').nth(1);
    // The place is the third of the facts in a row, and one of the last lines of a card.
    const fact = entry.locator('span:not(:has(*))').last();
    const say = (step: string) => new Error(`Press at ${width}px: ${step}`);
    const expectList = async (step: string, isList: boolean) => {
      await settle();
      const found = (await page.locator('main [data-list]').count()) === 1;
      if (found !== isList) throw say(`${step}: the list is ${found ? 'still' : 'not'} there`);
    };
    const goBack = async () => {
      await page.locator('main a[href="/moderation"], main a[href^="/complaints"]').first().click();
      await entry.waitFor();
      await settle();
    };

    await expectList('at the start', true);
    await fact.click();
    await expectList('beside the link', false);
    await goBack();
    await fact.click({ modifiers: ['ControlOrMeta'] });
    await expectList('with a key held', true);

    await fact.scrollIntoViewIfNeeded();
    const text = await fact.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      const { left, top, height, width } = range.getBoundingClientRect();
      return { left, middle: top + height / 2, width };
    });
    await page.mouse.move(text.left + 1, text.middle);
    await page.mouse.down();
    await page.mouse.move(text.left + text.width / 2, text.middle, { steps: 5 });
    await page.mouse.up();
    await expectList('text marked', true);
    if (!(await page.evaluate(() => getSelection()?.toString()))) throw say('no text is marked');
    await page.evaluate(() => getSelection()?.removeAllRanges());

    await entry.locator('a').focus();
    await page.keyboard.press('Enter');
    await expectList('Enter on the link', false);
    await goBack();

    const filters = page.locator('main section button[aria-expanded]');
    // The waiting list has none.
    const isFiltered = (await filters.count()) > 0;
    for (const expanded of isFiltered ? ['true', 'false'] : []) {
      await filters.click();
      await settle();
      const [state, hasFocus] = await filters.evaluate((element) => [
        element.getAttribute('aria-expanded'),
        element === document.activeElement,
      ]);
      if (state !== expanded || !hasFocus)
        throw say(`filters: expanded is ${state}, ${hasFocus ? 'with' : 'without'} the focus`);
    }
  }
  const count = await page.locator('main [data-entry]').count();
  await page.locator('main [data-list] ~ * button').last().click();
  await page.locator('main [data-entry]').nth(count).waitFor();
  await settle();
  const hasFocus = await page
    .locator('main [data-entry] a')
    .nth(count)
    .evaluate((element) => element === document.activeElement);
  if (!hasFocus) throw new Error('Press: more entries, and the first new one has no focus');
  if (before) await page.setViewportSize(before);
}
