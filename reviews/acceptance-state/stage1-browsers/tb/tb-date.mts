// Date filter in WebKit at 360 and 1280: typing by segments, the effect on the list, and the rest of J-7 at 360
const KIT = '/private/tmp/claude-501/s/779546237886/scratchpad/hold92/kit.mts';
const { webkit, people, root, complaints, APPS } = await import(KIT);
const R = '/Users/ivn/Documents/github/mspr/tests/api/src/fixtures/';
const work = await import(R + 'staff-work.ts'); const media = await import(R + 'media.ts');
const OUT = '/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-browsers/tb';
const [unit, resident] = await Promise.all([work.unitNamed('Road'), people.signedInResident()]);
const { id, number } = await complaints.submitted(resident.visitor, await work.placeOf(unit, 3));
const person = await people.activeStaff(await root(), { role: 'EXECUTOR', cityId: people.CITY_A, unitIds: [unit.id] });
const cookie = await person.visitor.cookie('__Host-msrp_staff');
const b = await webkit.launch();
for (const width of [1280, 360]) {
  const c = await b.newContext({ ignoreHTTPSErrors: true, viewport: { width, height: 740 }, locale: 'uk-UA', hasTouch: width < 500 });
  await c.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
  await c.addCookies([{ name: '__Host-msrp_staff', value: cookie, domain: 'localhost', path: '/', secure: true, httpOnly: true, sameSite: 'Lax' }]);
  const p = await c.newPage(); p.setDefaultTimeout(15000);
  p.on('pageerror', (e: any) => console.log('PAGEERROR', e.message));
  await p.goto(APPS.portal + '/complaints'); await p.locator('h1').waitFor(); await p.waitForTimeout(1500);
  const filters = p.getByRole('button', { name: 'Фільтри' });
  if (await filters.isVisible()) await filters.click();
  const d = p.locator('input[type=date]').first(); await d.scrollIntoViewIfNeeded();
  const bx = (await d.boundingBox())!;
  await p.mouse.click(bx.x + 16, bx.y + bx.height / 2);
  for (const part of ['28', '12', '2026']) { await p.keyboard.type(part, { delay: 80 }); if (part !== '2026') await p.keyboard.press('ArrowRight'); }
  await p.waitForTimeout(1500);
  console.log(width, 'date typed by segments ->', JSON.stringify(await d.inputValue()), 'address has from=', /from=2026-12-28/.test(p.url()));
  await p.screenshot({ path: `${OUT}/w${width}-date-typed.png` });
  await p.getByRole('button', { name: 'Скинути фільтри' }).click(); await p.waitForTimeout(800);
  console.log(width, 'after reset date value', JSON.stringify(await d.inputValue()));
  if (width < 500) {
    await p.getByRole('link', { name: `Звернення № ${number}`, exact: true }).click();
    await p.getByRole('heading', { level: 1, name: `Звернення № ${number}` }).waitFor();
    await p.locator('canvas').scrollIntoViewIfNeeded(); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/w360-j7-6-card.png`, fullPage: true });
    await p.getByRole('button', { name: 'Взяти в роботу', exact: true }).click(); await p.getByText('Ви взяли звернення в роботу.').waitFor();
    for (const [open, shot] of [['Передати', 'j7-7-transfer-form'], ['Відхилити', 'j7-8-reject-form']]) {
      await p.getByRole('button', { name: open, exact: true }).click(); await p.waitForTimeout(600);
      await p.screenshot({ path: `${OUT}/w360-${shot}.png`, fullPage: true });
      await p.getByRole('button', { name: 'Скасувати', exact: true }).click();
    }
    await p.getByRole('button', { name: 'Позначити вирішеним', exact: true }).click();
    const form = p.getByRole('form', { name: 'Позначити вирішеним' });
    await form.getByLabel('Вибрати файли').setInputFiles([{ name: 'після-ремонту-дуже-довга-назва-файлу-з-камери-телефону.jpg', mimeType: 'image/jpeg', buffer: await media.photoBytes() }, { name: 'відео.mp4', mimeType: 'video/mp4', buffer: await media.videoBytes() }]);
    await form.getByText('Готово', { exact: true }).nth(1).waitFor({ timeout: 90000 });
    await p.screenshot({ path: `${OUT}/w360-j7-10-resolve-ready.png`, fullPage: true });
    await form.getByRole('button', { name: 'Позначити вирішеним' }).click();
    const q = p.getByRole('alertdialog').or(p.getByRole('dialog')).first(); await q.waitFor();
    await p.screenshot({ path: `${OUT}/w360-j7-11-confirm.png` });
    await q.getByRole('button', { name: 'Позначити вирішеним' }).click(); await p.getByText('Звернення вирішено.').waitFor(); await p.waitForTimeout(2500);
    await p.screenshot({ path: `${OUT}/w360-j7-12-resolved.png`, fullPage: true });
    console.log('360 overflow after resolve', await p.evaluate(() => document.documentElement.scrollWidth - innerWidth));
    const g = await (await b.newContext({ ignoreHTTPSErrors: true, viewport: { width: 360, height: 740 } })).newPage();
    await g.addInitScript(() => localStorage.setItem('msrp.locale', 'uk'));
    await g.goto(`${APPS.citizen}/complaints/${id}`); await g.getByText('Докази виконання').first().waitFor(); await g.waitForTimeout(2500);
    console.log('public media', JSON.stringify(await g.evaluate(() => ({ imgs: Array.from(document.querySelectorAll('main img')).map((i: any) => i.naturalWidth), videos: document.querySelectorAll('video').length, over: document.documentElement.scrollWidth - innerWidth }))));
    await g.screenshot({ path: `${OUT}/w360-j7-13-public.png`, fullPage: true });
  }
  await c.close();
}
await b.close(); process.exit(0);
