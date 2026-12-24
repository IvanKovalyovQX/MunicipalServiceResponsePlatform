import { useTranslation } from '@msrp/i18n';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { ApiError } from '../http.ts';
import type { Reasons } from './validation.ts';

interface State<F extends string> {
  readonly pending: boolean;
  readonly reasons: Reasons<F>;
  /** A failure that belongs to no field. */
  readonly failure?: unknown;
  readonly attempt: number;
}

/** Field reasons that the server returned, or undefined if the error is about something else. */
export function serverReasons<F extends string>(
  error: unknown,
  fields: readonly F[],
): Reasons<F> | undefined {
  if (!(error instanceof ApiError)) return undefined;
  const known = error.errors.filter(({ field }) => fields.some((name) => name === field));
  if (known.length > 0) {
    return Object.fromEntries(known.map(({ field, reason }) => [field, reason])) as Reasons<F>;
  }
  if (error.code !== 'PASSWORD_REJECTED') return undefined;
  const password = fields.find((name) => name === 'password');
  return password && ({ [password]: 'INVALID' } as Reasons<F>);
}

export interface FormControl<F extends string> {
  readonly ref: RefObject<HTMLFormElement | null>;
  readonly pending: boolean;
  readonly reasons: Reasons<F>;
  readonly failure?: unknown;
  /** A field error for the live region, when the focus does not move. */
  readonly announcement: string;
  /** Runs the action if nothing is wrong. Otherwise the first invalid field takes the focus. */
  readonly submit: (reasons: Reasons<F>, action: () => Promise<void>) => Promise<void>;
}

/** The error text of a control; its ID comes last in `aria-describedby`. */
function errorOf(control: HTMLElement): string {
  const id = control.getAttribute('aria-describedby')?.split(' ').at(-1);
  return (id && document.getElementById(id)?.textContent) || '';
}

export function useForm<F extends string>(fields: readonly F[]): FormControl<F> {
  const ref = useRef<HTMLFormElement>(null);
  const busy = useRef(false);
  const [announcement, setAnnouncement] = useState('');
  const { language } = useTranslation().i18n;
  // The visible errors change their language, and this copy must not stay in the old one.
  useEffect(() => setAnnouncement(''), [language]);
  const [state, setState] = useState<State<F>>({ pending: false, reasons: {}, attempt: 0 });

  useEffect(() => {
    if (state.attempt === 0) return;
    const invalid = ref.current?.querySelector<HTMLElement>('[data-invalid]');
    // Moving the focus reads the error out. If the focus is there already, nothing else would.
    if (invalid && invalid === document.activeElement) setAnnouncement(errorOf(invalid));
    else invalid?.focus();
  }, [state.attempt]);

  const reject = (reasons: Reasons<F>) =>
    setState(({ attempt }) => ({ pending: false, reasons, attempt: attempt + 1 }));

  const submit = async (reasons: Reasons<F>, action: () => Promise<void>) => {
    if (busy.current) return;
    // Emptied first, so that the same error is announced again.
    setAnnouncement('');
    if (Object.keys(reasons).length > 0) return reject(reasons);
    busy.current = true;
    setState(({ attempt }) => ({ pending: true, reasons: {}, attempt }));
    try {
      await action();
      setState(({ attempt }) => ({ pending: false, reasons: {}, attempt }));
    } catch (error) {
      const found = serverReasons(error, fields);
      if (found) reject(found);
      else setState(({ attempt }) => ({ pending: false, reasons: {}, failure: error, attempt }));
    } finally {
      busy.current = false;
    }
  };

  return {
    ref,
    pending: state.pending,
    reasons: state.reasons,
    failure: state.failure,
    announcement,
    submit,
  };
}
