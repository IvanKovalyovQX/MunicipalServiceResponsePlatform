import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { completeEnv } from './env-file.mjs';

const root = new URL('../', import.meta.url);
const file = new URL('.env', root);
const current = existsSync(file) ? readFileSync(file, 'utf8') : '';
const { text, added } = completeEnv(readFileSync(new URL('.env.example', root), 'utf8'), current);
if (added > 0) {
  writeFileSync(file, text, { mode: 0o600 });
  // `mode` applies only to a new file, and an existing one now holds keys too.
  chmodSync(file, 0o600);
  console.log(`Added ${added} variables to .env`);
}
