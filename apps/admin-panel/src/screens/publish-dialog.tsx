import type { MapPublication, MapWarning } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Button, Checkbox, Dialog } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { useState } from 'react';
import { MapWarnings } from './map-effects.tsx';

export interface PublishDialogProps {
  readonly cityName: string;
  readonly enabled: boolean;
  /** The city was never open, so residents will see nothing. */
  readonly isNew: boolean;
  readonly warnings: readonly MapWarning[];
  /** All objects that it hides in the city. */
  readonly hidden: number;
  readonly onClose: () => void;
  readonly onConfirm: (confirmation: MapPublication) => Promise<void>;
}

const FIELDS = ['reviewed'] as const;

/** ADM-01: the last question before residents get another map. */
export function PublishDialog(props: PublishDialogProps) {
  const { cityName, enabled, isNew, warnings, hidden, onClose, onConfirm } = props;
  const { t } = useTranslation();
  const form = useForm(FIELDS);
  const [isReviewed, setReviewed] = useState(false);
  const mustReview = warnings.length > 0;
  const close = () => {
    if (!form.pending) onClose();
  };
  const submit = () =>
    void form.submit(mustReview && !isReviewed ? { reviewed: 'REQUIRED' } : {}, () =>
      onConfirm(mustReview ? { reviewed: true } : {}),
    );
  return (
    <Dialog
      title={t('admin.mapUpdate.publishTitle')}
      warning={t(isNew ? 'admin.mapUpdate.first.publishText' : 'admin.mapUpdate.publishText', {
        city: cityName,
      })}
      onClose={close}
    >
      {!enabled && !isNew && <p>{t('admin.mapUpdate.publishDisabled')}</p>}
      <MapWarnings {...{ warnings, hidden }} inDialog />
      <Form form={form} onSubmit={submit}>
        {mustReview && (
          <Checkbox
            name="reviewed"
            label={t('admin.mapUpdate.reviewed')}
            checked={isReviewed}
            onChange={setReviewed}
            error={form.reasons.reviewed && t('admin.mapUpdate.reviewedRequired')}
          />
        )}
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {t('admin.mapUpdate.publish')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
