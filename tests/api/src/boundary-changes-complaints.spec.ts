import { spawn, type ChildProcess } from 'node:child_process';
import { once } from 'node:events';
import { openSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { BoundaryChanges } from '@msrp/contracts';
import { HttpFaultProxy } from '@msrp/test-kit';
import { photo } from 'media-service/test-files';
import { LOGS, stackEnv, url } from '../stack/env.ts';
import { addObject, area, changesPath } from './fixtures/boundary-changes.ts';
import {
  boundaryCity,
  closeBoundaryCities,
  EAST,
  saveDraft,
  WEST,
} from './fixtures/boundary-city.ts';
import { categoryIn, photoInCity, submitted } from './fixtures/complaints.ts';
import { unitCount } from './fixtures/own-city.ts';
import { rootVisitor, signedInResident } from './fixtures/people.ts';
import { member } from './fixtures/staff-work.ts';
import { expect, test } from './fixtures/test.ts';
import { expectSchema } from './openapi.ts';

/**
 * stage3-boundary-preview: a complaint-service without a clear answer. A geo-service and a gateway
 * of their own ask it through a proxy, so nobody else notices.
 */
const PORTS = { geo: 4021, gateway: 4022 };
const started: ChildProcess[] = [];
const proxy = new HttpFaultProxy(url('complaint'));
function startService(name: 'geo-service' | 'api-gateway', env: Record<string, string>) {
  const log = openSync(new URL(`${name}-complaints.log`, LOGS), 'a');
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/main.ts'], {
    cwd: fileURLToPath(new URL(`../../../services/${name}`, import.meta.url)),
    env: { ...process.env, ...stackEnv(), ...env },
    stdio: ['ignore', log, log],
  });
  started.push(child);
}
test.beforeAll(async () => {
  await proxy.up();
  const geo = `http://localhost:${PORTS.geo}`;
  startService('geo-service', {
    ...{ GEO_SERVICE_PORT: String(PORTS.geo), COMPLAINT_SERVICE_URL: proxy.url },
  });
  startService('api-gateway', {
    ...{ API_GATEWAY_PORT: String(PORTS.gateway), GEO_SERVICE_URL: geo },
  });
});
test.afterAll(async () => {
  for (const child of started) {
    if (child.exitCode !== null) continue;
    const ended = once(child, 'exit');
    child.kill();
    await ended;
  }
  await proxy.down();
  await closeBoundaryCities();
});

test('stage3-boundary-preview AC-05 AC-NFR-02 (complaints only) ADM-04 NFR-07 D-06 G-3 G-6: without an answer about complaints the objects are shown, and no number', async () => {
  test.setTimeout(120_000);
  for (const port of Object.values(PORTS)) {
    const isReady = () =>
      fetch(`http://localhost:${port}/health/ready`).then(
        ({ ok }) => ok,
        () => false,
      );
    await expect.poll(isReady, { timeout: 30_000 }).toBe(true);
  }
  // With cookies of its own: that of the first admin goes only to the usual gateway.
  const { visitor: admin } = await member(await rootVisitor(), 'PLATFORM_ADMIN');
  const city = await boundaryCity(WEST, EAST);
  const [west, east] = city.districts as [string, string];
  const house = await addObject(city.id, east, { box: [420, 100, 20, 20] });
  const draft = await saveDraft(admin, city, {
    [west]: area(0, 0, 500, 400),
    [east]: area(500, 0, 300, 400),
  });
  await expect.poll(() => unitCount(city.id), { timeout: 30_000 }).toBe(10);
  const { visitor: author } = await signedInResident();
  await submitted(author, {
    ...{ objectId: house.id, categoryId: await categoryIn(author, city.id) },
    mediaIds: [await photoInCity(author, city.id, await photo('png', 80, 60))],
  });

  const PATH = `/internal/cities/${city.id}/open-complaints`;
  const read = async (): Promise<BoundaryChanges> => {
    const address = `http://localhost:${PORTS.gateway}/api/v1${changesPath(city, draft)}`;
    const answer = await admin.api.fetch(address);
    expect(answer.status()).toBe(200);
    return expectSchema('BoundaryChanges', await answer.json());
  };
  const withNumber = await read();
  expect(withNumber).toMatchObject({ openComplaints: 1, moved: { total: 1 } });
  expect(withNumber.moved.items[0]).toMatchObject({ objectId: house.id, openComplaints: 1 });
  expect(proxy.callsTo(PATH)).toHaveLength(1);
  const { openComplaints: _sum, moved, ...others } = withNumber;
  const { openComplaints: _own, ...item } = moved.items[0]!;
  const uncounted = { ...others, moved: { ...moved, items: [item] } };
  expect([_sum, _own]).toEqual([1, 1]);

  proxy.answer(PATH, 503);
  expect(await read()).toEqual(uncounted);
  proxy.clear();
  const gate = proxy.holdRequest(PATH);
  const begun = Date.now();
  const answer = read();
  await gate.arrived();
  expect(await answer).toEqual(uncounted);
  expect(Date.now() - begun).toBeLessThan(5_000);
  gate.discard();
  proxy.clear();
  expect(await read()).toEqual(withNumber);
});
