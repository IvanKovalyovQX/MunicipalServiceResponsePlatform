import { appendFileSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { LOGS } from '../../stack/env.ts';

const file = fileURLToPath(new URL('../known-values.log', LOGS));

/** Remembers a value that no service may ever print. Checked by `log-scan.spec.ts`. */
export function remember(kind: string, ...values: string[]): void {
  for (const value of values) appendFileSync(file, `${kind}\t${value}\n`);
}

export const remembered = () =>
  readFileSync(file, 'utf8')
    .trim()
    .split('\n')
    .map((line) => {
      const [kind = '', value = ''] = line.split('\t');
      return { kind, value };
    });
