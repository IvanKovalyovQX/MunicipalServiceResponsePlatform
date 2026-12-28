import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface Certificate {
  /** Names the authority in the keychain. */
  readonly name: string;
  /** Public. The person trusts this one. */
  readonly authority: string;
  readonly cert: string;
  readonly key: string;
}
/** So that everything of this tool is found in the keychain, also of a system whose files are lost. */
export const AUTHORITY_PREFIX = 'MSRP try ';
const DAYS = '7';

const AUTHORITY = ['basicConstraints=critical,CA:TRUE', 'keyUsage=critical,keyCertSign,cRLSign'];
/** What Apple asks of a server certificate (support.apple.com/103769). */
const SERVER = [
  'basicConstraints=critical,CA:FALSE',
  'keyUsage=critical,digitalSignature,keyEncipherment',
  'extendedKeyUsage=serverAuth',
  'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1',
];

/**
 * One server certificate, signed by an authority that is made for it. The key of the authority is
 * deleted before this returns, so whoever trusts the authority trusts this one certificate only.
 */
export function makeCertificate(folder: string, openssl = 'openssl'): Certificate {
  const name = `${AUTHORITY_PREFIX}${randomBytes(4).toString('hex')}`;
  const file = (it: string) => join(folder, it);
  const [authority, authorityKey] = [file('trust-me.pem'), file('authority-key.pem')];
  const [cert, key, request] = [file('server.pem'), file('server-key.pem'), file('request.pem')];
  const extensions = file('extensions.txt');
  const run = (...args: string[]) => {
    const { error, status } = spawnSync(openssl, args, { stdio: 'ignore' });
    if (!error && status === 0) return;
    const reason = error ? 'was not found or did not start' : `ended with ${status}`;
    throw new Error(`openssl ${reason}. The certificate is made with it: install OpenSSL.`);
  };
  const newKey = ['-newkey', 'rsa:2048', '-nodes', '-sha256'];
  try {
    run(
      ...['req', '-x509', ...newKey, '-days', DAYS, '-subj', `/CN=${name}`],
      ...AUTHORITY.flatMap((it) => ['-addext', it]),
      ...['-keyout', authorityKey, '-out', authority],
    );
    run('req', ...newKey, '-subj', '/CN=localhost', '-keyout', key, '-out', request);
    writeFileSync(extensions, SERVER.join('\n'));
    run(
      ...['x509', '-req', '-sha256', '-days', DAYS, '-in', request, '-extfile', extensions],
      ...['-CA', authority, '-CAkey', authorityKey, '-out', cert],
    );
  } finally {
    for (const it of [authorityKey, request, extensions]) rmSync(it, { force: true });
  }
  return { name, authority, cert, key };
}

const KEYCHAIN = '~/Library/Keychains/login.keychain-db';
/** For the person. No program changes what this computer trusts. */
export const trustCommand = ({ authority }: Pick<Certificate, 'authority'>): string =>
  `security add-trusted-cert -r trustRoot -k ${KEYCHAIN} "${authority}"`;
export const distrustCommand = (name: string): string =>
  `security delete-certificate -c "${name}" -t ${KEYCHAIN}`;
