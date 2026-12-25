import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/** Does the instance on this port have a job in hand? */
export const workOf = (port: number) =>
  readdirSync(join(tmpdir(), `msrp-media-${port}`)).length > 0;
