import type { ProblemCode } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import type { ReactNode } from 'react';
import { Alert } from '../alert.tsx';
import styles from '../form.module.css';
import { ApiError } from '../http.ts';
import { problemText } from './problem-text.ts';
import type { FormControl } from './use-form.ts';

export interface FormProps<F extends string> {
  readonly form: FormControl<F>;
  readonly onSubmit: () => void;
  readonly children: ReactNode;
  /** Messages that differ from the general ones on this form. */
  readonly texts?: Partial<Record<ProblemCode, ReactNode>>;
  /** For a long form: decides every message, which also takes the focus to be in sight. */
  readonly failureText?: (failure: unknown) => ReactNode;
}

export function Form<F extends string>(props: FormProps<F>) {
  const { form, onSubmit, children, texts, failureText } = props;
  const { t } = useTranslation();
  const { ref, failure, announcement } = form;
  const own = failure instanceof ApiError && failure.code ? texts?.[failure.code] : undefined;
  return (
    <form
      ref={ref}
      className={styles.form}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      {failure !== undefined && (
        <Alert kind="error" takeFocus={failureText !== undefined}>
          {failureText?.(failure) ?? own ?? problemText(t, failure)}
        </Alert>
      )}
      {children}
      {/* Always present: a region that appears together with its text may not be read out. */}
      <div aria-live="assertive" className={styles.announcement}>
        {announcement}
      </div>
    </form>
  );
}
