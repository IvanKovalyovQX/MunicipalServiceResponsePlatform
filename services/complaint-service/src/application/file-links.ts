import type { ComplaintFile } from '../domain/visibility.ts';
import type { LinksById } from './complaint-view.ts';
import { logError } from './log.ts';
import { CALL_MS, type Media } from './ports.ts';

/** The most that media-service answers for in one call. */
const BATCH = 100;

/** Only for files that the caller has found to be visible. Without media-service there are none. */
export async function readLinks(
  media: Pick<Media, 'links'>,
  complaintId: string,
  files: readonly ComplaintFile[],
): Promise<{ links: LinksById; filesUnavailable: boolean }> {
  const ids = files.filter(({ status }) => status === 'READY').map(({ id }) => id);
  if (ids.length === 0) return { links: new Map(), filesUnavailable: false };
  try {
    // At the same time, so that many files take no longer than one call may (R-1). When one
    // fails there are no links at all: a page with some of them would look complete (W-04).
    const batches = Array.from({ length: Math.ceil(ids.length / BATCH) }, (_, index) =>
      media.links(complaintId, ids.slice(index * BATCH, (index + 1) * BATCH), CALL_MS),
    );
    const links = (await Promise.all(batches)).flat();
    return { links: new Map(links.map((it) => [it.id, it])), filesUnavailable: false };
  } catch (error) {
    logError('no links', error, { complaintId });
    return { links: new Map(), filesUnavailable: true };
  }
}
