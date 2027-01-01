import { createI18n, I18nextProvider } from '@msrp/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderToString } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { expect, test } from 'vitest';
import { SignInPage } from './account-pages.tsx';
import { SessionContextProvider } from './session.tsx';

const me = { id: '1', email: 'o@example.test', emailConfirmed: true, locale: 'en' } as const;
const session = { me, isLoading: false, saveLocale: () => undefined };

/** The page as a signed-in resident first sees it. A redirect draws nothing. */
const open = (address: string, client = new QueryClient()) =>
  renderToString(
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={client}>
        <SessionContextProvider value={session}>
          <MemoryRouter initialEntries={[address]}>
            <SignInPage />
          </MemoryRouter>
        </SessionContextProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );

test('AC-21 AUTH-01: a failed Google sign-in is shown to a resident who is still signed in', () => {
  expect(open('/sign-in?error=OAUTH_FAILED&returnTo=%2Faccount')).toContain(
    'Google sign-in did not work',
  );
  expect(open('/sign-in?error=GOOGLE_EMAIL_UNVERIFIED')).toContain('has not confirmed this email');
});

test('AC-29 PRV-07: a signed-in resident can sign in again before deletion', () => {
  expect(open('/sign-in?reauth&returnTo=%2Faccount')).toContain('sign in again');
});

test('AUTH-05: without a reason a signed-in resident is sent on', () => {
  expect(open('/sign-in')).toBe('');
});

test('stage3-city-language AC-03 (without a storage) AUTH-01: Google gets Ukrainian when no choice can be read', () => {
  const client = new QueryClient();
  client.setQueryData(['providers'], { google: true });
  expect(open('/sign-in?reauth', client)).toContain('locale=uk"');
});
