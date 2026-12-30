import type { CitySettings } from '@msrp/contracts';
import { SETTING_RANGES, type SettingField } from '@msrp/contracts/city-settings';
import { useTranslation } from '@msrp/i18n';
import { Actions, Block, Button, FieldGroup, revealFocus, TextField } from '@msrp/ui';
import { fieldText, Form, useForm } from '@msrp/ui/app';
import { useEffect, useState } from 'react';
import styles from '../panel.module.css';
import { isOdd, readTexts, toTexts, WANTED_FIELDS } from '../settings-form.ts';

const GROUPS = [
  { id: 'times', fields: ['resolutionHours', 'reopenWindowHours'] },
  { id: 'complaints', fields: ['complaintsPerDay'] },
  { id: 'files', fields: ['maxPhotos', 'maxPhotoBytes', 'maxVideos', 'maxVideoBytes'] },
] as const satisfies readonly { id: string; fields: readonly SettingField[] }[];

export interface SettingsFormProps {
  readonly stored: CitySettings;
  /** Before every attempt, also one that the form refuses: the last message is then out of date. */
  readonly onStart: () => void;
  /** Rejects when the form can show what is wrong. */
  readonly onSave: (seen: CitySettings, wanted: CitySettings) => Promise<void>;
}

/** The settings as they were when the form was shown. A later reading does not change it. */
export function SettingsForm({ stored, onStart, onSave }: SettingsFormProps) {
  const { t } = useTranslation();
  const form = useForm(WANTED_FIELDS);
  const [seen] = useState(stored);
  const [texts, setTexts] = useState(() => toTexts(stored));
  // The message above the fields must not push the used button out of the window.
  useEffect(revealFocus, [form.failure]);
  const submit = () => {
    onStart();
    const { wanted, reasons } = readTexts(texts, seen);
    void form.submit(reasons, () => onSave(seen, wanted));
  };
  const hint = (field: SettingField) => {
    const { size, min, max } = SETTING_RANGES[field];
    const range = t('admin.settings.range', { min, max });
    if (!isOdd(field, seen[field])) return range;
    const odd =
      size === SETTING_RANGES.resolutionHours.size
        ? t('admin.settings.oddDays', { hours: seen[field] })
        : t('admin.settings.oddSize', { bytes: seen[field] });
    return `${range} ${odd}`;
  };
  const error = (field: SettingField) => {
    const reason = form.reasons[`wanted.${field}`];
    const { min, max } = SETTING_RANGES[field];
    if (reason === 'INVALID') return t('admin.settings.outOfRange', { min, max });
    return fieldText(t, field, reason);
  };
  return (
    <div className={styles.longForm}>
      <Form form={form} onSubmit={submit}>
        {GROUPS.map(({ id, fields }) => (
          <Block key={id}>
            <FieldGroup title={t(`admin.settings.${id}`)} note={t(`admin.settings.${id}Note`)}>
              {fields.map((field) => (
                <TextField
                  key={field}
                  label={t(`admin.settings.${field}`)}
                  name={field}
                  inputMode="numeric"
                  // Empty means that an odd value stays.
                  optional={isOdd(field, seen[field])}
                  value={texts[field]}
                  onChange={(text) => setTexts((last) => ({ ...last, [field]: text }))}
                  hint={hint(field)}
                  error={error(field)}
                />
              ))}
            </FieldGroup>
          </Block>
        ))}
        <Actions>
          <Button type="submit" pending={form.pending}>
            {t('admin.save')}
          </Button>
        </Actions>
      </Form>
    </div>
  );
}
