import type { Me } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Details, Dialog } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { useState } from 'react';
import { Link } from 'react-router';
import { SitePage } from './site-header.tsx';

export interface AccountScreenProps {
  readonly me: Me;
  readonly onSignOut: () => Promise<void>;
  /** Rejects if the account was not deleted. */
  readonly onDelete: () => Promise<void>;
}

/** Runs one action at a time and keeps its failure for display. */
function useAction() {
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const run = async (action: () => Promise<void>) => {
    if (pending) return;
    setPending(true);
    setFailure(undefined);
    try {
      await action();
    } catch (error) {
      setFailure(error);
    } finally {
      setPending(false);
    }
  };
  return { pending, failure, run, reset: () => setFailure(undefined) };
}

export function AccountScreen({ me, onSignOut, onDelete }: AccountScreenProps) {
  const { t } = useTranslation();
  const signOut = useAction();
  const deletion = useAction();
  const [asking, setAsking] = useState(false);
  return (
    <SitePage title={t('auth.account')}>
      {signOut.failure !== undefined && (
        <Alert kind="error">{problemText(t, signOut.failure)}</Alert>
      )}
      <Details
        items={[
          { term: t('field.email'), value: me.email },
          {
            term: t('account.status'),
            value: t('account.confirmed'),
          },
        ]}
      />
      <Actions>
        <Button
          variant="secondary"
          pending={signOut.pending}
          onClick={() => void signOut.run(onSignOut)}
        >
          {t('auth.signOut')}
        </Button>
        <Button
          variant="danger"
          onClick={() => {
            deletion.reset();
            setAsking(true);
          }}
        >
          {t('account.delete')}
        </Button>
      </Actions>
      {asking && (
        <Dialog title={t('account.deleteTitle')} onClose={() => setAsking(false)}>
          <p>{t('account.deleteText')}</p>
          {deletion.failure !== undefined && (
            <Alert kind="error">{problemText(t, deletion.failure)}</Alert>
          )}
          <Actions>
            <Button variant="secondary" onClick={() => setAsking(false)}>
              {t('common.cancel')}
            </Button>
            <Button
              variant="danger"
              pending={deletion.pending}
              onClick={() => void deletion.run(onDelete)}
            >
              {t('account.delete')}
            </Button>
          </Actions>
        </Dialog>
      )}
    </SitePage>
  );
}

export function AccountDeletedScreen() {
  const { t } = useTranslation();
  return (
    <SitePage title={t('account.deletedTitle')} focusTitle>
      <p>{t('account.deleted')}</p>
      <p>
        <Link to="/">{t('account.toMap')}</Link>
      </p>
    </SitePage>
  );
}
