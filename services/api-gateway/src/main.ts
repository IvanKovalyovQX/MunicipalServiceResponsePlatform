import 'reflect-metadata';
import { requireEnv, requirePort } from '@msrp/service-kit';
import { createGatewayApp } from './app.ts';
import { allowedOrigins } from './origins.ts';
import { HttpUpstream } from './upstream.ts';

const geo = new HttpUpstream(requireEnv('GEO_SERVICE_URL'));
const app = await createGatewayApp(
  geo,
  {
    upstream: new HttpUpstream(requireEnv('IDENTITY_SERVICE_URL')),
    serviceToken: requireEnv('IDENTITY_GATEWAY_TOKEN'),
    allowedOrigins: allowedOrigins(requireEnv('ALLOWED_ORIGINS'), requireEnv('ADMIN_PANEL_URL')),
    trustedProxyHops: Number(requireEnv('TRUSTED_PROXY_HOPS')),
  },
  {
    upstream: new HttpUpstream(requireEnv('CATALOG_SERVICE_URL')),
    serviceToken: requireEnv('CATALOG_GATEWAY_TOKEN'),
  },
  {
    upstream: new HttpUpstream(requireEnv('MEDIA_SERVICE_URL')),
    serviceToken: requireEnv('MEDIA_GATEWAY_TOKEN'),
  },
  {
    upstream: new HttpUpstream(requireEnv('COMPLAINT_SERVICE_URL')),
    serviceToken: requireEnv('COMPLAINT_GATEWAY_TOKEN'),
  },
  {
    upstream: new HttpUpstream(requireEnv('ANALYTICS_SERVICE_URL')),
    serviceToken: requireEnv('ANALYTICS_GATEWAY_TOKEN'),
  },
  { upstream: geo, serviceToken: requireEnv('GEO_GATEWAY_TOKEN') },
);
app.enableShutdownHooks();
await app.listen(requirePort('API_GATEWAY_PORT'));
