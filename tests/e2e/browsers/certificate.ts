import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export interface Certificate {
  readonly cert: string;
  readonly key: string;
  readonly remove: () => void;
}
const SUBJECT = 'subjectAltName=DNS:localhost,IP:127.0.0.1,IP:::1';

/** A certificate for one day and one run, outside the repository. Nothing is told to trust it. */
export function makeCertificate(program = 'openssl'): Certificate {
  const folder = mkdtempSync(join(tmpdir(), 'msrp-webkit-'));
  const remove = () => rmSync(folder, { recursive: true, force: true });
  const [cert, key] = [join(folder, 'cert.pem'), join(folder, 'key.pem')];
  const args = ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '1'];
  const { error, status } = spawnSync(
    program,
    [...args, '-subj', '/CN=localhost', '-addext', SUBJECT, '-keyout', key, '-out', cert],
    { stdio: 'ignore' },
  );
  if (error || status !== 0) {
    remove();
    const reason = error ? 'was not found or did not start' : `ended with ${status}`;
    throw new Error(`openssl ${reason}. The test certificate is made with it: install OpenSSL.`);
  }
  return { cert, key, remove };
}
