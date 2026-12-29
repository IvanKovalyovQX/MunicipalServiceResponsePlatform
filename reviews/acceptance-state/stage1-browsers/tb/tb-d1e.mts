// Chromium: "from" after "to" (the first run had an invalid "to" at that step)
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
const p = await c.newPage(); p.setDefaultTimeout(8000);
await p.goto(APPS.portal + '/complaints?from=2026-12-01&to=2026-12-10'); await p.locator('input[type=date]').first().waitFor(); await p.waitForTimeout(1500);
const d = p.locator('input[type=date]').first(); const box = (await d.boundingBox())!;
await p.mouse.click(box.x + 16, box.y + box.height / 2); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
for (const ch of '2027') { await p.keyboard.press(ch); await p.waitForTimeout(200); }
await p.getByRole('heading', { level: 1 }).click(); await p.waitForTimeout(900);
console.log(JSON.stringify(await d.inputValue()), new URL(p.url()).search, (await p.locator('p[role=status]').allInnerTexts()).join(''));
await p.screenshot({ path: `${OUT}/r2-chromium-from-after-to.png` });
await b.close(); process.exit(0);
