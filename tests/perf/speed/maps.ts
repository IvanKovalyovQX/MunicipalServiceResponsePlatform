/* The district maps: every load over 4G and one over a weak line, always of this run's build. */
import type { Env } from 'backup/test/support/targets.ts';
import { LOADS, type MapResult } from './judge.ts';
import type { Programs } from './programs.ts';

/** The folder of this run with the resident application. */
export const BUILD = 'citizen-web';

export interface MapTarget {
  readonly gateway: string;
  readonly storage: string | undefined;
  readonly tilesPort: number;
  readonly ports: Set<number>;
  /** A file or folder of this run. */
  readonly file: (name: string) => string;
}
export async function openMaps(
  programs: Pick<Programs, 'measure'>,
  { gateway, storage, tilesPort, ports, file }: MapTarget,
  found: (part: { map?: MapResult; weak?: MapResult }) => void,
): Promise<void> {
  const open = (profile: '4g' | 'weak', loads: number) => {
    const env: Env = {
      ...{ GATEWAY_URL: gateway, STORAGE_URL: storage, TILES_PORT: String(tilesPort) },
      ...{ BUILD_DIR: file(BUILD), PROFILE: profile, LOADS: String(loads) },
    };
    return programs.measure<MapResult>('map-open.mjs', file(`map-${profile}.json`), env, ports);
  };
  found({ map: await open('4g', LOADS) });
  found({ weak: await open('weak', 1) });
}
