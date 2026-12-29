// The executor scenarios of tb-d1.mts for Chromium (the first run stopped before it reached them).
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { people, root, APPS } = await import(KIT);
const pw = await import('/Users/ivn/Documents/github/mspr/tests/e2e/node_modules/@playwright/test/index.mjs') as any;
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const work = await import('/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/staff-work.ts');
const unit = await work.unitNamed('Road');
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
const name = 'chromium';
const b = await pw.chromium.launch();
const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1280, height: 800 } });
await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
const p = await c.newPage(); p.setDefaultTimeout(8000);
p.on('pageerror', (e: any) => console.log(name, 'PAGEERROR', e.message));
const field = (i: number) => p.locator('input[type=date]').nth(i);
const state = async (label: string) => {
  await p.waitForTimeout(900);
  const q = new URL(p.url()).searchParams;
  const values = await p.locator('input[type=date]').evaluateAll((all: any[]) => all.map((e) => e.value || '-'));
  const news = (await p.locator('p[role=status]').allInnerTexts()).join(' / ').trim();
  const bad = await p.getByText('Фільтри в адресі неправильні.').count();
  console.log(name, label, '| fields', values.join(' '), '| address', `from=${q.get('from') ?? '-'} to=${q.get('to') ?? '-'}`, '|', news || '(no status)', bad ? '| BAD-FILTERS' : '');
};
const cursor = async (i: number, skip = 0) => {
  const box = (await field(i).boundingBox())!;
  await p.mouse.click(box.x + 16, box.y + box.height / 2);
  for (let n = 0; n < skip; n++) await p.keyboard.press('ArrowRight');
};
const keys = async (text: string) => { for (const ch of text) { await p.keyboard.press(ch); await p.waitForTimeout(200); } };
// Headless Chromium shows day, month, year and moves on by itself.
const typeDate = async (i: number, d: string, m: string, y: string) => { await cursor(i); await keys(d + m + y); };
const leave = () => p.getByRole('heading', { level: 1 }).click();
const load = async (query = '') => { await p.goto(APPS.portal + '/complaints' + query); await field(0).waitFor(); await p.waitForTimeout(1500); };
const clear = () => p.getByRole('button', { name: 'Скинути фільтри' }).click();

await load(); await state('start');
await typeDate(0, '01', '12', '2026'); await state('S1 from typed, cursor in'); await leave(); await state('S1 left');
await typeDate(1, '31', '12', '2026'); await state('S2 to typed, cursor in'); await leave(); await state('S2 left');
await cursor(0); await keys('29'); await leave(); await state('S3 from: day 29');
await cursor(0, 2); await keys('2025'); await leave(); await state('S3 from: year 2025');
await cursor(1, 1); await keys('11'); await leave(); await state('S3 to: month 11');
await cursor(0, 2); await keys('2027'); await leave(); await state('S4 from after to');
await cursor(0, 2); await keys('2025'); await leave(); await state('S4 corrected');
await cursor(0); for (let n = 0; n < 3; n++) { await p.keyboard.press('Backspace'); await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200); }
await state('S5 from emptied, cursor in'); await leave(); await state('S5 left');
await load('?from=2026-12-01&to=2026-12-31'); await state('S6 opened with dates in address');
await cursor(1); await p.keyboard.press('Backspace'); await leave(); await state('S5b to: only the day deleted');
await p.screenshot({ path: `${OUT}/r2-${name}-part-deleted.png` });
await load('?from=2026-12-01&to=2026-12-31'); await clear(); await state('S7 clear');
await load(); await typeDate(0, '01', '12', '2026'); await clear(); await state('S7 clear, cursor was in from'); await leave(); await state('S7 then left');
await load('?from=2026-12-01'); await cursor(0, 2); await keys('20'); await clear(); await state('S7 clear in the middle of a year'); await leave(); await state('S7 then left');
await load(); await typeDate(0, '01', '12', '26'); await state('S8 two-digit year, cursor in'); await leave(); await state('S8 left');
await p.screenshot({ path: `${OUT}/r2-${name}-two-digit.png` });
await cursor(0, 2); await keys('2026'); await leave(); await state('S8 recovery with full year');
await load(); await typeDate(1, '31', '12', '26'); for (let n = 0; n < 3; n++) await p.keyboard.press('Tab'); await state('S8b to two-digit year, left by Tab');
await load(); await typeDate(0, '01', '12', '2026'); await p.keyboard.press('Enter'); await state('S9 Enter');
await load(); await typeDate(0, '01', '12', '26');
const link = p.getByRole('link', { name: /^Звернення №/ }).first();
await link.click().catch(() => console.log(name, 'S10 link could not be clicked')); await p.waitForTimeout(1200);
console.log(name, 'S10 two-digit year then click a complaint ->', new URL(p.url()).pathname.replace(/[0-9a-f-]{36}/, '<id>') + new URL(p.url()).search);
// calendar popup
await load();
const box = (await field(0).boundingBox())!; await p.mouse.click(box.x + box.width - 20, box.y + box.height / 2); await p.waitForTimeout(800);
await p.screenshot({ path: `${OUT}/r2-${name}-popup.png` });
await p.keyboard.press('Enter'); await p.waitForTimeout(500); await leave(); await state('P1 popup, Enter, left');
await p.setViewportSize({ width: 360, height: 800 }); await load(); await p.getByRole('button', { name: 'Фільтри' }).click(); await typeDate(0, '01', '12', '2026'); await leave(); await state('M1 360 px typed');
await b.close(); process.exit(0);
