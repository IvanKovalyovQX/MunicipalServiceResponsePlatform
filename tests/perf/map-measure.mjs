// The time until a district is drawn and a click on it is acted on. Page, API and map tiles go
// through two servers of this file, which slow all of them together: the browser itself slows only
// the page and not the workers of the map.
import { once } from 'node:events';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer, request } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
import { setTimeout as pause } from 'node:timers/promises';
import { createGzip } from 'node:zlib';

const { chromium } = createRequire(import.meta.url)('@playwright/test');
const megabits = (count) => (count * 1e6) / 8 / 1000;
/** Bytes in a millisecond, and milliseconds until an answer starts. */
export const PROFILES = {
  '4g': { down: megabits(9), up: megabits(1.5), latency: 170 },
  weak: { down: megabits(1.6), up: megabits(1.5), latency: 170 },
};
export const PROBE_BYTES = 1_000_000;
const CHUNK = 16_384;
/** Timers wake late. What is lost by that may be caught up, but no more. */
const SLACK_MS = 5;
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
TYPES['.mjs'] = TYPES['.js'];

/** One line for every connection of the browser: they share its width. */
export function shaperOf({ down, up, latency }) {
  let free = 0;
  return {
    begin: (incoming) =>
      pause(latency + (incoming.rawHeaders.join('').length + (incoming.url?.length ?? 0)) / up),
    async send(response, source) {
      for await (const part of source) {
        for (let from = 0; from < part.length; from += CHUNK) {
          const chunk = part.subarray(from, from + CHUNK);
          const now = performance.now();
          free = Math.max(free, now - SLACK_MS) + chunk.length / down;
          if (free > now) await pause(free - now);
          if (response.destroyed) return;
          response.write(chunk);
        }
      }
      response.end();
    },
  };
}
/** For tests: nothing is slowed. */
export const OPEN_LINE = {
  begin: () => Promise.resolve(),
  async send(response, source) {
    for await (const part of source) response.write(part);
    response.end();
  },
};

/** Passes a request on to `target`, and its answer back through the line. */
async function pass(line, target, incoming, response) {
  await line.begin(incoming);
  const { hostname, port, pathname } = new URL(target);
  const path = `${pathname.replace(/\/$/, '')}${incoming.url}`;
  const { method, headers } = incoming;
  const outgoing = request({ hostname, port, path, method, headers });
  incoming.pipe(outgoing);
  const [answer] = await once(outgoing, 'response');
  response.writeHead(answer.statusCode, answer.headers);
  await line.send(response, answer);
}

