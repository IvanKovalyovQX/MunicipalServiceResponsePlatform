/** `__Host-` makes browsers refuse the cookie without `Secure`, with a domain or another path. */
export const COOKIES = {
  resident: '__Host-msrp_resident',
  staff: '__Host-msrp_staff',
  challenge: '__Host-msrp_staff_challenge',
  oauth: '__Host-msrp_oauth',
} as const;

export function readCookie(header: string | undefined, name: string): string | undefined {
  for (const part of (header ?? '').split(';')) {
    const [key, value] = part.trim().split('=', 2);
    // A value with other characters was not issued by this platform.
    if (key === name && value && /^[\w.~-]+$/.test(value)) return value;
  }
  return undefined;
}

export const cookie = (name: string, value: string, maxAgeSeconds: number) =>
  `${name}=${value}; Max-Age=${maxAgeSeconds}; Path=/; HttpOnly; Secure; SameSite=Lax`;
export const expiredCookie = (name: string) => cookie(name, '', 0);
