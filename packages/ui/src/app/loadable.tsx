import { useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { StateMessage } from '../state-message.tsx';
import { problemText } from './problem-text.ts';

export type Loadable<T> =
  | { readonly status: 'loading' }
  | { readonly status: 'error'; readonly error: unknown; readonly retry: () => void }
  | { readonly status: 'ready'; readonly data: T };

interface QueryLike<T> {
  readonly data: T | undefined;
  readonly error: unknown;
  readonly refetch: () => unknown;
}

/** Data that is already here stays on the screen when refreshing it fails. */
export function toLoadable<T>({ data, error, refetch }: QueryLike<T>): Loadable<T> {
  if (data !== undefined) return { status: 'ready', data };
  if (error) return { status: 'error', error, retry: () => void refetch() };
  return { status: 'loading' };
}

export interface LoadedProps<T> {
  readonly value: Loadable<T>;
  readonly children: (data: T) => ReactNode;
}

export function Loaded<T>({ value, children }: LoadedProps<T>) {
  const { t } = useTranslation();
  if (value.status === 'ready') return children(value.data);
  if (value.status === 'loading') return <StateMessage kind="loading" text={t('common.loading')} />;
  const action = { label: t('state.retry'), onClick: value.retry };
  return <StateMessage kind="error" text={problemText(t, value.error)} action={action} />;
}
