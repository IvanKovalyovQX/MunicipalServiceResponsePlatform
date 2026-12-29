// Round 2: recheck of D-1 with real keys, WebKit and Chromium
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, complaints, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const [unit, resident, admin] = await Promise.all([work.unitNamed('Road'), people.signedInResident(), root()]);
await complaints.submitted(resident.visitor, await work.placeOf(unit, 5));
const person = await people.activeStaff(admin, { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookies = { executor: await person.visitor.cookie('__Host-msrp_staff'), admin: await admin.cookie('__Host-msrp_staff') };

for (const [name, engine] of [['webkit', webkit], ['chromium', pw.chromium]] as const) {
  const b = await engine.launch();
  const open = async (who: 'executor' | 'admin', width = 1280) => {
    const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 800 } });
    await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
    await c.addCookies([{ name: '__Host-msrp_staff', value: cookies[who], domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
    const p = await c.newPage(); p.setDefaultTimeout(8000);
    p.on('pageerror', (e: any) => console.log(name, 'PAGEERROR', e.message));
    return p;
  };
  const field = (p: any, i: number) => p.locator('input[type=date]').nth(i);
  const state = async (p: any, label: string) => {
    await p.waitForTimeout(900);
    const q = new URL(p.url()).searchParams;
    const values = await p.locator('input[type=date]').evaluateAll((all: any[]) => all.map((e) => `${e.value || '-'}${e.disabled || e.matches(':disabled') ? '(locked)' : ''}`));
    const news = (await p.locator('p[role=status]').last().innerText()).trim();
    const bad = await p.getByText('Фільтри в адресі неправильні.').count();
    console.log(name, label, '| fields', values.join(' '), '| address', `from=${q.get('from') ?? '-'} to=${q.get('to') ?? '-'}`, '|', news || '(no status)', bad ? '| BAD-FILTERS' : '');
  };
  // Puts the cursor into the day segment, then moves `skip` segments to the right.
  const cursor = async (p: any, i: number, skip = 0) => {
    const box = (await field(p, i).boundingBox())!;
    await p.mouse.click(box.x + 16, box.y + box.height / 2);
    for (let n = 0; n < skip; n++) await p.keyboard.press('ArrowRight');
  };
  const keys = async (p: any, text: string) => { for (const ch of text) { await p.keyboard.press(ch); await p.waitForTimeout(200); } };
  const typeDate = async (p: any, i: number, d: string, m: string, y: string) => {
    await cursor(p, i); await keys(p, d);
    if (name === 'webkit') await p.keyboard.press('ArrowRight');
    await keys(p, m);
    if (name === 'webkit') await p.keyboard.press('ArrowRight');
    await keys(p, y);
  };
  const leave = (p: any) => p.getByRole('heading', { level: 1 }).click();
  const load = async (p: any, query = '') => {
    await p.goto(APPS.portal + '/complaints' + query); await field(p, 0).waitFor(); await p.waitForTimeout(1500);
  };

  const p = await open('executor');
  await load(p); await state(p, 'start');
  await typeDate(p, 0, '01', '12', '2026'); await state(p, 'S1 from typed, cursor in');
  await leave(p); await state(p, 'S1 from typed, left');
  await typeDate(p, 1, '31', '12', '2026'); await state(p, 'S2 to typed, cursor in');
  await leave(p); await state(p, 'S2 to typed, left');
  await cursor(p, 0); await keys(p, '29'); await leave(p); await state(p, 'S3 from: day changed to 29');
  await cursor(p, 0, 2); await keys(p, '2025'); await state(p, 'S3 from: year retyped 2025, cursor in'); await leave(p); await state(p, 'S3 from: year 2025, left');
  await cursor(p, 1, 1); await keys(p, '11'); await leave(p); await state(p, 'S3 to: month 11');
  await cursor(p, 0, 2); await keys(p, '2027'); await leave(p); await state(p, 'S4 from after to');
  await p.screenshot({ path: `${OUT}/r2-${name}-from-after-to.png` });
  await cursor(p, 0, 2); await keys(p, '2025'); await leave(p); await state(p, 'S4 corrected');
  // emptied with the keyboard: every segment
  await cursor(p, 0); for (let n = 0; n < 3; n++) { for (let k = 0; k < 4; k++) await p.keyboard.press('Backspace'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); }
  await state(p, 'S5 from emptied, cursor in'); await leave(p); await state(p, 'S5 from emptied, left');
  await p.screenshot({ path: `${OUT}/r2-${name}-emptied.png` });
  // only one segment deleted
  await load(p, '?from=2026-12-01&to=2026-12-31'); await state(p, 'S6 opened with dates in address');
  await cursor(p, 1); await p.keyboard.press('Backspace'); await p.keyboard.press('Backspace'); await leave(p); await state(p, 'S5b to: only the day deleted, left');
  await p.screenshot({ path: `${OUT}/r2-${name}-part-deleted.png` });
  // Clear filters after leaving, and with the cursor still in the field
  await load(p, '?from=2026-12-01&to=2026-12-31');
  await p.getByRole('button', { name: 'Скинути фільтри' }).click(); await state(p, 'S7 clear');
  await load(p);
  await typeDate(p, 0, '01', '12', '2026'); await p.getByRole('button', { name: 'Скинути фільтри' }).click(); await state(p, 'S7 clear, cursor was in from'); await leave(p); await state(p, 'S7 ... then left');
  await load(p, '?from=2026-12-01');
  await cursor(p, 0, 2); await keys(p, '20'); await p.getByRole('button', { name: 'Скинути фільтри' }).click(); await state(p, 'S7 clear in the middle of a year'); await leave(p); await state(p, 'S7 ... then left');
  await load(p);
  await typeDate(p, 0, '01', '12', '26'); await state(p, 'S8 two-digit year, cursor in'); await leave(p); await state(p, 'S8 two-digit year, left');
  await p.screenshot({ path: `${OUT}/r2-${name}-two-digit.png` });
  await cursor(p, 0, 2); await keys(p, '2026'); await leave(p); await state(p, 'S8 recovery with full year');
  await load(p);
  await typeDate(p, 1, '31', '12', '26'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await p.keyboard.press('Tab'); await state(p, 'S8b to two-digit year, left by Tab');
  await load(p);
  await typeDate(p, 0, '01', '12', '2026'); await p.keyboard.press('Enter'); await state(p, 'S9 Enter');
  await load(p);
  await typeDate(p, 1, '01', '12', '2026'); await p.reload(); await field(p, 0).waitFor(); await p.waitForTimeout(1200); await state(p, 'S9 reload with cursor in');
  // two-digit year, then straight to a complaint
  await load(p);
  await typeDate(p, 0, '01', '12', '26'); const link = p.getByRole('link', { name: /^Звернення №/ }).first();
  if (await link.count()) { await link.click().catch(() => console.log(name, 'S10 link could not be clicked')); await p.waitForTimeout(1200); console.log(name, 'S10 two-digit year then click a complaint ->', new URL(p.url()).pathname.replace(/[0-9a-f-]{36}/, '<id>') + new URL(p.url()).search); }
  // calendar popup
  await load(p);
  const box = (await field(p, 0).boundingBox())!; await p.mouse.click(box.x + box.width - 16, box.y + box.height / 2); await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/r2-${name}-popup.png` });
  await p.context().close();

  const a = await open('admin');
  await load(a); await state(a, 'A1 admin, no city');
  const city = a.locator('select[name=cityId]');
  await city.selectOption({ label: 'Тестове місто' }); await a.waitForTimeout(900); await state(a, 'A2 city chosen');
  await typeDate(a, 0, '01', '12', '2026'); await typeDate(a, 1, '31', '12', '2026'); await leave(a); await state(a, 'A3 admin typed both');
  await cursor(a, 1, 2); await city.selectOption({ label: 'Друге тестове місто' }); await state(a, 'A4 other city, cursor was in to');
  await city.selectOption({ label: 'Тестове місто' }); await typeDate(a, 0, '01', '12', '2026');
  await city.selectOption({ index: 0 }); await state(a, 'A5 city removed right after typing'); await leave(a); await state(a, 'A5 ... then left');
  await a.context().close();

  const m = await open('executor', 360);
  await load(m).catch(() => {});
  await m.getByRole('button', { name: 'Фільтри' }).click(); await m.waitForTimeout(400);
  await typeDate(m, 0, '01', '12', '2026'); await leave(m); await state(m, 'M1 360 px typed');
  await m.context().close();
  await b.close();
}
process.exit(0);
