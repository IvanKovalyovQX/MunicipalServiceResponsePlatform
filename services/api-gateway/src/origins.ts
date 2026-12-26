/** The origins whose pages may change something. An installation from before has no panel in it. */
export function allowedOrigins(listed: string, adminPanelUrl: string): string[] {
  const { protocol, origin } = new URL(adminPanelUrl);
  // Anything else has the origin `null`, which every sandboxed page has too.
  if (protocol !== 'http:' && protocol !== 'https:') {
    throw new Error('ADMIN_PANEL_URL must start with http:// or https://');
  }
  return [...new Set([...listed.split(','), origin])];
}
