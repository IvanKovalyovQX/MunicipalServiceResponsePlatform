import type { Me, ProblemCode } from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import type { Decorator } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import { SessionContextProvider, type Session } from './session.tsx';

/** Test data and helpers for stories only. */
export const resident: Me = {
  id: 'a3f1c2d4-0000-4000-8000-000000000001',
  email: 'olena@example.test',
  emailConfirmed: true,
  locale: 'uk',
};

/** Texts in the language that the story is shown in. */
export const texts = (globals: Record<string, unknown>) =>
  createI18n(toLocale(String(globals.locale))).t;

export const failsWith =
  (status: number, code: ProblemCode, details?: ApiErrorDetails) => (): Promise<never> =>
    Promise.reject(new ApiError(status, code, details));

export const inRouter: Decorator = (Story) => (
  <MemoryRouter>
    <Story />
  </MemoryRouter>
);

export const withSession =
  (session: Partial<Session>): Decorator =>
  (Story) => (
    <SessionContextProvider
      value={{
        me: resident,
        isLoading: false,
        saveLocale: () => undefined,
        ...session,
      }}
    >
      <Story />
    </SessionContextProvider>
  );
