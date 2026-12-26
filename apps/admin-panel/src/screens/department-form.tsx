import type { AdminDepartment, FieldReason, LocalizedText } from '@msrp/contracts';
import { useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus, TextField } from '@msrp/ui';
import { fieldText, Form, useForm } from '@msrp/ui/app';
import { useEffect, useState } from 'react';

const NAMES = [
  { language: 'uk', label: 'admin.nameUk' },
  { language: 'en', label: 'admin.nameEn' },
] as const;
const FIELDS = ['name.uk', 'name.en'] as const;
const OWN_TEXTS = {
  TOO_SHORT: 'admin.nameShort',
  TOO_LONG: 'admin.nameLong',
  REUSED: 'admin.departments.reused',
} as const;

function errorText(t: TFunction, field: string, reason: FieldReason | undefined) {
  if (reason && reason in OWN_TEXTS) return t(OWN_TEXTS[reason as keyof typeof OWN_TEXTS]);
  return fieldText(t, field, reason);
}

export interface DepartmentFormProps {
  /** Absent for a new one. */
  readonly department?: AdminDepartment;
  readonly onClose: () => void;
  /** The server checks the names, and its answer names every field that is wrong. */
  readonly onSave: (name: LocalizedText) => Promise<void>;
}

export function DepartmentForm({ department, onClose, onSave }: DepartmentFormProps) {
  const { t } = useTranslation();
  const form = useForm(FIELDS);
  const [name, setName] = useState<LocalizedText>(department?.name ?? { uk: '', en: '' });
  // The message above the fields can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const title = department ? 'admin.departments.editTitle' : 'admin.departments.newTitle';
  return (
    <Dialog title={t(title)} onClose={close}>
      {department && <p>{t('admin.departments.newName')}</p>}
      <Form form={form} onSubmit={() => void form.submit({}, () => onSave(name))}>
        {NAMES.map(({ language, label }) => (
          <TextField
            key={language}
            label={t(label)}
            name={`name.${language}`}
            lang={language}
            value={name[language]}
            onChange={(text) => setName((last) => ({ ...last, [language]: text }))}
            error={errorText(t, `name.${language}`, form.reasons[`name.${language}`])}
          />
        ))}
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
