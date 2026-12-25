import { useTranslation } from '@msrp/i18n';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StateMessage } from '../state-message.tsx';
import { ApiError } from '../http.ts';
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

interface LoadableOptions {
  /** What is not there any more, or no longer for this reader, does not stay on the screen. */
  readonly dropWhenGone?: boolean;
}

/** Data that is already here stays on the screen when refreshing it fails. */
export function toLoadable<T>(
  { data, error, refetch }: QueryLike<T>,
  { dropWhenGone = false }: LoadableOptions = {},
): Loadable<T> {
  const isGone = dropWhenGone && error instanceof ApiError && error.status === 404;
  if (data !== undefined && !isGone) return { status: 'ready', data };
  if (error) return { status: 'error', error, retry: () => void refetch() };
  return { status: 'loading' };
}

export interface LoadedProps<T> {
  readonly value: Loadable<T>;
  readonly children: (data: T) => ReactNode;
  /** Instead of the general texts. */
  readonly loadingText?: string;
  readonly errorText?: string;
}

/**
 * "Try again" disappears as soon as it is pressed. From then on the place where the result will
 * be holds the focus, so that a keyboard user does not start again from the top of the page.
 */
export function Loaded<T>({ children, ...props }: LoadedProps<T>) {
  const [attempts, setAttempts] = useState(0);
  const place = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (attempts > 0) place.current?.focus();
  }, [attempts]);
  const content = (
    <Content {...props} onRetry={() => setAttempts((count) => count + 1)}>
      {children}
    </Content>
  );
  if (attempts === 0) return content;
  return (
    <div ref={place} tabIndex={-1}>
      {content}
    </div>
  );
}

function Content<T>(props: LoadedProps<T> & { onRetry: () => void }) {
  const { value, children, onRetry, loadingText, errorText } = props;
  const { t } = useTranslation();
  if (value.status === 'ready') return children(value.data);
  if (value.status === 'loading') {
    return <StateMessage kind="loading" text={loadingText ?? t('common.loading')} />;
  }
  const onClick = () => {
    onRetry();
    value.retry();
  };
  const action = { label: t('state.retry'), onClick };
  return (
    <StateMessage kind="error" text={errorText ?? problemText(t, value.error)} action={action} />
  );
}
