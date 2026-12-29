// Select and date fields, WebKit against Chromium
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
const sizes = (p: any) => p.evaluate(() => Array.from(document.querySelectorAll('select,input:not([type=checkbox]):not([type=radio])')).filter((e: any) => e.offsetParent).map((e: any) => `${e.tagName}${e.type === 'date' ? ':date' : ''}=${Math.round(e.getBoundingClientRect().height)}`));
for (const [name, type] of [['webkit', webkit], ['chromium', pw.chromium]] as const) {
  const b = await type.launch();
  for (const width of [1280, 360]) {
    const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 800 }, locale: 'uk-UA' });
    await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
    await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    const p = await c.newPage();
    await p.goto(APPS.portal + '/complaints'); await p.locator('h1').waitFor(); await p.waitForTimeout(1500);
    if (!(await p.locator('select').first().isVisible())) {
      for (const x of await p.locator('details > summary, button[aria-expanded=false]').all()) await x.click();
      await p.waitForTimeout(500);
    }
    console.log(name, width, 'queue', JSON.stringify(await sizes(p)));
    await p.screenshot({ path: `${OUT}/cmp-${name}-${width}-queue.png` });
    const d = p.locator('input[type=date]').first();
    if (await d.isVisible()) {
      const bx = (await d.boundingBox())!;
      await p.mouse.click(bx.x + 16, bx.y + bx.height / 2); await p.keyboard.type('28122026', { delay: 80 }); await p.waitForTimeout(500);
      console.log(name, width, 'typed date ->', JSON.stringify(await d.inputValue()));
      await p.screenshot({ path: `${OUT}/cmp-${name}-${width}-date.png` });
    }
    await c.clearCookies(); await p.goto(APPS.portal + '/request-access'); await p.locator('select').first().waitFor(); await p.waitForTimeout(500);
    console.log(name, width, 'access', JSON.stringify(await sizes(p)));
    await p.screenshot({ path: `${OUT}/cmp-${name}-${width}-access.png` }); await c.close();
  }
  await b.close();
}
process.exit(0);
