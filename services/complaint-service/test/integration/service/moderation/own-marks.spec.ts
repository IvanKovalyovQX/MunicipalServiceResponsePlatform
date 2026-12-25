import { afterAll, beforeAll, expect, test } from 'vitest';
import type { OwnComplaint } from '@msrp/contracts';
import { Harness, TEXT, type Instance } from '../../harness.ts';
import { linked, Prepared } from '../../prepared.ts';

let h: Harness;
let service: Instance;
let given: Prepared;
beforeAll(async () => {
  h = await Harness.create();
  service = await h.instance();
  given = new Prepared(h, service);
});
afterAll(() => h.end());

/** The text and the files that the author finds marked. */
function marked(own: OwnComplaint): string[] {
  const files = [own.files, own.evidence, ...own.earlierEvidence.map((it) => it.files)].flat();
  return [
    ...(own.descriptionHidden ? ['text'] : []),
    ...linked(files.filter(({ isHidden }) => isHidden)),
  ];
}

test('AC-34 D-12 R-3: the author sees everything, and what a decision keeps from others', async () => {
  const { pa, ex1 } = given;
  const { id, author, f1, f2 } = await given.w();
  const read = async (evidence: string[] = []) => {
    const { body } = await service.ownPage(author, id);
    expect([body.description, linked(body.files)]).toEqual([TEXT, [f1, f2]]);
    const rounds = [body.evidence, ...body.earlierEvidence.map((it) => it.files)].flat();
    expect(linked(rounds)).toEqual(evidence);
    return body;
  };
  const waiting = await read();
  expect(marked(waiting)).toEqual([]);
  expect(JSON.stringify(waiting)).not.toMatch(/hidden/i);

  const files = [
    { id: f1, hidden: true },
    { id: f2, hidden: false },
  ];
  await h.decided(service, pa, id, { text: 'HIDE', files });
  expect(marked(await read())).toEqual(['text', f1]);
  const e1 = await h.closed(service, ex1, id);
  expect(marked(await read([e1]))).toEqual(['text', f1]);
  await h.decided(service, pa, id, { files: [{ id: e1, hidden: true }], comment: 'x' });
  expect(marked(await read([e1]))).toEqual(['text', f1, e1]);
  await h.reopened(service, author, id);
  expect(marked(await read([e1]))).toEqual(['text', f1, e1]);
  await h.done(service, ex1, id, 'reject', { reason: 'SPAM', comment: 'x' });
  const rejected = await read([e1]);
  expect(marked(rejected)).toEqual([]);
  expect(JSON.stringify(rejected)).not.toMatch(/hidden/i);
});
