/** The result of one proof. `checked` counts what was looked at; problems are safe to print. */
export interface Proof {
  readonly name: string;
  readonly checked: number;
  readonly unit: string;
  readonly problems: readonly string[];
}

const SHOWN = 5;
export const hasFailed = ({ problems }: Proof) => problems.length > 0;
export const isEmpty = (proof: Proof) => !hasFailed(proof) && proof.checked === 0;

export function proofLine(proof: Proof): string {
  const { name, checked, unit, problems } = proof;
  if (hasFailed(proof)) {
    const more = problems.length > SHOWN ? `; and ${problems.length - SHOWN} more` : '';
    return `FAIL ${name}: ${problems.slice(0, SHOWN).join('; ')}${more}`;
  }
  return isEmpty(proof) ? `NOTHING TO CHECK ${name}` : `PASS ${name} (${checked} ${unit})`;
}

const HOUR_MS = 60 * 60 * 1000;
/** At most 24 hours of data may be lost (NFR-07). */
export const AGE_LIMIT_MS = 24 * HOUR_MS;

export function ageLines(ageMs: number): string[] {
  const line = `Age of the data: ${formatDuration(ageMs)}`;
  if (ageMs <= AGE_LIMIT_MS) return [line];
  return [line, 'WARNING: the data is older than 24 hours. Make a new backup'];
}

export function formatDuration(ms: number): string {
  if (ms < 0) return 'in the future (check the clock)';
  const seconds = Math.round(ms / 1000);
  if (seconds < 120) return `${seconds} s`;
  const minutes = Math.round(seconds / 60);
  if (minutes < 120) return `${minutes} min`;
  const hours = Math.round(minutes / 60);
  return hours < 72 ? `${hours} h` : `${Math.round(hours / 24)} days`;
}

export function formatSize(bytes: number): string {
  const units = ['bytes', 'KB', 'MB', 'GB', 'TB'];
  let index = 0;
  let value = bytes;
  while (value >= 1000 && index < units.length - 1) {
    value /= 1000;
    index += 1;
  }
  return `${index === 0 ? value : value.toFixed(1)} ${units[index]}`;
}
