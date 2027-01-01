import type { CreateCity } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { useEffect, useState } from 'react';
import { LanguageField, SOURCE_FIELDS, SourceFields, ZoneField } from './city-fields.tsx';
import { NAME_FIELDS, NameFields } from './name-form.tsx';

const FIELDS = [...NAME_FIELDS, 'timezone', 'defaultLanguage', ...SOURCE_FIELDS] as const;
/** D-09: the language is filled in, the time zone is not. */
const EMPTY: CreateCity = {
  ...{ name: { uk: '', en: '' }, timezone: '', defaultLanguage: 'uk' },
  source: { boundary: '', districtLevel: 0 },
};

export interface CityAddFormProps {
  /** The name of the city that has this boundary, if it is known. */
  readonly ownerOf: (boundary: string) => string | undefined;
  readonly onClose: () => void;
  /** The server checks everything, and its answer names every field that is wrong. */
  readonly onSave: (city: CreateCity) => Promise<void>;
}

/** ADM-01 D-02: a new city, which residents do not see until it is opened. */
export function CityAddForm({ ownerOf, onClose, onSave }: CityAddFormProps) {
  const { t } = useTranslation();
  const form = useForm(FIELDS);
  const [city, setCity] = useState(EMPTY);
  const change = (next: Partial<CreateCity>) => setCity((now) => ({ ...now, ...next }));
  // The message above the fields can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  return (
    <Dialog title={t('admin.newCity.title')} onClose={close}>
      <p>{t('admin.newCity.intro')}</p>
      <Form
        form={form}
        texts={{ SERVICE_UNAVAILABLE: t('admin.cityEdit.busy') }}
        onSubmit={() => void form.submit({}, () => onSave(city))}
      >
        <NameFields
          name={city.name}
          reasons={form.reasons}
          reused={t('admin.cityEdit.reused')}
          onChange={(name) => change({ name })}
        />
        <ZoneField
          value={city.timezone}
          isWrong={form.reasons.timezone !== undefined}
          onChange={(timezone) => change({ timezone })}
        />
        <LanguageField
          value={city.defaultLanguage}
          isWrong={form.reasons.defaultLanguage !== undefined}
          onChange={(defaultLanguage) => change({ defaultLanguage })}
        />
        <SourceFields
          source={city.source}
          reasons={form.reasons}
          usedBy={ownerOf(city.source.boundary)}
          onChange={(source) => change({ source })}
        />
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" pending={form.pending}>
            {t('admin.newCity.submit')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
