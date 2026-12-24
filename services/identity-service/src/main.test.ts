/** For tests only: the Google stand-in and a clock that tests can set. `main.ts` never uses it. */
import { createServer } from 'node:http';
import { requirePort, type Clock } from '@msrp/service-kit';
import { startIdentityService } from './start.ts';

let offsetMs = 0;
const clock: Clock = { now: () => new Date(Date.now() + offsetMs) };

/** `POST {"now": "<ISO time>"}` moves the clock, which keeps running. `null` resets it. */
createServer((req, res) => {
  let body = '';
  req.on('data', (chunk: Buffer) => (body += chunk.toString()));
  req.on('end', () => {
    if (req.method === 'POST') {
      const { now } = JSON.parse(body) as { now: string | null };
      offsetMs = now === null ? 0 : Date.parse(now) - Date.now();
    }
    res.end(JSON.stringify({ now: clock.now() }));
  });
}).listen(requirePort('IDENTITY_TEST_CLOCK_PORT'), '127.0.0.1');

await startIdentityService({ clock, allowLocalIssuer: true });
