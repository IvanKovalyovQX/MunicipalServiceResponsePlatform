import { createHash, generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';

/**
 * A stand-in for Google sign-in, for local development and tests only. Anyone can become anyone
 * here: the page asks which profile to return. It is not part of any production start.
 */
export interface GoogleDoubleOptions {
  readonly issuer: string;
  readonly clientId: string;
  readonly clientSecret: string;
  readonly redirectUri: string;
}

interface Grant {
  readonly nonce: string;
  readonly codeChallenge: string;
  readonly subject: string;
  readonly email: string;
  readonly emailVerified: boolean;
}

const KEY_ID = 'local';
const base64url = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const escapeHtml = (value: string) =>
  value.replaceAll(/[&<>"']/g, (character) => `&#${character.codePointAt(0)};`);

async function readForm(req: IncomingMessage): Promise<URLSearchParams> {
  let body = '';
  for await (const chunk of req) body += String(chunk);
  return new URLSearchParams(body);
}

function sendJson(res: ServerResponse, status: number, value: object): void {
  res.writeHead(status, { 'content-type': 'application/json' }).end(JSON.stringify(value));
}

const page = (query: URLSearchParams) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Google sign-in (local stand-in)</title>
<meta name="viewport" content="width=device-width"></head>
<body><main><h1>Google sign-in (local stand-in)</h1>
<form method="post">
${[...query].map(([name, value]) => `<input type="hidden" name="${escapeHtml(name)}" value="${escapeHtml(value)}">`).join('\n')}
<p><label>Subject <input name="double_subject" value="g-1" required></label></p>
<p><label>Email <input name="double_email" type="email" value="ivan@example.test" required></label></p>
<p><label><input name="double_verified" type="checkbox" value="true" checked> Email verified</label></p>
<p><button name="double_action" value="allow">Continue</button>
<button name="double_action" value="cancel" formnovalidate>Cancel</button></p>
</form></main></body></html>`;

export function createGoogleDouble(options: GoogleDoubleOptions): Server {
  const { issuer, clientId, clientSecret, redirectUri } = options;
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const grants = new Map<string, Grant>();

  function authorize(form: URLSearchParams, res: ServerResponse): void {
    if (form.get('client_id') !== clientId || form.get('redirect_uri') !== redirectUri) {
      sendJson(res, 400, { error: 'invalid_request' });
      return;
    }
    const target = new URL(redirectUri);
    target.searchParams.set('state', form.get('state') ?? '');
    if (form.get('double_action') === 'cancel') {
      target.searchParams.set('error', 'access_denied');
    } else {
      const code = randomBytes(16).toString('base64url');
      grants.set(code, {
        nonce: form.get('nonce') ?? '',
        codeChallenge: form.get('code_challenge') ?? '',
        subject: form.get('double_subject') ?? '',
        email: form.get('double_email') ?? '',
        emailVerified: form.get('double_verified') === 'true',
      });
      target.searchParams.set('code', code);
    }
    res.writeHead(303, { location: target.href }).end();
  }

  async function token(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const form = await readForm(req);
    const [user, password] = Buffer.from((req.headers.authorization ?? '').slice(6), 'base64')
      .toString()
      .split(':')
      .map(decodeURIComponent);
    const isClient =
      (form.get('client_id') ?? user) === clientId &&
      (form.get('client_secret') ?? password) === clientSecret;
    const code = form.get('code') ?? '';
    const grant = grants.get(code);
    grants.delete(code);
    const verifier = form.get('code_verifier') ?? '';
    const challenge = createHash('sha256').update(verifier).digest('base64url');
    if (!isClient || !grant || challenge !== grant.codeChallenge) {
      sendJson(res, 400, { error: 'invalid_grant' });
      return;
    }
    const iat = Math.floor(Date.now() / 1000);
    const header = base64url({ alg: 'RS256', kid: KEY_ID, typ: 'JWT' });
    const claims = base64url({
      iss: issuer,
      aud: clientId,
      sub: grant.subject,
      email: grant.email,
      email_verified: grant.emailVerified,
      nonce: grant.nonce,
      iat,
      exp: iat + 300,
    });
    const signature = sign('sha256', Buffer.from(`${header}.${claims}`), privateKey);
    sendJson(res, 200, {
      access_token: randomBytes(16).toString('base64url'),
      token_type: 'Bearer',
      expires_in: 300,
      id_token: `${header}.${claims}.${signature.toString('base64url')}`,
    });
  }

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? '/', issuer);
    switch (`${req.method} ${url.pathname}`) {
      case 'GET /.well-known/openid-configuration':
        sendJson(res, 200, {
          issuer,
          authorization_endpoint: `${issuer}/authorize`,
          token_endpoint: `${issuer}/token`,
          jwks_uri: `${issuer}/jwks`,
          response_types_supported: ['code'],
          subject_types_supported: ['public'],
          id_token_signing_alg_values_supported: ['RS256'],
          code_challenge_methods_supported: ['S256'],
        });
        return;
      case 'GET /jwks':
        sendJson(res, 200, {
          keys: [{ ...publicKey.export({ format: 'jwk' }), kid: KEY_ID, use: 'sig', alg: 'RS256' }],
        });
        return;
      case 'GET /authorize':
        res.writeHead(200, { 'content-type': 'text/html' }).end(page(url.searchParams));
        return;
      case 'POST /authorize':
        authorize(await readForm(req), res);
        return;
      case 'POST /token':
        await token(req, res);
        return;
      default:
        sendJson(res, 404, { error: 'not_found' });
    }
  }

  return createServer((req, res) => {
    handle(req, res).catch(() => sendJson(res, 500, { error: 'server_error' }));
  });
}
