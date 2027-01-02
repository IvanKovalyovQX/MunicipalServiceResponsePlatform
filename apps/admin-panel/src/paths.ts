const HERE = 'http://panel.invalid';
const CITY =
  /^\/cities\/[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}(?:\/(?:departments|routes|settings|rejection-reasons|overdue-thresholds|map-update|district-boundaries))?$/i;
const HELP = /^\/help(?:\/[a-z\d]+(?:-[a-z\d]+)*)?$/;

/** The page to open after sign-in. Anything but a page of the panel becomes the first one. */
export function toPanelPath(value: string | null): string {
  if (!value?.startsWith('/') || !URL.canParse(value, HERE)) return '/';
  const { origin, pathname } = new URL(value, HERE);
  const isPage = CITY.test(pathname) || HELP.test(pathname);
  return origin === HERE && isPage ? pathname : '/';
}

/** An address of the staff portal, or none when it is not configured. */
export function portalAddress(base: unknown, path: string): string | undefined {
  if (typeof base !== 'string' || !/^https?:\/\//.test(base) || !URL.canParse(base)) return;
  return new URL(path, base).href;
}
export const toPortal = (path = '/') =>
  portalAddress(import.meta.env.VITE_SERVICE_PORTAL_URL, path);
