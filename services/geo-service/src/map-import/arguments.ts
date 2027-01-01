import { parseArgs } from 'node:util';

export const USAGE =
  'Usage: pnpm map:import <city> [--publish] [--refresh] [--if-missing]\n' +
  '       pnpm map:import --panel-cities';

export type Wanted =
  | { readonly kind: 'panel-cities' }
  | {
      readonly kind: 'city';
      readonly name: string;
      readonly flags: {
        readonly publish: boolean;
        readonly refresh: boolean;
        readonly ifMissing: boolean;
      };
    };

/** Null for anything that the usage does not name. */
export function readArguments(args: readonly string[]): Wanted | null {
  // Nothing else goes with it: it never downloads, so there is nothing to choose.
  if (args.includes('--panel-cities')) return args.length === 1 ? { kind: 'panel-cities' } : null;
  try {
    const { positionals, values } = parseArgs({
      args: [...args],
      allowPositionals: true,
      options: {
        publish: { type: 'boolean', default: false },
        refresh: { type: 'boolean', default: false },
        'if-missing': { type: 'boolean', default: false },
      },
    });
    const name = positionals[0] ?? '';
    if (!/^[a-z-]+$/.test(name)) return null;
    const { publish, refresh } = values;
    return { kind: 'city', name, flags: { publish, refresh, ifMissing: values['if-missing'] } };
  } catch {
    return null;
  }
}
