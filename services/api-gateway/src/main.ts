import 'reflect-metadata';
import { requireEnv, requirePort } from '@msrp/service-kit';
import { createGatewayApp } from './app.ts';
import { HttpUpstream } from './upstream.ts';

const app = await createGatewayApp(new HttpUpstream(requireEnv('GEO_SERVICE_URL')));
app.enableShutdownHooks();
await app.listen(requirePort('API_GATEWAY_PORT'));
