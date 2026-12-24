import { useTranslation } from '@msrp/i18n';
import { useState, type ReactNode } from 'react';
import { Button } from '../button.tsx';
import { TextField } from '../fields.tsx';
import { Form } from './form.tsx';
import { fieldText } from './problem-text.ts';
import { useForm } from './use-form.ts';
import { checkEmail, checkNewPassword, collect, required } from './validation.ts';

export interface Credentials {
  readonly email: string;
  readonly password: string;
}

export interface CredentialsFormProps {
  readonly submitLabel: string;
  /** A new password is checked against the rules; an existing one only has to be entered. */
  readonly newPassword?: boolean;
  /** Instead of the general message about a wrong email or password. */
  readonly refused?: ReactNode;
  readonly onSubmit: (credentials: Credentials) => Promise<void>;
}

const CREDENTIAL_FIELDS = ['email', 'password'] as const;

export function CredentialsForm(props: CredentialsFormProps) {
  const { submitLabel, newPassword = false, refused, onSubmit } = props;
  const { t } = useTranslation();
  const form = useForm(CREDENTIAL_FIELDS);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const checkPassword = newPassword ? checkNewPassword : required;
  const check = () => collect({ email: checkEmail(email), password: checkPassword(password) });
  return (
    <Form
      form={form}
      texts={{ INVALID_CREDENTIALS: refused }}
      onSubmit={() => void form.submit(check(), () => onSubmit({ email: email.trim(), password }))}
    >
      <TextField
        label={t('field.email')}
        name="email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        error={fieldText(t, 'email', form.reasons.email)}
      />
      <TextField
        label={t('field.password')}
        hint={newPassword ? t('field.passwordHint') : undefined}
        name="password"
        type="password"
        autoComplete={newPassword ? 'new-password' : 'current-password'}
        value={password}
        onChange={setPassword}
        error={fieldText(t, 'password', form.reasons.password)}
      />
      <Button type="submit" pending={form.pending}>
        {submitLabel}
      </Button>
    </Form>
  );
}

export interface EmailFormProps {
  readonly submitLabel: string;
  readonly onSubmit: (email: string) => Promise<void>;
}

const EMAIL_FIELDS = ['email'] as const;

export function EmailForm({ submitLabel, onSubmit }: EmailFormProps) {
  const { t } = useTranslation();
  const form = useForm(EMAIL_FIELDS);
  const [email, setEmail] = useState('');
  return (
    <Form
      form={form}
      onSubmit={() =>
        void form.submit(collect({ email: checkEmail(email) }), () => onSubmit(email.trim()))
      }
    >
      <TextField
        label={t('field.email')}
        name="email"
        type="email"
        autoComplete="email"
        value={email}
        onChange={setEmail}
        error={fieldText(t, 'email', form.reasons.email)}
      />
      <Button type="submit" pending={form.pending}>
        {submitLabel}
      </Button>
    </Form>
  );
}

export interface PasswordFormProps {
  readonly submitLabel: string;
  readonly newPassword?: boolean;
  readonly wrongPassword?: string;
  readonly onSubmit: (password: string) => Promise<void>;
}

const PASSWORD_FIELDS = ['password'] as const;

export function PasswordForm(props: PasswordFormProps) {
  const { submitLabel, newPassword = false, wrongPassword, onSubmit } = props;
  const { t } = useTranslation();
  const form = useForm(PASSWORD_FIELDS);
  const [password, setPassword] = useState('');
  const check = newPassword ? checkNewPassword : required;
  return (
    <Form
      form={form}
      texts={{ INVALID_CREDENTIALS: wrongPassword }}
      onSubmit={() =>
        void form.submit(collect({ password: check(password) }), () => onSubmit(password))
      }
    >
      <TextField
        label={newPassword ? t('field.newPassword') : t('field.password')}
        hint={newPassword ? t('field.passwordHint') : undefined}
        name="password"
        type="password"
        autoComplete={newPassword ? 'new-password' : 'current-password'}
        value={password}
        onChange={setPassword}
        error={fieldText(t, 'password', form.reasons.password)}
      />
      <Button type="submit" pending={form.pending}>
        {submitLabel}
      </Button>
    </Form>
  );
}
