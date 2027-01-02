import type { SecondFactorRequest } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Alert, Button, TextField } from '@msrp/ui';
import {
  collect,
  CredentialsForm,
  fieldText,
  Form,
  required,
  useForm,
  type Credentials,
} from '@msrp/ui/app';
import { useState } from 'react';
import { Link } from 'react-router';
import { PanelPage, type PersonActions } from '../panel-page.tsx';
import type { SignInNotice } from '../session.ts';

const NOTICES = {
  expired: 'portal.signIn.expired',
  'step-expired': 'portal.signIn.stepExpired',
} as const satisfies Record<SignInNotice, string>;

/** ADM-11: what the person had not saved is still there after signing in again. */
function KeptNotice() {
  const { t } = useTranslation();
  return <Alert kind="info">{t('admin.boundary.edit.kept')}</Alert>;
}

export interface SignInScreenProps {
  /** In this tab, of the person whose session has ended. */
  readonly hasUnsaved?: boolean;
  /** Why the person has to sign in again. */
  readonly notice?: SignInNotice;
  /** In the staff portal. */
  readonly forgotUrl?: string;
  readonly onSubmit: (credentials: Credentials) => Promise<void>;
}

export function SignInScreen(props: SignInScreenProps) {
  const { notice, hasUnsaved, forgotUrl, onSubmit } = props;
  const { t } = useTranslation();
  return (
    <PanelPage card title={t('auth.signInTitle')}>
      {notice && <Alert kind="info">{t(NOTICES[notice])}</Alert>}
      {hasUnsaved && <KeptNotice />}
      <CredentialsForm submitLabel={t('auth.signIn')} onSubmit={onSubmit} />
      {forgotUrl && <a href={forgotUrl}>{t('auth.forgot')}</a>}
    </PanelPage>
  );
}

export interface VerifyScreenProps {
  readonly hasUnsaved?: boolean;
  readonly onSubmit: (factor: SecondFactorRequest) => Promise<void>;
}

export function VerifyScreen({ hasUnsaved, onSubmit }: VerifyScreenProps) {
  const { t } = useTranslation();
  const [recovery, setRecovery] = useState(false);
  return (
    <PanelPage card title={t('portal.verify.title')}>
      {hasUnsaved && <KeptNotice />}
      {/* A new form for each kind of code: an error about one says nothing about the other. */}
      <VerifyForm key={String(recovery)} recovery={recovery} onSubmit={onSubmit} />
      <Button variant="secondary" onClick={() => setRecovery(!recovery)}>
        {recovery ? t('portal.verify.useApp') : t('portal.verify.useRecovery')}
      </Button>
      <Link to="/sign-in">{t('portal.signIn.again')}</Link>
    </PanelPage>
  );
}

const CODE_FIELDS = ['code'] as const;
/** Applications show the code as `123 456`, and it is often pasted that way. */
const withoutSpaces = (code: string) => code.replaceAll(/\s/g, '');
const checkCode = (code: string) =>
  required(code) ?? (/^\d{6}$/.test(withoutSpaces(code)) ? undefined : 'INVALID');

function VerifyForm({ recovery, onSubmit }: VerifyScreenProps & { recovery: boolean }) {
  const { t } = useTranslation();
  const form = useForm(CODE_FIELDS);
  const [code, setCode] = useState('');
  const reason = recovery ? required(code) : checkCode(code);
  const wrong = recovery ? t('portal.verify.wrongRecovery') : t('portal.setup.wrongCode');
  return (
    <Form
      form={form}
      texts={{ INVALID_CREDENTIALS: wrong }}
      onSubmit={() =>
        void form.submit(collect({ code: reason }), () =>
          onSubmit(recovery ? { recoveryCode: code.trim() } : { code: withoutSpaces(code) }),
        )
      }
    >
      <TextField
        label={recovery ? t('portal.verify.recoveryCode') : t('portal.setup.code')}
        hint={recovery ? t('portal.verify.recoveryHint') : t('portal.setup.codeHint')}
        name="code"
        inputMode={recovery ? undefined : 'numeric'}
        autoComplete={recovery ? 'off' : 'one-time-code'}
        value={code}
        onChange={setCode}
        error={fieldText(t, 'code', form.reasons.code)}
      />
      <Button type="submit" pending={form.pending}>
        {t('portal.verify.submit')}
      </Button>
    </Form>
  );
}

/** The second factor is set up in the staff portal only (D-06). */
export function SetupNeededScreen({ portalUrl }: { portalUrl?: string }) {
  const { t } = useTranslation();
  return (
    <PanelPage card title={t('admin.setupTitle')}>
      <p>{t('admin.setupText')}</p>
      {portalUrl && <a href={portalUrl}>{t('admin.toPortal')}</a>}
      <Link to="/sign-in">{t('portal.signIn.again')}</Link>
    </PanelPage>
  );
}

export interface NoAccessScreenProps {
  readonly person: PersonActions;
  readonly portalUrl?: string;
}

/** Signed in, but not a platform admin. The server refuses every admin request anyway. */
export function NoAccessScreen({ person, portalUrl }: NoAccessScreenProps) {
  const { t } = useTranslation();
  return (
    <PanelPage title={t('admin.noAccessTitle')} person={person} hasHelp={false}>
      <p>{t('admin.noAccessText')}</p>
      {portalUrl && <a href={portalUrl}>{t('admin.toPortal')}</a>}
    </PanelPage>
  );
}
