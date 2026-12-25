import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { photo } from './files.ts';
import { Harness, resident, send, type Instance } from './harness.ts';

let h: Harness;
let service: Instance;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
});
afterAll(() => h.close());

test('AC-13 CMP-09 DF-12: a repeated complete changes nothing', async () => {
  const actor = resident();
  const bytes = await photo('jpg');
  const [one, two, three] = [
    await service.ticket(actor, 'PHOTO', bytes.length),
    await service.ticket(actor, 'PHOTO', bytes.length),
    await service.ticket(actor, 'PHOTO', bytes.length),
  ];
  for (const ticket of [one, two, three]) await send(ticket, bytes);

  const answers = [
    await service.complete(actor, one.id),
    await service.complete(actor, one.id),
    ...(await Promise.all([service.complete(actor, two.id), service.complete(actor, two.id)])),
  ];
  for (const { status, body } of answers) {
    expect([status, body.status]).toEqual([200, 'PROCESSING']);
  }
  await service.work('PHOTO');
  const after = await service.complete(actor, one.id);
  expect([after.status, after.body.status]).toEqual([200, 'READY']);
  await service.attach(actor, [one.id], randomUUID());
  const attached = await service.complete(actor, one.id);
  expect([attached.status, attached.body.attached]).toEqual([200, true]);

  await service.remove(actor, three.id);
  expect((await service.complete(actor, three.id)).status).toBe(404);

  await service.work('PHOTO');
  const events = await h.events();
  expect(events.map(({ type, payload }) => ({ type, payload }))).toEqual(
    expect.arrayContaining(
      [one, two].map(({ id }) => ({
        type: 'media.ready.v1',
        payload: { mediaId: id },
      })),
    ),
  );
  expect(events).toHaveLength(2);
  for (const { id } of [one, two]) expect(await h.row(id)).toMatchObject({ attempts: 1 });
});
