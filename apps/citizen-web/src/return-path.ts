import type { Locale } from '@msrp/contracts';

const BASE = 'http://app.invalid';
/** Pages of the sign-in process: returning to them would lead nowhere. */
const AUTH_PATHS = [
  '/sign-in',
  '/register',
  '/check-email',
  '/confirm-email',
  '/forgot-password',
  '/reset-password',
];

export const isSignInPath = (pathname: string): boolean => AUTH_PATHS.includes(pathname);

const looksLocal = (value: string) => /^\/(?!\/)/.test(value) && !value.includes('\\');

/** A path of this application, or `/` for anything that could lead out of it. */
export function safeReturnPath(value: string | null | undefined): string {
  if (!value || !looksLocal(value)) return '/';
  try {
    // An encoded slash or backslash must not become a host after someone decodes it.
    if (!looksLocal(decodeURIComponent(value))) return '/';
    // The URL parser drops tabs and resolves dots, so the result is checked again.
    const { origin, pathname, search, hash } = new URL(value, BASE);
    return origin === BASE && looksLocal(pathname) ? pathname + search + hash : '/';
  } catch {
    return '/';
  }
}

interface PageLocation {
  readonly pathname: string;
  readonly search: string;
}

/** Where to return after signing in from this page. */
export function returnPathFrom({ pathname, search }: PageLocation): string {
  if (!isSignInPath(pathname)) return safeReturnPath(pathname + search);
  return safeReturnPath(new URLSearchParams(search).get('returnTo'));
}

export const withReturnPath = (path: string, returnTo: string) =>
  returnTo === '/' ? path : `${path}?returnTo=${encodeURIComponent(returnTo)}`;

/** Starts Google sign-in. The language is stored if the account is created on the way (DF-25). */
export const googlePath = (returnTo: string, locale: Locale) =>
  `/api/v1/auth/google?${new URLSearchParams({ returnTo, locale })}`;
