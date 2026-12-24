// AC-NFR-01, NFR-04: 95th percentile of the public map operations, 100 requests, 10 at a time.
// Needs a running gateway with the Kyiv map: node tests/perf/map-reads.mjs [gateway address]
const base = `${process.argv[2] ?? 'http://localhost:3000'}/api/v1`;
const LIMIT_MS = 500;
const REQUESTS = 100;
const PARALLEL = 10;

async function get(path) {
  const started = performance.now();
  const response = await fetch(base + path);
  const text = await response.text();
  return { ms: performance.now() - started, status: response.status, text };
}
async function read(path) {
  const { status, text } = await get(path);
  if (status !== 200) throw new Error(`${status} for ${path}`);
  return JSON.parse(text);
}

const { items: cities } = await read('/cities');
const city = cities.find(({ name }) => name.en === 'Kyiv');
if (!city) throw new Error('Kyiv is not published');
const search = (q, cursor) =>
  `/objects/search?${new URLSearchParams({ cityId: city.id, q, ...(cursor ? { cursor } : {}) })}`;

let fifthPage = search('садова');
for (let page = 1; page < 5; page++) {
  const { nextCursor } = await read(fifthPage);
  if (!nextCursor) throw new Error('"садова" has fewer than 5 pages');
  fifthPage = search('садова', nextCursor);
}
/** The street with most sections in a district, given by any of its sections. */
const busiest = process.env.STREET_ID;
const { items } = await read(search('садова 4'));
const house = items.find(({ kind }) => kind === 'OBJECT').id;
const street = busiest ?? (await read(search('вулиця Хрещатик'))).items[0].id;

const groups = {
  'search "вулиця Хрещатик"': search('вулиця Хрещатик'),
  'search "про"': search('про'),
  'search "садова 4"': search('садова 4'),
  'search without a match': search('якийсьнезнайденийпровулок'),
  'search "садова", page 5': fifthPage,
  object: `/objects/${house}`,
  nearby: `/objects/${house}/nearby`,
  segments: `/objects/${street}/segments?limit=200`,
};
let failed = false;
const report = {};
for (const [name, path] of Object.entries(groups)) {
  const results = [];
  let left = REQUESTS;
  const worker = async () => {
    while (left-- > 0) results.push(await get(path));
  };
  await Promise.all(Array.from({ length: PARALLEL }, worker));
  const times = results.map(({ ms }) => ms).sort((a, b) => a - b);
  const p95 = Math.round(times[Math.ceil(times.length * 0.95) - 1]);
  const errors = results.filter(({ status }) => status !== 200).length;
  report[name] = { 'p50 ms': Math.round(times[times.length >> 1]), 'p95 ms': p95, errors };
  failed ||= p95 >= LIMIT_MS || errors > 0;
}
console.table(report);
process.exitCode = failed ? 1 : 0;
