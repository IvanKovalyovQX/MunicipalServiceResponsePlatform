// Throwaway: keeps headless browser contexts alive between tester calls (copy z, round 3).
import http from 'node:http';
import { chromium } from '/Users/ivn/Documents/github/mspr/node_modules/.pnpm/playwright@1.66.1/node_modules/playwright/index.mjs';

const browser = await chromium.launch({ headless: true });
const pages = {};
const h = {
  async open(name, { width = 1280, height = 800 } = {}) {
    const c = await browser.newContext({ viewport: { width, height }, locale: 'uk-UA' });
    const p = await c.newPage();
    p.setDefaultTimeout(8000);
    pages[name] = p;
    return p;
  },
  async ctl(path, fields = {}) {
    const r = await fetch('http://localhost:8590/' + path, { method: 'POST', body: new URLSearchParams(fields) });
    const t = await r.text();
    const m = t.match(/<p role=status>([\s\S]*?)<\/p>/);
    return (m ? m[1] : t.slice(0, 500)).replace(/&quot;/g, '"').slice(0, 1500);
  },
  async code(who) {
    const t = await (await fetch('http://localhost:8590/')).text();
    return t.match(new RegExp('<td>' + who + '</td><td>(\\d{6})'))[1];
  },
  info(p) {
    return p.evaluate(() => {
      const e = document.activeElement;
      if (!e || e === document.body || e === document.documentElement) return 'BODY';
      const s = getComputedStyle(e);
      const ring = s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0;
      const r = e.getBoundingClientRect();
      const inView = r.bottom > 0 && r.top < innerHeight;
      const name = e.getAttribute('aria-label') || [...(e.labels || [])].map((l) => l.textContent).join(' ') || e.textContent || e.value || '';
      return `${e.tagName.toLowerCase()} "${name.trim().replace(/\s+/g, ' ').slice(0, 70)}" ${ring ? 'ring ' + s.outlineWidth + ' off ' + s.outlineOffset : 'NO-RING'}${inView ? '' : ' OFFSCREEN'}`;
    });
  },
  async key(p, k, wait = 250) {
    await p.keyboard.press(k);
    await p.waitForTimeout(wait);
    return h.info(p);
  },
  async tabTo(p, re, { max = 90, back = false } = {}) {
    const seen = [];
    for (let i = 0; i < max; i++) {
      const d = await h.key(p, back ? 'Shift+Tab' : 'Tab', 40);
      seen.push(d);
      if (re.test(d)) return d;
    }
    throw new Error('not reached ' + re + ' :: ' + seen.join(' | '));
  },
  async text(p) {
    return (await p.locator('main, dialog[open]').allInnerTexts()).join('\n').slice(0, 1500);
  },
};
const AsyncFunction = (async () => {}).constructor;
http
  .createServer((req, res) => {
    let b = '';
    req.on('data', (d) => (b += d));
    req.on('end', async () => {
      try {
        const out = await new AsyncFunction('h', 'pages', b)(h, pages);
        res.end(typeof out === 'string' ? out : (JSON.stringify(out, null, 1) ?? 'ok'));
      } catch (e) {
        res.end('ERR ' + String(e.message).slice(0, 2500));
      }
    });
  })
  .listen(47852, '127.0.0.1', () => console.log('up'));
