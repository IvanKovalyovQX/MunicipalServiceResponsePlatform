const MAX_LENGTH = 500;
const ORIGIN = 'https://app.invalid';

/** `//host` and `/\host` are other sites for a browser, which also ignores control characters. */
const looksLocal = (value: string) => /^\/(?![/\\])[^\\\p{Cc}]*$/u.test(value);

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return '';
  }
}

/** AUTH-05: only a path of this application. Anything else becomes the start page. */
export function safeReturnPath(value: unknown): string {
  if (typeof value !== 'string' || value.length > MAX_LENGTH) return '/';
  // An encoded slash or backslash must not become a host after someone decodes it.
  if (!looksLocal(value) || !looksLocal(decode(value))) return '/';
  const url = URL.parse(value, ORIGIN);
  if (url?.origin !== ORIGIN || url.pathname.startsWith('//')) return '/';
  return `${url.pathname}${url.search}${url.hash}`;
}
