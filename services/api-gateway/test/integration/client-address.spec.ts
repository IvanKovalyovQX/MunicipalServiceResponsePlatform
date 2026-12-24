import { expect, test } from 'vitest';
import { serve, startGateway } from './harness.ts';

/** Returns the client address that identity-service receives and counts attempts by. */
async function addressSeen(trustedProxyHops: number, forwardedFor: string): Promise<unknown> {
  let seen: unknown;
  const identity = await serve((req, res) => {
    seen = req.headers['x-msrp-client-ip'];
    res.end('{}');
  });
  const gateway = await startGateway(identity, trustedProxyHops);
  await gateway.signIn({ 'x-forwarded-for': forwardedFor, 'x-msrp-client-ip': '203.0.113.9' });
  return seen;
}

test('D-07 AC-72: without a proxy a client cannot choose its address', async () => {
  expect(await addressSeen(0, '203.0.113.7')).toBe('127.0.0.1');
});

test('D-07 AC-72: behind one proxy only the entry of that proxy counts', async () => {
  expect(await addressSeen(1, '203.0.113.7, 198.51.100.4')).toBe('198.51.100.4');
});
