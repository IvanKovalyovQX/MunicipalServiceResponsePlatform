import { useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useEffect } from 'react';

/** Something still leads to the department (4.4). */
function inUseText(t: TFunction, failure: unknown): string | undefined {
  if (!isInUse(failure)) return undefined;
  const byCategories = failure.errors.some(({ field }) => field === 'categories');
  return t(byCategories ? 'admin.departments.usedByCategories' : 'admin.departments.usedByRoutes');
}
export const isInUse = (failure: unknown): failure is ApiError =>
  failure instanceof ApiError &&
  failure.errors.some(({ field }) => field === 'categories' || field === 'routes');

export interface DeleteDepartmentDialogProps {
  readonly name: string;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}

export function DeleteDepartmentDialog(props: DeleteDepartmentDialogProps) {
  const { name, onClose, onConfirm } = props;
  const { t } = useTranslation();
  const form = useForm<never>([]);
  // The message above the buttons can push the one that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  const close = () => {
    if (!form.pending) onClose();
  };
  return (
    <Dialog
      title={t('admin.departments.deleteTitle')}
      warning={t('admin.departments.deleteWarning', { name })}
      onClose={close}
    >
      <Form
        form={form}
        texts={{ CONFLICT: inUseText(t, form.failure) }}
        onSubmit={() => void form.submit({}, onConfirm)}
      >
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {t('admin.delete')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
