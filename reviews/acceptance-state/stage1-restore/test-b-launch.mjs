// Tester B helper: runs the tool of the disposable copy with the .env read from file descriptor 3,
// so that a changed .env can be tried without writing any file.
// Run from <copy>/tools/backup: node --import tsx <this file> restore --set <name> 3< <(...)
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const source = pathToFileURL(join(process.cwd(), 'src/main.ts')).href;
const { main } = await import(source);
await main({ envFile: '/dev/fd/3' });
