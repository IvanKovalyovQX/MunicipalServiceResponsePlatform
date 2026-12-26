import type { AddCategory, AdminCategory, AdminDepartment, FieldReason } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, Dialog, NoticePlace, SelectField, TextField } from '@msrp/ui';
import { fieldText, Form, Loaded, useForm, type Loadable } from '@msrp/ui/app';
import { useState } from 'react';

const TEXTS = [
  { kind: 'name', language: 'uk', label: 'admin.nameUk' },
  { kind: 'name', language: 'en', label: 'admin.nameEn' },
  { kind: 'examples', language: 'uk', label: 'admin.examplesUk' },
  { kind: 'examples', language: 'en', label: 'admin.examplesEn' },
] as const;
const FIELDS = ['name.uk', 'name.en', 'examples.uk', 'examples.en', 'departmentId'] as const;
type Field = (typeof FIELDS)[number];

const OWN_TEXTS = {
  'name.TOO_SHORT': 'admin.nameShort',
  'name.TOO_LONG': 'admin.nameLong',
  'name.REUSED': 'admin.reused',
  'examples.TOO_SHORT': 'admin.examplesShort',
  'examples.TOO_LONG': 'admin.examplesLong',
  'departmentId.REQUIRED': 'admin.departmentRequired',
} as const;

function errorText(t: TFunction, field: Field, reason: FieldReason | undefined) {
  const key = `${field.split('.')[0]}.${reason}`;
  if (key in OWN_TEXTS) return t(OWN_TEXTS[key as keyof typeof OWN_TEXTS]);
  return fieldText(t, field, reason);
}

export interface CategoryFormProps {
  /** Absent for a new one. */
  readonly category?: AdminCategory;
  readonly departments: Loadable<readonly AdminDepartment[]>;
  readonly onClose: () => void;
  /** The server checks the texts, and its answer names every field that is wrong. */
  readonly onSave: (content: AddCategory) => Promise<void>;
}

const EMPTY: AddCategory = {
  name: { uk: '', en: '' },
  examples: { uk: '', en: '' },
  departmentId: '',
};

export function CategoryForm({ category, departments, onClose, onSave }: CategoryFormProps) {
  const { t } = useTranslation();
  const form = useForm(FIELDS);
  const [draft, setDraft] = useState<AddCategory>(() => {
    if (!category) return EMPTY;
    const { name, examples, departmentId } = category;
    return { name, examples, departmentId };
  });
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const isMoved = category !== undefined && draft.departmentId !== category.departmentId;
  return (
    <Dialog title={t(category ? 'admin.editTitle' : 'admin.newTitle')} onClose={close}>
      {category && <p>{t('admin.oldNames')}</p>}
      <Form form={form} onSubmit={() => void form.submit({}, () => onSave(draft))}>
        {TEXTS.map(({ kind, language, label }) => (
          <TextField
            key={label}
            label={t(label)}
            name={`${kind}.${language}`}
            value={draft[kind][language]}
            onChange={(text) =>
              setDraft((last) => ({ ...last, [kind]: { ...last[kind], [language]: text } }))
            }
            error={errorText(t, `${kind}.${language}`, form.reasons[`${kind}.${language}`])}
          />
        ))}
        <Loaded value={departments}>
          {(list) => (
            <DepartmentField
              departments={list}
              keptId={category?.departmentId}
              value={draft.departmentId}
              onChange={(departmentId) => setDraft((last) => ({ ...last, departmentId }))}
              error={errorText(t, 'departmentId', form.reasons.departmentId)}
            />
          )}
        </Loaded>
        <NoticePlace
          notice={isMoved ? { kind: 'info', id: 0, children: t('admin.newDepartment') } : undefined}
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

interface DepartmentFieldProps {
  readonly departments: readonly AdminDepartment[];
  /** Offered also when it is disabled: the category has it already. */
  readonly keptId?: string;
  readonly value: string;
  readonly onChange: (id: string) => void;
  readonly error?: string;
}

function DepartmentField({ departments, keptId, ...field }: DepartmentFieldProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return (
    <SelectField
      {...field}
      label={t('admin.department')}
      name="departmentId"
      placeholder={t('admin.chooseDepartment')}
      options={departments
        .filter(({ id, enabled }) => enabled || id === keptId)
        .map(({ id, name }) => ({ value: id, label: name[locale] }))}
    />
  );
}
