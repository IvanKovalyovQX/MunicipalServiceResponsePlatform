const L = require('./lib.cjs');
const { info, tabTo, sleep, open, state } = L;
const CITY = '/cities/11111111-1111-4111-8111-111111111111/rejection-reasons';

(async () => {
  const b = await L.chromium.launch();
  try {
    await L.control('/reset');
    const a = await open(b);
    for (const [opener, how, wait] of [
      [/^(Додати причину|Add reason)$/, 'Cancel', 12000],
      [/^(Редагувати|Edit): (Спам|Spam)$/, 'Escape', 12000],
      [/^(Додати причину|Add reason)$/, 'Escape', 500],
    ]) {
      await a.goto(L.BASE + CITY);
      await a.waitForSelector('main article');
      await sleep(800);
      await tabTo(a, opener);
      console.log(await L.control('/stop', { service: 'catalog-service' }));
      try {
        await a.keyboard.press('Enter');
        await sleep(wait);
        console.log('dialog', JSON.stringify(await info(a)), 'cards behind:', await a.locator('main article').count());
        if (how === 'Cancel') {
          await tabTo(a, /^(Скасувати|Cancel)$/);
          await a.keyboard.press('Enter');
        } else await a.keyboard.press('Escape');
        await sleep(800);
        console.log(how, 'after', wait, 'ms -> focus', JSON.stringify(await info(a)), 'cards:', await a.locator('main article').count());
        await sleep(12000);
        console.log(' 12 s later', JSON.stringify(await info(a)), 'cards:', await a.locator('main article').count());
        if (how === 'Cancel') await state(a, 'focus-lost', { text: false });
        await a.keyboard.press('Tab');
        console.log(' next Tab', JSON.stringify(await info(a)));
      } finally {
        console.log(await L.control('/start', { service: 'catalog-service' }));
        await sleep(3000);
      }
    }
  } finally {
    console.log(await L.control('/start', { service: 'catalog-service' }));
    console.log(await L.control('/reset'));
    await b.close();
  }
})();