async function listen(port, line, answer) {
  const server = createServer((incoming, response) => {
    const isProbe = incoming.url === '/speed-probe';
    const work = isProbe ? probe(line, incoming, response) : answer(incoming, response);
    work.catch(() => response.destroy());
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject).listen(port, '127.0.0.1', resolve);
  });
  return server;
}
async function probe(line, incoming, response) {
  await line.begin(incoming);
  response.writeHead(200, { 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  await line.send(response, [Buffer.alloc(PROBE_BYTES, 7)]);
}

/** The built application, compressed like on a real server. */
const siteOf = (folder, gateway, line) => async (incoming, response) => {
  if (incoming.url.startsWith('/api/')) return pass(line, gateway, incoming, response);
  await line.begin(incoming);
  if (incoming.url === '/speed-blank') {
    response.writeHead(200, { 'content-type': 'text/html' });
    return void response.end('<!doctype html><title>.</title>');
  }
  let file = join(folder, normalize(new URL(incoming.url, 'http://localhost').pathname));
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(folder, 'index.html');
  response.writeHead(200, {
    'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
    'content-encoding': 'gzip',
  });
  await line.send(response, createReadStream(file).pipe(createGzip()));
};

/* global HTMLCanvasElement, WebGL2RenderingContext, window, addEventListener, requestAnimationFrame, Worker */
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

/** Runs in the page: a file of known size, asked by the page and by a worker from the tiles. */
async function askProbes(tiles) {
  const ask = async (url) => {
    const started = performance.now();
    await (await fetch(url, { cache: 'no-store' })).arrayBuffer();
    return performance.now() - started;
  };
  const page = await ask('/speed-probe');
  const code = `const ask = ${ask}; onmessage = async ({ data }) => postMessage(await ask(data));`;
  const worker = new Worker(URL.createObjectURL(new Blob([code])));
  const answer = new Promise((resolve) => {
    worker.onmessage = ({ data }) => resolve(data);
  });
  worker.postMessage(`${tiles}/speed-probe`);
  return { page, worker: await answer };
}

async function load(browser, address, timeout) {
  const context = await browser.newContext({ viewport: { width: 360, height: 740 } });
  try {
    const page = await context.newPage();
    await page.addInitScript(watchMap);
    const devtools = await context.newCDPSession(page);
    await devtools.send('Network.enable');
    let bytes = 0;
    devtools.on('Network.loadingFinished', ({ encodedDataLength }) => (bytes += encodedDataLength));
    const until = Date.now() + timeout;
    await page.goto(address, { waitUntil: 'commit', timeout });
    const rest = () => ({ timeout: Math.max(1, until - Date.now()) });
    const isDrawn = await page
      .waitForFunction(() => window.drawnAt, null, rest())
      .then(() => true)
      .catch(() => false);
    if (!isDrawn) return { error: 'was never drawn' };
    const kB = Math.round(bytes / 1024);
    const box = await page.locator('canvas').boundingBox();
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
    const isMoved = await page
      .waitForFunction(() => window.actedAt, null, rest())
      .then(() => true)
      .catch(() => false);
    if (!isMoved) return { error: 'did not move on the tap' };
    const [drawn, moved] = await page.evaluate(() => [window.drawnAt, window.actedAt]);
    return { drawn, moved, kB };
  } catch (error) {
    return { error: `could not be opened (${error.name})` };
  } finally {
    await context.close();
  }
}

/**
 * @param {{ gateway: string, storage: string, tilesPort: number, folder: string, profile: string,
 *   loads: number, timeout?: number, pageLine?: object, tilesLine?: object }} wish
 */
export async function measureMap(wish) {
  const { gateway, storage, tilesPort, folder, profile, loads, timeout = 30_000 } = wish;
  if (!existsSync(join(folder, 'index.html'))) throw new Error('BUILD_DIR holds no build');
  if (!PROFILES[profile]) throw new Error('PROFILE has to be 4g or weak');
  if (!(loads >= 1)) throw new Error('LOADS has to be at least 1');
  const read = async (path) => {
    const answer = await fetch(new URL(`/api/v1${path}`, gateway));
    if (answer.status !== 200) throw new Error(`${path} answered ${answer.status}`);
    return answer.json();
  };
  const city = (await read('/cities')).items.find(({ name }) => name.en === 'Kyiv');
  if (!city) throw new Error('Kyiv is not published');
  const { items: districts } = await read(`/cities/${city.id}/districts`);
  const line = shaperOf(PROFILES[profile]);
  const { pageLine = line, tilesLine = line } = wish;
  const site = await listen(0, pageLine, siteOf(folder, gateway, pageLine));
  const tiles = await listen(tilesPort, tilesLine, (incoming, response) =>
    pass(tilesLine, storage, incoming, response),
  );
  const origin = `http://127.0.0.1:${site.address().port}`;
  const tilesOrigin = `http://127.0.0.1:${tiles.address().port}`;
  let browser;
  try {
    // Otherwise the map would load its tiles past the slowed line, and the probes would not show it.
    const past = districts.find(({ tilesUrl }) => !tilesUrl?.startsWith(`${tilesOrigin}/`));
    if (past) throw new Error(`the map tiles of ${past.name.en} do not come over the slowed line`);
    browser = await chromium.launch();
    const page = await browser.newPage();
    await page.goto(`${origin}/speed-blank`);
    const probes = await page.evaluate(askProbes, tilesOrigin);
    await page.close();
    const result = [];
    for (const { id, name } of districts) {
      const made = [];
      for (let count = 0; count < loads; count++) {
        made.push(await load(browser, `${origin}/cities/${city.id}/districts/${id}`, timeout));
      }
      result.push({ name: name.en, loads: made });
    }
    const fastest = PROBE_BYTES / PROFILES[profile].down;
    return { profile, probes: { ...probes, fastest }, districts: result };
  } finally {
    await browser?.close();
    for (const server of [site, tiles]) {
      server.closeAllConnections();
      server.close();
    }
  }
}
