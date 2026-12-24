import { useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Dialog } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { useState } from 'react';

export interface SessionWarningDialogProps {
  /** `idle`: the session can be extended. `final`: it cannot. */
  readonly kind: 'idle' | 'final';
  readonly minutes: number;
  /** An unfinished decision stays in this tab after the session ends. */
  readonly hasWork: boolean;
  /** Rejects if the session was not extended. */
  readonly onStay: () => Promise<void>;
  readonly onDismiss: () => void;
}

export function SessionWarningDialog(props: SessionWarningDialogProps) {
  const { kind, minutes, hasWork, onStay, onDismiss } = props;
  const { t } = useTranslation();
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<unknown>();
  const stay = async () => {
    if (pending) return;
    setPending(true);
    setFailure(undefined);
    try {
      await onStay();
    } catch (error) {
      setFailure(error);
    } finally {
      setPending(false);
    }
  };
  const isIdle = kind === 'idle';
  const text = t(isIdle ? 'portal.session.idle' : 'portal.session.final', { minutes });
  return (
    <Dialog
      title={t(isIdle ? 'portal.session.idleTitle' : 'portal.session.finalTitle')}
      warning={hasWork ? `${text} ${t('portal.signIn.workKept')}` : text}
      onClose={() => (isIdle ? void stay() : onDismiss())}
    >
      {failure !== undefined && <Alert kind="error">{problemText(t, failure)}</Alert>}
      <Actions>
        {isIdle ? (
          <Button pending={pending} onClick={() => void stay()}>
            {t('portal.session.stay')}
          </Button>
        ) : (
          <Button onClick={onDismiss}>{t('portal.session.understood')}</Button>
        )}
      </Actions>
    </Dialog>
  );
}
