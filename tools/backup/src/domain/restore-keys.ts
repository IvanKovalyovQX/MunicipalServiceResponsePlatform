import type { BackupKey } from './crypto.ts';
import { DATABASES, type Database } from './databases.ts';
import { refuse } from './failure.ts';
import type { CheckRecord, Manifest } from './manifest.ts';

export interface TotpSettings {
  readonly key: string;
  readonly id: string;
}

/** The services will use the key in `.env`, so that key must open the secrets of this backup. */
export function requireSameTotpKey(
  { key, id }: TotpSettings,
  { totpKeyFingerprint }: CheckRecord,
  { totpKeyId }: Manifest,
  backupKey: BackupKey,
): void {
  // The key ID alone proves nothing: a new key can carry an old ID.
  const isOther = totpKeyFingerprint !== null && backupKey.fingerprint(key) !== totpKeyFingerprint;
  if (isOther || (totpKeyFingerprint !== null && id !== totpKeyId)) {
    throw refuse(
      'Refused: the 2FA key in .env is not the one of this backup. ' +
        'Set TOTP_ENCRYPTION_KEY and TOTP_KEY_ID to the kept values',
    );
  }
}

/** Code that is older than the data would read it wrongly. */
export function requireKnownMigrations(
  manifest: Manifest,
  known: Readonly<Record<Database, readonly string[]>>,
): void {
  for (const name of DATABASES) {
    const isKnown = manifest.databases[name].migrations.every((it) =>
      known[name].includes(it.hash),
    );
    if (!isKnown) {
      const commit = manifest.git?.commit ?? 'that made it';
      throw refuse(`Refused: this backup was made by newer code (${name}). Use commit ${commit}`);
    }
  }
}
