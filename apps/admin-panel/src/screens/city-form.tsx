import type { AdminCity, ChangeCity } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus } from '@msrp/ui';
import { Form, serverReasons, useForm } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useEffect, useState } from 'react';
import { LanguageField, SOURCE_FIELDS, SourceFields, ZoneField } from './city-fields.tsx';
import { ConfirmDialog } from './confirm-dialog.tsx';
import { MapSourceLine } from './map-source-line.tsx';
import { NAME_FIELDS, NameFields } from './name-form.tsx';

/** Above all a running map import, which holds the city. */
export const isBusy = (failure: unknown) =>
  failure instanceof ApiError && failure.code === 'SERVICE_UNAVAILABLE';

const FIELDS = [...NAME_FIELDS, 'timezone', 'defaultLanguage', ...SOURCE_FIELDS] as const;
type Content = Pick<ChangeCity, 'name' | 'timezone' | 'defaultLanguage' | 'source'>;

export interface CityFormProps {
  readonly city: AdminCity;
  /** The name of another city that has this boundary, if it is known. */
  readonly ownerOf: (boundary: string) => string | undefined;
  readonly onClose: () => void;
  /** The server checks everything, and its answer names every field that is wrong. */
  readonly onSave: (content: Content) => Promise<void>;
}

/** ADM-01: the names, the time zone and the default language. Another zone is confirmed before it is sent (D-01). */
export function CityForm({ city, ownerOf, onClose, onSave }: CityFormProps) {
  const { t, i18n } = useTranslation();
  const form = useForm(FIELDS);
  const busy = t('admin.cityEdit.busy');
  const [name, setName] = useState(city.name);
  const [timezone, setTimezone] = useState(city.timezone);
  const [language, setLanguage] = useState(toLocale(city.defaultLanguage));
  // D-04: only before the first map.
  const [source, setSource] = useState(
    city.awaitsOpening && !city.hasMap && city.source
      ? { boundary: String(city.source.relationId), districtLevel: city.source.districtLevel }
      : undefined,
  );
  const content: Content = {
    ...{ name, timezone, defaultLanguage: language },
    ...(source && { source }),
  };
  const [isConfirming, setIsConfirming] = useState(false);
  // The message above the fields can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const submit = () => {
    if (timezone !== city.timezone) setIsConfirming(true);
    else void form.submit({}, () => onSave(content));
  };
  const confirm = async () => {
    try {
      await onSave(content);
    } catch (failure) {
      if (!serverReasons(failure, FIELDS)) throw failure;
      // What is wrong stands at the fields.
      setIsConfirming(false);
      await form.submit({}, () => Promise.reject(failure as Error));
    }
  };
  return (
    <>
      <Dialog
        title={t('admin.cityEdit.editTitle', { city: city.name[toLocale(i18n.language)] })}
        onClose={close}
      >
        <Form form={form} texts={{ SERVICE_UNAVAILABLE: busy }} onSubmit={submit}>
          <NameFields
            name={name}
            reasons={form.reasons}
            reused={t('admin.cityEdit.reused')}
            onChange={setName}
          />
          <ZoneField
            value={timezone}
            stored={city.timezone}
            isWrong={form.reasons.timezone !== undefined}
            onChange={setTimezone}
          />
          <LanguageField
            value={language}
            isWrong={form.reasons.defaultLanguage !== undefined}
            onChange={setLanguage}
          />
          {source && (
            <>
              <p>{t('admin.newCity.sourceHint')}</p>
              <SourceFields
                source={source}
                reasons={form.reasons}
                usedBy={ownerOf(source.boundary)}
                onChange={setSource}
              />
            </>
          )}
          {city.awaitsOpening && !source && city.source && <MapSourceLine source={city.source} />}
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
      {isConfirming && (
        // Over the form, which keeps what was typed and gets the focus back.
        <ConfirmDialog
          title={t('admin.cityEdit.zoneTitle')}
          text={t('admin.cityEdit.zoneText', {
            ...{ city: city.name[toLocale(i18n.language)], from: city.timezone, to: timezone },
          })}
          confirm={t('admin.cityEdit.zoneConfirm')}
          failureText={(failure) => (isBusy(failure) ? busy : undefined)}
          onClose={() => setIsConfirming(false)}
          onConfirm={confirm}
        />
      )}
    </>
  );
}
