import type { Me, ProblemCode } from '@msrp/contracts';
import { createI18n, toLocale } from '@msrp/i18n';
import type { Decorator } from '@storybook/react-vite';
import { MemoryRouter } from 'react-router';
import { ApiError, type ApiErrorDetails } from '@msrp/ui/http';
import { expect } from 'storybook/test';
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

/** The parts stand one under another as they are named, on the screen and for a screen reader. */
export async function expectInOrder(...parts: readonly HTMLElement[]) {
  for (const [index, part] of parts.entries()) {
    const next = parts[index + 1];
    if (!next) return;
    const follows = part.compareDocumentPosition(next) & Node.DOCUMENT_POSITION_FOLLOWING;
    await expect(follows, `${next.textContent} after ${part.textContent}`).toBeTruthy();
    await expect(next.getBoundingClientRect().top).toBeGreaterThanOrEqual(
      part.getBoundingClientRect().bottom - 1,
    );
  }
}

export const PHONE = { windowSize: { width: 360, height: 640 } } as const;
export const COMPUTER = { windowSize: { width: 1280, height: 800 } } as const;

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
