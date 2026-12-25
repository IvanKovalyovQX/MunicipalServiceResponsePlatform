import { decodePosition, encodePosition, type Position } from '../domain/history-cursor.ts';
import type { ListRequest } from './complaint-reads.ts';
import type { ListPage } from './complaint-store.ts';
import { badRequest } from './problems.ts';

/** One page of a list. `read` returns one more than the limit when others follow. */
export async function readPageOf<Item>(
  scope: string,
  { cursor, limit }: ListRequest,
  positionOf: (item: Item) => Position,
  read: (page: ListPage) => Promise<Item[]>,
): Promise<{ items: Item[]; nextCursor: string | null }> {
  const after = cursor === null ? null : decodePosition(scope, cursor);
  if (cursor !== null && !after) throw badRequest('cursor is not valid');
  const found = await read({ after, limit });
  const items = found.slice(0, limit);
  const last = found.length > limit ? items.at(-1) : undefined;
  return { items, nextCursor: last ? encodePosition(scope, positionOf(last)) : null };
}
