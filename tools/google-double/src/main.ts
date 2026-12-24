import { requireEnv, requirePort } from '@msrp/service-kit';
import { createGoogleDouble } from './server.ts';

createGoogleDouble({
  issuer: requireEnv('GOOGLE_ISSUER'),
  clientId: requireEnv('GOOGLE_CLIENT_ID'),
  clientSecret: requireEnv('GOOGLE_CLIENT_SECRET'),
  redirectUri: requireEnv('GOOGLE_CALLBACK_URL'),
}).listen(requirePort('GOOGLE_DOUBLE_PORT'), '127.0.0.1');
