import 'reflect-metadata';
import { requireEnv, requirePort } from '@msrp/service-kit';
import { createGatewayApp } from './app.ts';
import { HttpUpstream } from './upstream.ts';

const app = await createGatewayApp(new HttpUpstream(requireEnv('GEO_SERVICE_URL')), {
  upstream: new HttpUpstream(requireEnv('IDENTITY_SERVICE_URL')),
  serviceToken: requireEnv('IDENTITY_GATEWAY_TOKEN'),
  allowedOrigins: requireEnv('ALLOWED_ORIGINS').split(','),
  trustedProxyHops: Number(requireEnv('TRUSTED_PROXY_HOPS')),
});
app.enableShutdownHooks();
await app.listen(requirePort('API_GATEWAY_PORT'));
