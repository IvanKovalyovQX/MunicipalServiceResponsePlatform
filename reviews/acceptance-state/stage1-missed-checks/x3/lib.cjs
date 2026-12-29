// Helpers of NFR accessibility part X3 (reasons page). Writes screenshots only, beside itself.
const R = '/Users/ivn/Documents/github/mspr/node_modules/.pnpm/';
const { chromium } = require(R + 'playwright@1.66.1/node_modules/playwright');
const AXE = R + 'axe-core@4.14.1/node_modules/axe-core/axe.min.js';
const BASE = 'http://localhost:8575';
const CTL = 'http://localhost:8590';
const S = __dirname;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const used = new Set();

async function code() {
  for (;;) {
    const h = await (await fetch(CTL)).text();
    const c = h.match(/root@example\.test<\/td><td>(\d{6})/)[1];
    if (!used.has(c)) {
      used.add(c);
      return c;
    }
    await sleep(3000);
  }
}
async function control(path, params = {}) {
  const r = await fetch(CTL + path, { method: 'POST', body: new URLSearchParams(params) });
  const h = await r.text();
  return (h.match(/<p role=status>(.*?)<\/p>/) || [])[1] || r.status;
}
const info = (p) =>
  p.evaluate(() => {
    const e = document.activeElement;
    if (!e || e === document.body) return { tag: 'BODY' };
    const cs = getComputedStyle(e);
    const r = e.getBoundingClientRect();
    const txt = (ids) => ids.split(' ').map((i) => document.getElementById(i)?.textContent).join(' | ');
    const name =
      e.getAttribute('aria-label') ||
      (e.labels && e.labels[0]?.textContent) ||
      (e.getAttribute('aria-labelledby') && txt(e.getAttribute('aria-labelledby'))) ||
      e.textContent.trim();
    const o = { tag: e.tagName, name: name.slice(0, 200) };
    if (e.getAttribute('aria-describedby')) o.desc = txt(e.getAttribute('aria-describedby')).slice(0, 200);
    const ring = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
    if (!ring) o.ring = 'NONE';
    if (!(r.top >= 0 && r.bottom <= innerHeight + 1 && r.left >= 0 && r.right <= innerWidth + 1))
      o.offscreen = [Math.round(r.top), Math.round(r.bottom)];
    return o;
  });
const layout = (p) =>
  p.evaluate(() => {
    const d = document.documentElement;
    const out = [];
    for (const e of document.querySelectorAll('body *')) {
      const r = e.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (r.right > innerWidth + 1 || r.left < -1)
        out.push('out ' + e.tagName + ' ' + Math.round(r.left) + '..' + Math.round(r.right));
      const cs = getComputedStyle(e);
      if (e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 1 && e.tagName !== 'INPUT' && cs.display !== 'inline')
        out.push('wide ' + e.tagName + ' ' + e.scrollWidth + '>' + e.clientWidth);
    }
    return { sw: d.scrollWidth, cw: d.clientWidth, out: out.slice(0, 6) };
  });
async function axe(p) {
  await p.evaluate(require('fs').readFileSync(AXE, 'utf8'));
  return p.evaluate(async () => {
    const r = await axe.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    });
    return {
      v: r.violations.map((v) => v.id + ' x' + v.nodes.length + ' ' + v.nodes[0].target),
      inc: r.incomplete.map((v) => v.id + ' ' + v.nodes[0].target),
    };
  });
}
async function state(p, name, { text = false } = {}) {
  await sleep(500);
  const l = await layout(p);
  const a = await axe(p);
  const lang = await p.evaluate(() => document.documentElement.lang);
  await p.screenshot({ path: S + '/' + name + '.png', fullPage: true });
  console.log(
    'STATE', name, 'lang=' + lang, 'sw/cw=' + l.sw + '/' + l.cw,
    l.out.length ? JSON.stringify(l.out) : '',
    'axe=' + (a.v.length ? JSON.stringify(a.v) : 0),
    a.inc.length ? 'inc=' + JSON.stringify(a.inc) : '',
  );
  console.log(' focus', JSON.stringify(await info(p)));
  if (text)
    console.log(await p.evaluate(() => (document.querySelector('dialog[open]') || document.body).innerText.replace(/\n+/g, ' / ')));
}
async function record(p) {
  await p.addInitScript(() => {
    window.__said = [];
    const seen = new Map();
    new MutationObserver(() => {
      for (const e of document.querySelectorAll('[role=alert],[role=status],[aria-live]')) {
        const t = e.textContent.trim();
        if (t && seen.get(e) !== t) {
          seen.set(e, t);
          window.__said.push((e.getAttribute('role') || 'live') + ': ' + t.slice(0, 250));
        } else if (!t) seen.delete(e);
      }
    }).observe(document, { subtree: true, childList: true, characterData: true });
  });
}
const said = (p) => p.evaluate(() => window.__said.splice(0));
async function tabTo(p, re, { back = false, max = 60 } = {}) {
  for (let i = 0; i < max; i++) {
    await p.keyboard.press(back ? 'Shift+Tab' : 'Tab');
    await sleep(60);
    const f = await info(p);
    if (f.tag !== 'BODY' && re.test(f.name)) return f;
  }
  throw new Error('not reached ' + re);
}
/** A platform admin in a context of their own, signed in by keyboard. */
async function open(browser) {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'uk-UA' });
  const p = await ctx.newPage();
  await record(p);
  p.setDefaultTimeout(20000);
  await p.goto(BASE + '/');
  await p.waitForSelector('input');
  await sleep(500);
  await tabTo(p, /пошта|mail/i);
  await p.keyboard.type('root@example.test');
  await p.keyboard.press('Tab');
  await p.keyboard.type('Root-Harbor-2026');
  await p.keyboard.press('Enter');
  await p.waitForFunction(() => /код|code/i.test(document.querySelector('main')?.innerText || ''));
  await sleep(600);
  if ((await info(p)).tag !== 'INPUT') await tabTo(p, /код|code/i);
  await p.keyboard.type(await code());
  await p.keyboard.press('Enter');
  await p.waitForSelector('main a[href*="/cities/"]');
  await sleep(500);
  return p;
}
module.exports = { chromium, sleep, control, info, state, said, tabTo, open, BASE, S };
