import { useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import type { ReactNode } from 'react';

export interface ConfirmDialogProps {
  readonly title: string;
  readonly text: string;
  /** A consequence that is not always there. */
  readonly note?: string;
  /** What else helps to decide. */
  readonly children?: ReactNode;
  /** What the button does. */
  readonly confirm: string;
  /** Why it was refused, when there is more to say than the general text. */
  readonly failureText?: (failure: unknown) => string | undefined;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}

export function ConfirmDialog(props: ConfirmDialogProps) {
  const { title, text, note, children, confirm, failureText, onClose, onConfirm } = props;
  const { t } = useTranslation();
  const form = useForm<never>([]);
  const close = () => {
    if (!form.pending) onClose();
  };
  return (
    <Dialog title={title} onClose={close}>
      <p>{text}</p>
      {note && <p>{note}</p>}
      {children}
      <Form form={form} failureText={failureText} onSubmit={() => void form.submit({}, onConfirm)}>
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {confirm}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
