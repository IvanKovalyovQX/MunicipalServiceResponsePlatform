import type { FieldReason, LocalizedText } from '@msrp/contracts';
import { useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus, TextField } from '@msrp/ui';
import { fieldText, Form, useForm, type Reasons } from '@msrp/ui/app';
import { useEffect, useState } from 'react';

const NAMES = [
  { language: 'uk', label: 'admin.nameUk' },
  { language: 'en', label: 'admin.nameEn' },
] as const;
export const NAME_FIELDS = ['name.uk', 'name.en'] as const;
type NameField = (typeof NAME_FIELDS)[number];
const OWN_TEXTS = { TOO_SHORT: 'admin.nameShort', TOO_LONG: 'admin.nameLong' } as const;

function errorText(t: TFunction, field: string, reason: FieldReason | undefined) {
  if (reason && reason in OWN_TEXTS) return t(OWN_TEXTS[reason as keyof typeof OWN_TEXTS]);
  return fieldText(t, field, reason);
}

export interface NameFieldsProps {
  readonly name: LocalizedText;
  readonly reasons: Reasons<NameField>;
  /** Another one has this name. */
  readonly reused: string;
  readonly onChange: (name: LocalizedText) => void;
}

/** A name in both languages, with what is wrong at each. */
export function NameFields({ name, reasons, reused, onChange }: NameFieldsProps) {
  const { t } = useTranslation();
  const errorOf = (field: NameField) => {
    const reason = reasons[field];
    return reason === 'REUSED' ? reused : errorText(t, field, reason);
  };
  return NAMES.map(({ language, label }) => (
    <TextField
      key={language}
      label={t(label)}
      name={`name.${language}`}
      lang={language}
      value={name[language]}
      onChange={(text) => onChange({ ...name, [language]: text })}
      error={errorOf(`name.${language}`)}
    />
  ));
}

export interface NameFormProps {
  readonly title: string;
  /** What a new name means. */
  readonly note?: string;
  /** Another one of the city has this name. */
  readonly reused: string;
  /** Absent for a new one. */
  readonly name?: LocalizedText;
  readonly onClose: () => void;
  /** The server checks the names, and its answer names every field that is wrong. */
  readonly onSave: (name: LocalizedText) => Promise<void>;
}

/** A name in both languages, for a department or a rejection reason. */
export function NameForm({ title, note, reused, name: known, onClose, onSave }: NameFormProps) {
  const { t } = useTranslation();
  const form = useForm(NAME_FIELDS);
  const [name, setName] = useState<LocalizedText>(known ?? { uk: '', en: '' });
  // The message above the fields can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  return (
    <Dialog title={title} onClose={close}>
      {note && <p>{note}</p>}
      <Form form={form} onSubmit={() => void form.submit({}, () => onSave(name))}>
        <NameFields name={name} reasons={form.reasons} reused={reused} onChange={setName} />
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
