// Chromium control: find the key sequence that fills a plain date field, then use it on the app
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
const b = await pw.chromium.launch();
const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 }, locale: 'en-US' });
await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const p = await c.newPage();
async function attempt(d: any, keys: string[]) {
  await d.fill(''); await d.focus();
  for (const k of keys) { await p.keyboard.press(k); await p.waitForTimeout(250); }
  await p.waitForTimeout(800); return d.inputValue();
}
const variants: Record<string, string[]> = {
  auto: [...'12312026'],
  tabs: ['1', '2', 'Tab', '3', '1', 'Tab', ...'2026'],
  arrows: ['1', '2', 'ArrowRight', '3', '1', 'ArrowRight', ...'2026'],
};
await p.setContent('<input type="date">');
for (const [n, k] of Object.entries(variants)) console.log('plain', n, JSON.stringify(await attempt(p.locator('input'), k)));
for (const [n, k] of Object.entries(variants)) {
  await p.goto(APPS.portal + '/complaints'); await p.locator('input[type=date]').nth(1).waitFor(); await p.waitForTimeout(1500);
  console.log('app', n, JSON.stringify(await attempt(p.locator('input[type=date]').nth(1), k)), new URL(p.url()).search);
}
await b.close(); process.exit(0);
