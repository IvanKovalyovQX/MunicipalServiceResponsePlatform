// City removed by a real click while the cursor is in a date field, and the 360 px case
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const admin = await root();
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(admin, { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookies = { admin: await admin.cookie('__Host-msrp_staff'), executor: await person.visitor.cookie('__Host-msrp_staff') };
for (const [name, engine] of [['webkit', webkit], ['chromium', pw.chromium]] as const) {
  const b = await engine.launch();
  for (const [who, width] of [['admin', 1280], ['executor', 360]] as const) {
    const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 800 } });
    await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
    await c.addCookies([{ name: '__Host-msrp_staff', value: cookies[who], domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    const state = async (label: string) => {
      await p.waitForTimeout(1200);
      const values = await p.locator('input[type=date]').evaluateAll((all: any[]) => all.map((e) => `${e.value || '-'}${e.matches(':disabled') ? '(locked)' : ''}`));
      const news = await p.locator('p[role=status]').allInnerTexts();
      console.log(name, label, '| fields', values.join(' '), '| address', new URL(p.url()).search.replace(/[0-9a-f-]{36}/g, '<id>') || '-', '|', news.join(' / ').trim() || '(no status)', '| focus', await p.evaluate(() => document.activeElement?.getAttribute('name') ?? document.activeElement?.tagName));
    };
    const type = async (parts: string[]) => {
      const box = (await p.locator('input[type=date]').first().boundingBox())!;
      await p.mouse.click(box.x + 16, box.y + box.height / 2);
      for (let n = 0; n < 3; n++) {
        for (const ch of parts[n]!) { await p.keyboard.press(ch); await p.waitForTimeout(200); }
        if (name === 'webkit' && n < 2) await p.keyboard.press('ArrowRight');
      }
    };
    await p.goto(APPS.portal + '/complaints'); await p.locator('h1').waitFor(); await p.waitForTimeout(1500);
    if (width < 500) {
      await p.getByRole('button', { name: 'Фільтри' }).click(); await p.waitForTimeout(400);
      await type(['01', '12', '2026']); await state('M1 360 typed, cursor in');
      await p.getByRole('heading', { level: 1 }).click(); await state('M1 360 left');
      await p.screenshot({ path: `${OUT}/r2-${name}-360-typed.png` });
    } else {
      const city = p.locator('select[name=cityId]');
      await city.selectOption({ label: 'Тестове місто' }); await p.waitForTimeout(900);
      await type(['01', '12', '2026']); await city.click(); await p.waitForTimeout(300); await city.selectOption({ index: 0 }); await state('A6 click the city list, remove city');
      await p.getByRole('heading', { level: 1 }).click(); await state('A6 then left');
      await city.selectOption({ label: 'Тестове місто' }); await p.waitForTimeout(900);
      await type(['01', '12', '2026']); for (let n = 0; n < 12 && (await p.evaluate(() => document.activeElement?.getAttribute('name'))) !== 'cityId'; n++) await p.keyboard.press('Shift+Tab');
      await state('A7 Shift+Tab back to the city list'); await city.selectOption({ index: 0 }); await state('A7 city removed');
    }
    await c.close();
  }
  await b.close();
}
process.exit(0);
