import { useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus, TextField } from '@msrp/ui';
import { fieldText, Form, useForm } from '@msrp/ui/app';
import { useEffect, useState } from 'react';
import { readPercent } from '../threshold-input.ts';

export interface ThresholdDialogProps {
  /** In the language of the page. */
  readonly department: string;
  readonly district: string;
  /** The threshold as it was when the dialog opened. */
  readonly seenPercent: number;
  readonly onClose: () => void;
  /** Rejects when the dialog can show what is wrong. */
  readonly onSave: (percent: number) => Promise<void>;
}

export function ThresholdDialog(props: ThresholdDialogProps) {
  const { department, district, seenPercent, onClose, onSave } = props;
  const { t } = useTranslation();
  const form = useForm(['percent']);
  const [text, setText] = useState(() => String(seenPercent));
  // The message above the field can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const submit = () => {
    const percent = readPercent(text);
    if (typeof percent === 'number') void form.submit({}, () => onSave(percent));
    else void form.submit({ percent }, () => Promise.resolve());
  };
  const reason = form.reasons.percent;
  return (
    <Dialog title={t('admin.thresholds.dialogTitle', { department, district })} onClose={close}>
      <Form form={form} onSubmit={submit}>
        <TextField
          label={t('admin.thresholds.percent')}
          name="percent"
          inputMode="numeric"
          value={text}
          onChange={setText}
          hint={t('admin.thresholds.range')}
          error={
            reason === 'INVALID' ? t('admin.thresholds.wrong') : fieldText(t, 'percent', reason)
          }
        />
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" pending={form.pending}>
            {t('admin.save')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
