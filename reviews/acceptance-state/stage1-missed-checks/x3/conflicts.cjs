const L = require('./lib.cjs');
const { state, info, tabTo, sleep, said, open } = L;
const F = async (p, w) => console.log(' [' + w + ']', JSON.stringify(await info(p)));
const S = async (p) => console.log(' said', JSON.stringify(await said(p)));
const CITY = '/cities/11111111-1111-4111-8111-111111111111/rejection-reasons';
const fill = async (p, t) => {
  await p.keyboard.press('Meta+a');
  await p.keyboard.press('Backspace');
  await p.keyboard.insertText(t);
};

(async () => {
  const b = await L.chromium.launch();
  try {
    await L.control('/reset');
    const a = await open(b);
    const c = await open(b);
    for (const lang of ['uk', 'en']) {
      await L.control('/reset');
      const T =
        lang === 'uk'
          ? { edit: 'Редагувати', dis: 'Вимкнути', en: 'Увімкнути', ok: /^Вимкнути$/, spam: 'Спам', dup: 'Дублікат', ins: 'Недостатньо інформації', nm: 'Проблема не належить до міських служб', add: /^Додати причину$/, sw: /^УК / }
          : { edit: 'Edit', dis: 'Disable', en: 'Enable', ok: /^Disable$/, spam: 'Spam', dup: 'Duplicate', ins: 'Insufficient information', nm: 'Not a municipal problem', add: /^Add reason$/, sw: /^EN / };
      const btn = (v, n) => new RegExp('^' + v + ': ' + n);
      const load = async (p) => {
        await p.goto(L.BASE + CITY);
        await p.waitForSelector('main article');
        await sleep(500);
        if ((await p.evaluate(() => document.documentElement.lang)) !== lang) {
          await tabTo(p, T.sw);
          await p.keyboard.press('Enter');
          await sleep(900);
          await p.goto(L.BASE + CITY);
          await p.waitForSelector('main article');
          await sleep(500);
        }
        await said(p);
      };
      const press = async (p, target, wait = 900) => {
        await tabTo(p, target);
        await p.keyboard.press('Enter');
        await sleep(wait);
      };
      console.log('===== ' + lang);

      console.log('C1 edit conflict');
      await load(a);
      await load(c);
      await press(a, btn(T.edit, T.spam));
      await press(c, btn(T.edit, T.spam));
      await tabTo(c, /англійською|in English/);
      await fill(c, 'Spam two ' + lang);
      await c.keyboard.press('Enter');
      await sleep(1200);
      await tabTo(a, /українською|in Ukrainian/);
      await fill(a, 'Спам інший');
      await said(a);
      await a.keyboard.press('Enter');
      await sleep(1800);
      await F(a, 'A after conflict');
      await S(a);
      await state(a, lang + '-conflict-edit', { text: true });
      await a.screenshot({ path: L.S + '/' + lang + '-conflict-edit-vp.png' });

      console.log('C2 disable conflict, button stays');
      await load(a);
      await load(c);
      await press(a, btn(T.dis, T.dup));
      await press(c, btn(T.edit, T.dup));
      await tabTo(c, /українською|in Ukrainian/);
      await fill(c, lang === 'uk' ? 'Дублікат два' : 'Дублікат три');
      await c.keyboard.press('Enter');
      await sleep(1200);
      await tabTo(a, T.ok);
      await said(a);
      await a.keyboard.press('Enter');
      await sleep(1800);
      await F(a, 'A after conflict');
      await S(a);
      await state(a, lang + '-conflict-disable');
      await a.screenshot({ path: L.S + '/' + lang + '-conflict-disable-vp.png' });

      console.log('C3 disable conflict, button gone');
      await load(a);
      await load(c);
      await press(a, btn(T.dis, T.ins));
      await press(c, btn(T.dis, T.ins));
      await press(c, T.ok, 1500);
      await tabTo(a, T.ok);
      await said(a);
      await a.keyboard.press('Enter');
      await sleep(1800);
      await F(a, 'A after conflict');
      await S(a);
      await state(a, lang + '-conflict-disable-gone');

      console.log('C4 enable conflict (no dialog)');
      await load(a);
      await load(c);
      await press(c, btn(T.en, T.ins), 1500);
      await tabTo(a, btn(T.en, T.ins));
      await said(a);
      await a.keyboard.press('Enter');
      await sleep(1800);
      await F(a, 'A after conflict');
      await S(a);
      await state(a, lang + '-conflict-enable');
      await a.screenshot({ path: L.S + '/' + lang + '-conflict-enable-vp.png' });

      console.log('SHORT add: where is the focus');
      await load(a);
      await press(a, T.add);
      await tabTo(a, /українською|in Ukrainian/);
      await fill(a, 'Коротка ' + lang);
      await a.keyboard.press('Tab');
      await fill(a, 'Short ' + lang);
      await a.keyboard.press('Enter');
      await sleep(1800);
      await F(a, 'after short add');
      console.log(' scrollY', await a.evaluate(() => scrollY));
      await a.screenshot({ path: L.S + '/' + lang + '-short-add-vp.png' });
      await a.keyboard.press('Tab');
      await sleep(200);
      await F(a, 'next Tab');

      console.log('SERVICE stopped');
      await load(a);
      await press(a, btn(T.dis, T.nm));
      console.log(' ', await L.control('/stop', { service: 'catalog-service' }));
      try {
        await tabTo(a, T.ok);
        await said(a);
        await a.keyboard.press('Enter');
        await sleep(6000);
        await F(a, 'confirm with service stopped');
        await S(a);
        await state(a, lang + '-disable-unavailable', { text: true });
        await a.keyboard.press('Escape');
        await sleep(600);
        await F(a, 'after Escape');
        await press(a, T.add, 3000);
        await F(a, 'add dialog, service stopped');
        if (await a.locator('dialog[open]').count()) {
          await tabTo(a, /українською|in Ukrainian/);
          await fill(a, 'Ще одна');
          await a.keyboard.press('Tab');
          await fill(a, 'One more');
          await said(a);
          await a.keyboard.press('Enter');
          await sleep(6000);
          await F(a, 'save with service stopped');
          await S(a);
          await state(a, lang + '-add-unavailable', { text: true });
          await a.keyboard.press('Escape');
          await sleep(600);
          await F(a, 'after Escape');
        }
        await a.goto(L.BASE + CITY);
        await sleep(12000);
        await state(a, lang + '-load-error', { text: true });
        if (await a.getByRole('button', { name: /Спробувати ще раз|Try again/ }).count()) {
          await tabTo(a, /Спробувати ще раз|Try again/);
          await F(a, 'retry button');
          console.log(' ', await L.control('/start', { service: 'catalog-service' }));
          await sleep(4000);
          await a.keyboard.press('Enter');
          await sleep(4000);
          await F(a, 'after retry');
          await state(a, lang + '-after-retry');
        }
      } finally {
        console.log(' ', await L.control('/start', { service: 'catalog-service' }));
        await sleep(3000);
      }

      console.log('ENABLE failure (lost answer)');
      await L.control('/reset');
      await load(a);
      await press(a, btn(T.dis, T.spam));
      await press(a, T.ok, 1500);
      await load(a);
      console.log(' ', await L.control('/loseAnswer', { method: 'PUT', part: '/rejection-reasons/', count: '1' }));
      await tabTo(a, btn(T.en, T.spam));
      await said(a);
      await a.keyboard.press('Enter');
      await sleep(2500);
      await F(a, 'after failed enable');
      await S(a);
      await state(a, lang + '-enable-failed', { text: true });
      await L.control('/loseAnswer', { method: 'PUT', part: '/rejection-reasons/', count: '0' });
    }
    console.log('===== unknown city');
    await a.goto(L.BASE + '/cities/99999999-9999-4999-8999-999999999999/rejection-reasons');
    await sleep(1500);
    await state(a, 'en-unknown-city', { text: true });
    await tabTo(a, /^УК /);
    await a.keyboard.press('Enter');
    await sleep(900);
    await state(a, 'uk-unknown-city', { text: true });
  } finally {
    console.log(await L.control('/start', { service: 'catalog-service' }));
    console.log(await L.control('/reset'));
    await b.close();
  }
})();
