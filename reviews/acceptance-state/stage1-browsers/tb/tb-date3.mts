// Typing the "to" date into the app: WebKit (day.month.year) and Chromium (month/day/year in headless)
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, complaints, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const R = '/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/';
const work = await import(R + 'staff-work.ts');
const [unit, resident] = await Promise.all([work.unitNamed('Road'), people.signedInResident()]);
const { number } = await complaints.submitted(resident.visitor, await work.placeOf(unit, 4));
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
for (const [name, engine, parts, arrows] of [['webkit', webkit, ['31', '12', '2026'], true], ['chromium', pw.chromium, ['12', '31', '2026'], false]] as const) {
  const b = await engine.launch();
  const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 }, locale: 'en-GB' });
  await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
  await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  const p = await c.newPage();
  for (const attempt of [1, 2]) {
    const link = p.getByRole('link', { name: `Звернення № ${number}`, exact: true });
    await p.goto(APPS.portal + '/complaints'); await link.waitFor(); await p.waitForTimeout(1500);
    const d = p.locator('input[type=date]').nth(1); const bx = (await d.boundingBox())!;
    await p.mouse.click(bx.x + 16, bx.y + bx.height / 2);
    for (let i = 0; i < 3; i++) { await p.keyboard.type(parts[i]!, { delay: 300 }); if (arrows && i < 2) await p.keyboard.press('ArrowRight'); }
    await p.waitForTimeout(2000);
    console.log(name, attempt, 'to=31.12.2026 typed -> value', JSON.stringify(await d.inputValue()), 'url', new URL(p.url()).search, '| today complaint still listed:', await link.count());
    await p.screenshot({ path: `${OUT}/date-to-${name}-${attempt}.png` });
  }
  await b.close();
}
process.exit(0);
