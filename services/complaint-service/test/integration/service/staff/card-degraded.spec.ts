import { HttpFaultProxy } from '@msrp/test-kit';
import { afterAll, beforeAll, expect, test } from 'vitest';
import { Harness, staff, UNIT, type Instance } from '../../harness.ts';

let h: Harness;
let service: Instance;
let media: HttpFaultProxy;
let identity: HttpFaultProxy;
beforeAll(async () => {
  h = await Harness.create();
  media = await new HttpFaultProxy(h.mediaService.url).up();
  identity = await new HttpFaultProxy(h.identity.url).up();
  service = await h.instance({ mediaUrl: media.url, identityUrl: identity.url });
});
afterAll(async () => {
  await h.end();
  await media.down();
  await identity.down();
});

const count = (value: unknown, text: string) => JSON.stringify(value).split(text).length - 1;

test('AC-13 NFR-06 D-08: the card and the list open without the other services', async () => {
  const ex1 = staff();
  h.identity.names.set(ex1.accountId, 'Olena First');
  const id = await h.taken(service, ex1);
  const read = async () => {
    const startedAt = performance.now();
    const [card, list] = await Promise.all([service.card(ex1, id), service.staffList(ex1)]);
    expect(performance.now() - startedAt).toBeLessThan(5_000);
    expect([card.status, list.status]).toEqual([200, 200]);
    const { filesUnavailable, namesUnavailable, unitsUnavailable, log, assignee } = card.body;
    return {
      ...{ filesUnavailable, namesUnavailable, unitsUnavailable },
      log: log.length,
      names: count({ log, assignee }, 'Olena First'),
      links: count(card.body.files, 'X-Amz-Signature'),
      unit: card.body.unit,
      list: [list.body.items.length, list.body.unitsUnavailable, list.body.items[0]?.unit],
      rest: [card.body.description, card.body.actions, assignee?.isMe],
    };
  };
  const whole = await read();
  expect(whole).toMatchObject({
    ...{ filesUnavailable: false, namesUnavailable: false, unitsUnavailable: false },
    ...{ log: 2, names: 2, links: 2, unit: { id: UNIT, active: true } },
  });

  await identity.down();
  expect(await read()).toEqual({ ...whole, namesUnavailable: true, names: 0 });
  await identity.up();
  identity.delayRequest('/internal/staff/names', 5_000);
  expect(await read()).toEqual({ ...whole, namesUnavailable: true, names: 0 });
  identity.clear();

  await media.down();
  expect(await read()).toEqual({ ...whole, filesUnavailable: true, links: 0 });
  await media.up();

  await h.catalog.stop();
  const nameless = { id: UNIT };
  const withoutUnits = { unitsUnavailable: true, unit: nameless, list: [1, true, nameless] };
  expect(await read()).toEqual({ ...whole, ...withoutUnits });
  await h.catalog.start();
  expect(await read()).toEqual(whole);
});
