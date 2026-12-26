import type { TFunction } from '@msrp/i18n';
import { useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';

export interface ConfirmDialogProps {
  readonly action: 'disable' | 'delete';
  readonly name: string;
  /** Residents could not report anything without it. */
  readonly isLastEnabled?: boolean;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}

/** Why a category was not deleted (4.4). Everything else has the general text. */
function deletionRefusal(t: TFunction, failure: unknown): string | undefined {
  if (!(failure instanceof ApiError)) return undefined;
  if (failure.code === 'SERVICE_UNAVAILABLE') return t('admin.notChecked');
  const has = (name: string) => failure.errors.some(({ field }) => field === name);
  if (has('disabledAt')) return t('admin.tooSoon');
  return has('complaints') ? t('admin.hasComplaints') : undefined;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { action, name, isLastEnabled = false, onClose, onConfirm } = props;
  const { t } = useTranslation();
  const form = useForm<never>([]);
  const isDeletion = action === 'delete';
  const close = () => {
    if (!form.pending) onClose();
  };
  return (
    <Dialog title={t(isDeletion ? 'admin.deleteTitle' : 'admin.disableTitle')} onClose={close}>
      <p>{t(isDeletion ? 'admin.deleteText' : 'admin.disableText', { name })}</p>
      {isLastEnabled && <p>{t('admin.lastEnabled')}</p>}
      <Form
        form={form}
        failureText={isDeletion ? (failure) => deletionRefusal(t, failure) : undefined}
        onSubmit={() => void form.submit({}, onConfirm)}
      >
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {t(isDeletion ? 'admin.delete' : 'admin.disable')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
