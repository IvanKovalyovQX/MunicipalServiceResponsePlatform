// Chromium control, day month year typed straight through: plain field and app field
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
const b = await pw.chromium.launch();
const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const p = await c.newPage();
async function attempt(d: any) {
  const bx = (await d.boundingBox())!;
  await p.mouse.click(bx.x + 16, bx.y + bx.height / 2);
  for (const k of '31122026') { await p.keyboard.press(k); await p.waitForTimeout(300); }
  await p.waitForTimeout(1500); return d.inputValue();
}
await p.setContent('<input type="date">');
console.log('plain', JSON.stringify(await attempt(p.locator('input'))));
await p.goto(APPS.portal + '/complaints'); await p.locator('input[type=date]').nth(1).waitFor(); await p.waitForTimeout(1500);
console.log('app', JSON.stringify(await attempt(p.locator('input[type=date]').nth(1))), new URL(p.url()).search);
await p.screenshot({ path: `${OUT}/date-to-chromium-straight.png` });
await b.close(); process.exit(0);
