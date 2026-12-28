import type { SecondFactorRequest, TwoFactorSetup } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Button, Checkbox, CopyButton, Stack, TextField } from '@msrp/ui';
import { collect, fieldText, Form, Loaded, required, useForm, type Loadable } from '@msrp/ui/app';
import { useState } from 'react';
import { Link } from 'react-router';
import { PortalPage } from '../portal-page.tsx';
import styles from '../portal.module.css';
import { QrCode } from '../qr-code.tsx';

const CODE_FIELDS = ['code'] as const;

/** Applications show the code as `123 456`, and it is often pasted that way. */
const withoutSpaces = (code: string) => code.replaceAll(/\s/g, '');

const checkCode = (code: string) =>
  required(code) ?? (/^\d{6}$/.test(withoutSpaces(code)) ? undefined : 'INVALID');

export interface SetupScreenProps {
  readonly setup: Loadable<TwoFactorSetup>;
  readonly onSubmit: (code: string) => Promise<void>;
}

export function SetupScreen({ setup, onSubmit }: SetupScreenProps) {
  const { t } = useTranslation();
  return (
    <PortalPage card title={t('portal.setup.title')}>
      <Loaded value={setup}>
        {({ secret, otpauthUri }) => (
          <Stack>
            <p>{t('portal.setup.scan')}</p>
            <QrCode text={otpauthUri} label={t('portal.setup.qr')} />
            <div>
              <strong>{t('portal.setup.key')}</strong>
              <p>
                <code>{secret}</code>
              </p>
            </div>
            <CopyButton
              text={secret}
              label={t('common.copy')}
              copied={t('common.copied')}
              failed={t('common.copyFailed')}
            />
            <SetupCodeForm onSubmit={onSubmit} />
          </Stack>
        )}
      </Loaded>
    </PortalPage>
  );
}

function SetupCodeForm({ onSubmit }: Pick<SetupScreenProps, 'onSubmit'>) {
  const { t } = useTranslation();
  const form = useForm(CODE_FIELDS);
  const [code, setCode] = useState('');
  return (
    <Form
      form={form}
      texts={{ INVALID_CREDENTIALS: t('portal.setup.wrongCode') }}
      onSubmit={() =>
        void form.submit(collect({ code: checkCode(code) }), () => onSubmit(withoutSpaces(code)))
      }
    >
      <TextField
        label={t('portal.setup.code')}
        hint={t('portal.setup.codeHint')}
        name="code"
        inputMode="numeric"
        autoComplete="one-time-code"
        value={code}
        onChange={setCode}
        error={fieldText(t, 'code', form.reasons.code)}
      />
      <Button type="submit" pending={form.pending}>
        {t('portal.setup.submit')}
      </Button>
    </Form>
  );
}

export interface RecoveryCodesScreenProps {
  readonly codes: readonly string[];
  readonly onSaved: () => Promise<void>;
}

const SAVED_FIELDS = ['saved'] as const;

export function RecoveryCodesScreen({ codes, onSaved }: RecoveryCodesScreenProps) {
  const { t } = useTranslation();
  const form = useForm(SAVED_FIELDS);
  const [saved, setSaved] = useState(false);
  return (
    <PortalPage card title={t('portal.codes.title')}>
      <p>{t('portal.codes.intro')}</p>
      <ul className={styles.codes} aria-label={t('portal.codes.list')}>
        {codes.map((code) => (
          <li key={code}>
            <code>{code}</code>
          </li>
        ))}
      </ul>
      <CopyButton
        text={codes.join('\n')}
        label={t('common.copy')}
        copied={t('common.copied')}
        failed={t('common.copyFailed')}
      />
      <Form
        form={form}
        onSubmit={() =>
          void form.submit(collect({ saved: saved ? undefined : 'REQUIRED' }), onSaved)
        }
      >
        <Checkbox
          label={t('portal.codes.saved')}
          name="saved"
          checked={saved}
          onChange={setSaved}
          error={form.reasons.saved && t('portal.codes.savedError')}
        />
        <Button type="submit" pending={form.pending}>
          {t('portal.codes.submit')}
        </Button>
      </Form>
    </PortalPage>
  );
}

export interface VerifyScreenProps {
  readonly onSubmit: (factor: SecondFactorRequest) => Promise<void>;
}

export function VerifyScreen({ onSubmit }: VerifyScreenProps) {
  const { t } = useTranslation();
  const [recovery, setRecovery] = useState(false);
  return (
    <PortalPage card title={t('portal.verify.title')}>
      {/* A new form for each kind of code: an error about one says nothing about the other. */}
      <VerifyForm key={String(recovery)} recovery={recovery} onSubmit={onSubmit} />
      <Button variant="secondary" onClick={() => setRecovery(!recovery)}>
        {recovery ? t('portal.verify.useApp') : t('portal.verify.useRecovery')}
      </Button>
      <p>
        <Link to="/sign-in">{t('portal.signIn.again')}</Link>
      </p>
    </PortalPage>
  );
}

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
