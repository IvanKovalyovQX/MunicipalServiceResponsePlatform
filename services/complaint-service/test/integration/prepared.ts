import type { ComplaintFile, StaffComplaint } from '@msrp/contracts';
import { expect } from 'vitest';
import { content, Harness, portalAdmin, resident, staff, TEXT, type Client } from './harness.ts';
import type { Actor } from '@msrp/service-kit';

/** What the author and staff read about a closing. */
export const CLOSED_WITH = 'Полагоджено';

/** The complaints W and C of the acceptance criteria, each of an author of its own. */
export class Prepared {
  readonly ex1 = staff();
  readonly pa = portalAdmin();
  constructor(
    private readonly h: Harness,
    private readonly client: Client,
  ) {}

  /** Waits for a unit and for moderation, with two ready photos. */
  async w(author: Actor = resident(), over: Parameters<typeof content>[1] = {}) {
    const { h, client } = this;
    const [f1, f2] = [await h.photo(author), await h.photo(author)];
    const id = await client.submitted(author, content([f1, f2], over));
    return { id, author, f1, f2 };
  }
  /** Resolved with one photo as evidence. */
  async c(author?: Actor) {
    const waiting = await this.w(author);
    const body = { comment: CLOSED_WITH };
    return { ...waiting, e1: await this.h.closed(this.client, this.ex1, waiting.id, body) };
  }
  async shown<T extends { readonly id: string }>(made: Promise<T>): Promise<T> {
    const complaint = await made;
    const { h, client, pa } = this;
    await h.decided(client, pa, complaint.id, await h.showAll(complaint.id));
    return complaint;
  }
}

/** The IDs of the files behind the links. Fails for a file without one. */
export const linked = (files: readonly Pick<ComplaintFile, 'file'>[]): string[] =>
  files.map(({ file }) => new URL(file?.url ?? '').pathname.split('/')[2] ?? '');

/** Everything that a guest and another resident can read about a complaint that is public. */
export async function publicView(client: Client, id: string) {
  const { status, body: page } = await client.page(id);
  expect(status).toBe(200);
  const { objectId, category } = page;
  const { items } = (await client.history(objectId)).body;
  const query = `?objectId=${objectId}&categoryId=${category.id}`;
  const similar = (await client.similar(resident(), query)).body.items;
  const item = items.find((it) => it.id === id);
  const other = similar.find((it) => it.id === id);
  // Resolved complaints are not offered as similar ones.
  expect(other !== undefined).toBe(page.status !== 'CLOSED');
  const all = JSON.stringify([page, item, other]);
  return {
    ...{ page, item, similar: other, all },
    ...{ files: linked(page.files), evidence: linked(page.evidence) },
    earlier: (page.earlierEvidence ?? []).map(({ files }) => linked(files)),
  };
}

/** PRV-02: before a decision nobody learns more than category, status and dates. */
export async function expectUndecided(client: Client, id: string, ...files: string[]) {
  const { page, item, similar, all } = await publicView(client, id);
  for (const answer of [page, item, similar]) {
    expect(answer?.description).toBeUndefined();
    expect(answer?.notShown?.content).toBeUndefined();
  }
  expect(page.files).toEqual([]);
  for (const hidden of [TEXT, ...files]) expect(all).not.toContain(hidden);
}

export const entries = (card: StaffComplaint, action: string) =>
  card.log.filter((entry) => entry.action === action);
