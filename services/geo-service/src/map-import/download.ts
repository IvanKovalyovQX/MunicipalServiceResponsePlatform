import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import type { LocalizedText } from '../domain/map.ts';
import { boundaryName } from '../domain/map-source.ts';
import type { CityConfig } from './domain/city.ts';
import {
  parseOverpassAnswer,
  parseRelationTags,
  type OsmElement,
  type OverpassAnswer,
} from './domain/osm.ts';
import {
  ATTEMPT_MS,
  ATTEMPTS,
  boundaryQuery,
  cityLayers,
  pauseMs,
  queryBody,
  RETRY_STATUS,
  USER_AGENT,
} from './overpass.ts';
import { checkSource, checkTags, MAX_DISTRICTS, UpdateFailure } from './source-check.ts';

const MIB = 1024 * 1024;
/** Kyiv needs 17 and 102. */
export const DOWNLOAD_LIMITS = { layerBytes: 64 * MIB, totalBytes: 256 * MIB } as const;

export interface UpdateDownloadOptions {
  readonly url: string;
  /** The folder of this update only. */
  readonly folder: string;
  readonly limits?: { readonly layerBytes: number; readonly totalBytes: number };
  readonly fetch?: typeof fetch;
  readonly wait?: (ms: number) => Promise<unknown>;
}

export interface UpdateData extends OverpassAnswer {
  /** Of the boundary, for the admin to see whether it is the right city. Null without one. */
  readonly sourceName: LocalizedText | null;
}

/** Counted as it arrives and after decompression, so a small answer cannot grow without limit. */
async function readBody(response: Response, limit: number): Promise<Buffer> {
  const parts: Uint8Array[] = [];
  let size = 0;
  for await (const part of (response.body ?? []) as AsyncIterable<Uint8Array>) {
    size += part.byteLength;
    // Leaving the loop also ends the connection.
    if (size > limit) throw new UpdateFailure('SOURCE_TOO_LARGE');
    parts.push(part);
  }
  return Buffer.concat(parts);
}

/**
 * Downloads a city for an update from the panel. Unlike the command it follows no redirect, has
 * limits, checks every value and uses nothing that was downloaded before.
 */
export async function downloadForUpdate(
  city: Pick<CityConfig, 'osmRelationId' | 'districtAdminLevel'>,
  options: UpdateDownloadOptions,
): Promise<UpdateData> {
  const { url, folder, limits = DOWNLOAD_LIMITS, wait = delay } = options;
  const ask = options.fetch ?? fetch;
  let bytesLeft = limits.totalBytes;
  let oldest: Date | null = null;
  let isDateKnown = true;
  await mkdir(folder, { recursive: true });

  const attemptOnce = async <T>(
    query: string,
    parse: (text: string) => T,
  ): Promise<[Buffer, T] | 'again'> => {
    const response = await ask(url, {
      method: 'POST',
      headers: USER_AGENT,
      body: queryBody(query),
      redirect: 'manual',
      signal: AbortSignal.timeout(ATTEMPT_MS),
    });
    if (!response.ok) {
      await response.body?.cancel();
      if (RETRY_STATUS.has(response.status)) return 'again';
      throw new UpdateFailure('SOURCE_UNAVAILABLE');
    }
    const body = await readBody(response, Math.min(limits.layerBytes, bytesLeft));
    return [body, parse(body.toString('utf8'))];
  };

  const request = async <T>(query: string, parse: (text: string) => T): Promise<[Buffer, T]> => {
    for (let attempt = 1; ; attempt++) {
      try {
        const answer = await attemptOnce(query, parse);
        if (answer !== 'again') {
          bytesLeft -= answer[0].byteLength;
          return answer;
        }
      } catch (error) {
        if (error instanceof UpdateFailure) throw error;
        // Not reached, cut off, or not readable. It may be better the next time.
      }
      if (attempt >= ATTEMPTS) throw new UpdateFailure('SOURCE_UNAVAILABLE');
      await wait(pauseMs(attempt));
    }
  };

  const [, found] = await request(boundaryQuery(city.osmRelationId), (text) =>
    parseRelationTags(text, city.osmRelationId),
  );
  const sourceName = boundaryName(checkTags(found?.tags));

  const elements = await cityLayers(city, async (name, query): Promise<OsmElement[]> => {
    const [body, answer] = await request(query, parseOverpassAnswer);
    checkSource(answer.elements);
    if (name === 'districts' && answer.elements.length > MAX_DISTRICTS) {
      throw new UpdateFailure('SOURCE_INVALID');
    }
    isDateKnown &&= answer.dataDate !== null;
    if (answer.dataDate && (!oldest || answer.dataDate < oldest)) oldest = answer.dataDate;
    await writeFile(`${folder}/${name}.json`, body);
    return answer.elements;
  });
  return { elements, dataDate: isDateKnown ? oldest : null, sourceName };
}
