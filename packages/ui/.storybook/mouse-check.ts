import type { Page } from 'playwright';

const MENU = 'header:not(main *) button[aria-expanded]';

/**
 * stage1-look-frame AC-03 AC-NFR-02: the menu of the header with a real mouse. Safari gives no focus
 * to what is pressed, and the click that a story sends hides that.
 */
export async function checkMouse(
  page: Page,
  { mouse = false }: { readonly mouse?: boolean },
): Promise<void> {
  if (!mouse) return;
  const before = page.viewportSize();
  const expectState = async (step: string, isOpen: boolean, focus: string) => {
    await page.evaluate(() => new Promise((done) => setTimeout(done, 100)));
    const found = await page.evaluate((menu) => {
      const element = document.activeElement;
      return {
        isOpen: document.querySelector(menu)?.ariaExpanded === 'true',
        focus: element?.outerHTML.slice(0, 80),
      };
    }, MENU);
    const hasFocus = await page
      .locator(focus)
      .first()
      .evaluate((element) => element === document.activeElement);
    if (found.isOpen !== isOpen || !hasFocus)
      throw new Error(
        `Mouse, ${step}: the menu is ${found.isOpen ? 'open' : 'closed'}, focus on ${found.focus}`,
      );
  };
  const menu = page.locator(MENU);
  await page.setViewportSize({ width: 360, height: 640 });
  await menu.click();
  await expectState('menu pressed', true, MENU);
  await page.keyboard.press('Escape');
  await expectState('Escape', false, MENU);
  await menu.click();
  await page.locator('header nav a[aria-current]').click();
  await expectState('link of this page', false, MENU);
  await menu.click();
  await page.locator('header fieldset button[aria-pressed="false"]').click();
  await expectState('other language', true, 'header fieldset button[aria-pressed="true"]');
  await page.locator('header fieldset button[aria-pressed="false"]').click();
  await page.keyboard.press('Escape');
  await expectState('Escape after the language', false, MENU);
  await menu.click();
  await page.setViewportSize({ width: 1280, height: 800 });
  await expectState('wide window', false, 'header nav a');
  if (before) await page.setViewportSize(before);
}
