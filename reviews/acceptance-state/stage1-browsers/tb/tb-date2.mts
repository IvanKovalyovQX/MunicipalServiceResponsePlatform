// Control experiment for typing a date: app field and plain field, WebKit and Chromium
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const R = '/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/';
const work = await import(R + 'staff-work.ts');
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
async function type(p: any, d: any, order: string[]) {
  const bx = (await d.boundingBox())!;
  await p.mouse.click(bx.x + 16, bx.y + bx.height / 2);
  const trail: string[] = [];
  for (let i = 0; i < order.length; i++) {
    for (const ch of order[i]!) { await p.keyboard.press(ch); await p.waitForTimeout(250); trail.push(`${ch}:${await d.inputValue() || '-'}`); }
    if (i < 2) await p.keyboard.press('ArrowRight');
  }
  return trail.join(' ');
}
for (const [name, engine] of [['webkit', webkit], ['chromium', pw.chromium]] as const) {
  const b = await engine.launch();
  const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 }, locale: 'en-GB' });
  await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
  await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  const p = await c.newPage();
  await p.goto(APPS.portal + '/complaints'); await p.locator('input[type=date]').first().waitFor(); await p.waitForTimeout(1500);
  const order = ['28', '12', '2026'];
  const d = p.locator('input[type=date]').first();
  console.log(name, 'APP ', await type(p, d, order), '| url', new URL(p.url()).search);
  await p.setContent('<input type="date" style="height:44px">');
  console.log(name, 'PLAIN', await type(p, p.locator('input'), order));
  await b.close();
}
process.exit(0);
