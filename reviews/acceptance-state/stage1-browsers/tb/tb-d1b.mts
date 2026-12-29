// Runs tb-d1.mts again for one part: a tolerant copy of the state reader is made at run time.
// Usage: PART=chromium or PART=admin
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const admin = await root();
const cookie = await admin.cookie('__Host-msrp_staff');
for (const [name, engine] of [['webkit', webkit], ['chromium', pw.chromium]] as const) {
  const b = await engine.launch();
  const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
  await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
  await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  const a = await c.newPage(); a.setDefaultTimeout(8000);
  a.on('pageerror', (e: any) => console.log(name, 'PAGEERROR', e.message));
  const field = (i: number) => a.locator('input[type=date]').nth(i);
  const state = async (label: string) => {
    await a.waitForTimeout(1200);
    const values = await a.locator('input[type=date]').evaluateAll((all: any[]) => all.map((e) => `${e.value || '-'}${e.matches(':disabled') ? '(locked)' : ''}`));
    const news = await a.locator('p[role=status]').allInnerTexts();
    console.log(name, label, '| fields', values.join(' '), '| address', new URL(a.url()).search.replace(/[0-9a-f-]{36}/g, '<id>') || '-', '|', news.join(' / ').trim() || '(no status)');
  };
  const type = async (i: number, parts: string[]) => {
    const box = (await field(i).boundingBox())!;
    await a.mouse.click(box.x + 16, box.y + box.height / 2);
    for (let n = 0; n < 3; n++) {
      for (const ch of parts[n]!) { await a.keyboard.press(ch); await a.waitForTimeout(200); }
      if (name === 'webkit' && n < 2) await a.keyboard.press('ArrowRight');
    }
  };
  await a.goto(APPS.portal + '/complaints'); await field(0).waitFor(); await a.waitForTimeout(1500); await state('A1 admin, no city');
  const city = a.locator('select[name=cityId]');
  await city.selectOption({ label: 'Тестове місто' }); await state('A2 city chosen');
  await type(0, ['01', '12', '2026']); await type(1, ['12', '12', '2026']); await a.getByRole('heading', { level: 1 }).click(); await state('A3 typed both');
  await city.selectOption({ label: 'Друге тестове місто' }); await state('A4 other city');
  await city.selectOption({ label: 'Тестове місто' }); await state('A4b back to first city');
  await type(0, ['01', '12', '2026']); await state('A5 typed from, cursor in');
  await city.selectOption({ index: 0 }); await state('A5 city removed');
  console.log(name, 'A5 options', JSON.stringify(await city.locator('option').allInnerTexts()));
  await a.screenshot({ path: `${OUT}/r2-${name}-admin-nocity.png` });
  await b.close();
}
process.exit(0);
