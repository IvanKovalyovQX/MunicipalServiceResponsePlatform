import { readFront, startFront } from './front.ts';

const [path = ''] = process.argv.slice(2);
await startFront(readFront(path));
