// AC-NFR-02, NFR-05: time until a Kyiv district is drawn and a click on it is acted on, on a phone
// with 4G and an empty cache. Needs a running gateway with the Kyiv map and
// `pnpm --filter citizen-web build`: node tests/perf/map-open.mjs [gateway address] [loads]
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createGzip } from 'node:zlib';

const { chromium } = createRequire(new URL('../e2e/package.json', import.meta.url))(
  '@playwright/test',
);
const gateway = new URL(process.argv[2] ?? 'http://localhost:3000');
const LOADS = Number(process.argv[3] ?? 3);
const LIMIT_MS = 3000;
const NETWORK = { offline: false, latency: 170 };
const SPEED = { downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 };

const root = fileURLToPath(new URL('../../apps/citizen-web/dist', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
/** The built application, compressed like on a real server. */
const server = createServer((req, res) => {
  if (req.url.startsWith('/api/')) {
    const { hostname, port } = gateway;
    const options = { hostname, port, path: req.url, method: req.method, headers: req.headers };
    req.pipe(
      request(options, (answer) => {
        res.writeHead(answer.statusCode, answer.headers);
        answer.pipe(res);
      }),
    );
    return;
  }
  let file = join(root, normalize(new URL(req.url, 'http://localhost').pathname));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html');
  res.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'content-encoding': 'gzip',
  });
  createReadStream(file).pipe(createGzip()).pipe(res);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${server.address().port}`;

/* global HTMLCanvasElement, WebGL2RenderingContext, window, addEventListener, requestAnimationFrame */
/** Runs in the page: watches the pixels of the map, because the page has no test hooks. */
function watchMap() {
  const original = HTMLCanvasElement.prototype.getContext;
  let gl;
  HTMLCanvasElement.prototype.getContext = function (type, options) {
    const context = original.call(this, type, { ...options, preserveDrawingBuffer: true });
    if (type.startsWith('webgl') && this.isConnected) gl = context;
    return context;
  };
  const BACKGROUND = [0xed, 0xf0, 0xea];
  const read = () => {
    const { drawingBufferWidth: width, drawingBufferHeight: height } = gl;
    const pixels = new Uint8Array(4 * width);
    const rows = [];
    for (const part of [0.3, 0.4, 0.5, 0.6, 0.7]) {
      gl.readPixels(0, Math.floor(height * part), width, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      rows.push(...pixels);
    }
    return rows;
  };
  // Zooming changes the scale of the camera in every frame. New tiles alone never do that.
  const scales = new Set();
  const moved = [];
  for (const name of ['bufferData', 'bufferSubData']) {
    const write = WebGL2RenderingContext.prototype[name];
    WebGL2RenderingContext.prototype[name] = function (...args) {
      const data = args.find((arg) => typeof arg === 'object');
      if (args[0] === this.UNIFORM_BUFFER && data) {
        const scale = new Float32Array(data.buffer ?? data, 0, 1)[0].toPrecision(5);
        if (!scales.has(scale)) {
          scales.add(scale);
          if (window.clickedAt) moved.push(performance.now());
          if (moved.length === 8) window.actedAt = moved[0];
        }
      }
      return write.apply(this, args);
    };
  }
  const look = () => {
    if (gl) {
      const pixels = read();
      const total = pixels.length / 4;
      let drawn = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3] > 0 && BACKGROUND.some((c, j) => Math.abs(pixels[i + j] - c) > 6))
          drawn++;
      }
      if (!window.drawnAt && drawn / total > 0.02) window.drawnAt = performance.now();
    }
    requestAnimationFrame(look);
  };
  addEventListener('pointerdown', () => (window.clickedAt = performance.now()), true);
  addEventListener('mousedown', () => (window.clickedAt ??= performance.now()), true);
  requestAnimationFrame(look);
}

const read = async (path) => (await fetch(new URL(`/api/v1${path}`, gateway))).json();
const city = (await read('/cities')).items.find(({ name }) => name.en === 'Kyiv');
const { items: districts } = await read(`/cities/${city.id}/districts`);
const browser = await chromium.launch();
const report = {};
let failed = false;
for (const { id, name } of districts) {
  const times = [];
  let kilobytes = 0;
  for (let load = 0; load < LOADS; load++) {
    const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
    const page = await context.newPage();
    await page.addInitScript(watchMap);
    const devtools = await context.newCDPSession(page);
    await devtools.send('Network.enable');
    await devtools.send('Network.emulateNetworkConditions', { ...NETWORK, ...SPEED });
    let bytes = 0;
    devtools.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
    await page.goto(`${origin}/cities/${city.id}/districts/${id}`, { waitUntil: 'commit' });
    await page.waitForFunction(() => window.drawnAt, null, { timeout: 30_000 });
    kilobytes = Math.round(bytes / 1024);
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForFunction(() => window.actedAt, null, { timeout: 10_000 });
    times.push(await page.evaluate(() => [window.drawnAt, window.actedAt]));
    await context.close();
  }
  const median = (part) =>
    Math.round(times.map((t) => t[part]).sort((a, b) => a - b)[times.length >> 1]);
  report[name.en] = { 'drawn ms': median(0), 'click acted on ms': median(1), kB: kilobytes };
  failed ||= median(1) > LIMIT_MS;
}
await browser.close();
server.close();
console.table(report);
process.exitCode = failed ? 1 : 0;
