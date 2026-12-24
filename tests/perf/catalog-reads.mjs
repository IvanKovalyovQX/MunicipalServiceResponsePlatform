// stage1-catalog AC-NFR-01, NFR-04: 95th percentile of the catalog reads and the staff list,
// 100 requests, 10 at a time. Needs a running gateway with Kyiv and 100 staff accounts:
// STAFF_COOKIE='<cookie header of a platform admin>' node tests/perf/catalog-reads.mjs [gateway]
const base = `${process.argv[2] ?? 'http://localhost:3000'}/api/v1`;
const LIMIT_MS = 500;
const REQUESTS = 100;
const PARALLEL = 10;
const cookie = process.env.STAFF_COOKIE;
if (!cookie) throw new Error('STAFF_COOKIE is not set');

async function get(path) {
  const started = performance.now();
  const response = await fetch(base + path, { headers: { cookie } });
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
const accounts = await read('/staff/accounts?limit=100');
if (accounts.items.length < 100) throw new Error('fewer than 100 staff accounts');
const executors = accounts.items.filter(({ units }) => units.length > 0);
if (executors.length < 50) throw new Error('fewer than 50 executors');

const groups = {
  categories: `/cities/${city.id}/categories?limit=100`,
  units: `/cities/${city.id}/units?limit=100`,
  'staff list': '/staff/accounts?limit=100',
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
