// Throwaway: keeps headless browser contexts alive between tester calls.
import { createRequire } from 'node:module';
import http from 'node:http';
const require = createRequire('/Users/ivn/Documents/github/mspr/tests/e2e/package.json');
const { chromium } = require('@playwright/test');
const browser = await chromium.launch({ headless: true });
const S = {};
const AsyncFunction = (async () => {}).constructor;
S.ctl = async (action, fields = {}) => {
  const r = await fetch(`http://localhost:8390/${action}`, { method: 'POST', body: new URLSearchParams(fields) });
  const t = await r.text();
  return (t.match(/<p role=status>([\s\S]*?)<\/p>/)?.[1] ?? t.slice(0, 600)).replace(/&quot;/g, '"');
};
S.code = async (email) => {
  const t = await (await fetch('http://localhost:8390/')).text();
  return t.match(new RegExp(`<td>${email}</td><td>(\\d{6})`))[1];
};
S.page = async (key, opts = {}) => {
  if (!S[key]) {
    const ctx = await browser.newContext({ locale: 'uk-UA', viewport: { width: 1280, height: 900 }, ...opts });
    S[key] = await ctx.newPage();
    S[key].setDefaultTimeout(8000);
  }
  return S[key];
};
http.createServer((req, res) => {
  let b = '';
  req.on('data', (d) => (b += d));
  req.on('end', async () => {
    try {
      const out = await new AsyncFunction('S', 'browser', b)(S, browser);
      res.end(typeof out === 'string' ? out : JSON.stringify(out, null, 1) ?? 'ok');
    } catch (e) {
      res.end('ERR ' + String(e.message).slice(0, 1500));
    }
  });
}).listen(47817, '127.0.0.1');
