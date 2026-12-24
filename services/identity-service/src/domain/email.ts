const MAX_LENGTH = 254;
const ADDRESS =
  /^[^\s@<>()[\]\\,;:"\p{Cc}]+@[^\s@<>()[\]\\,;:"\p{Cc}]+\.[^\s@<>()[\]\\,;:"\p{Cc}]+$/u;

/** One spelling per address, so that case or spaces do not create a second account (DF-02). */
export function normalizeEmail(value: string): string | null {
  const email = value.trim().normalize('NFC').toLowerCase();
  return email.length <= MAX_LENGTH && ADDRESS.test(email) ? email : null;
}
