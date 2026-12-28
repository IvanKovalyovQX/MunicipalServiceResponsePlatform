// AC-NFR-02 of stage1-map-objects, AC-NFR-03 of stage1-speed, NFR-05: time until each Kyiv district
// is drawn and a click on it is acted on, on a phone with 4G and an empty cache. `pnpm test:speed`
// starts it. By hand it needs a disposable system whose TILES_PUBLIC_URL names TILES_PORT, and a
// build of citizen-web:
// GATEWAY_URL=… STORAGE_URL=… TILES_PORT=… BUILD_DIR=… [PROFILE=4g|weak] [LOADS=5] [RESULT_FILE=…] \
//   pnpm --filter perf-tests exec tsx map-open.mjs
import { writeFile } from 'node:fs/promises';
import { env } from './complaint-data.mjs';
import { measureMap } from './map-measure.mjs';
import { ownAddresses } from './own-address.mjs';
import { judgeMap } from './speed/judge.ts';

const { GATEWAY_URL: gateway, STORAGE_URL: storage } = ownAddresses('GATEWAY_URL', 'STORAGE_URL');
const { TILES_PORT } = ownAddresses('TILES_PORT');
const { PROFILE: profile = '4g', LOADS = '5', RESULT_FILE } = process.env;
const [tilesPort, loads, folder] = [Number(TILES_PORT), Number(LOADS), env('BUILD_DIR')];
const result = await measureMap({ gateway, storage, tilesPort, folder, profile, loads });
if (RESULT_FILE) await writeFile(RESULT_FILE, JSON.stringify(result));
for (const { name, loads: made } of result.districts) {
  const text = made.map((it) => it.error ?? `${Math.round(it.moved)} ms`);
  console.log(`${name}: ${text.join(', ')}`);
}
const reasons = judgeMap(result, { loads });
for (const reason of reasons) console.error(reason);
process.exit(reasons.length > 0 ? 1 : 0);
