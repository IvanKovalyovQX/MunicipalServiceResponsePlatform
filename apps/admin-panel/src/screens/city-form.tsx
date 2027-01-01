import type { AdminCity, ChangeCity } from '@msrp/contracts';
import { TIME_ZONES } from '@msrp/contracts/time-zones';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog, revealFocus, SelectField } from '@msrp/ui';
import { Form, serverReasons, useForm } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useEffect, useState } from 'react';
import { ConfirmDialog } from './confirm-dialog.tsx';
import { NAME_FIELDS, NameFields } from './name-form.tsx';

/** Above all a running map import, which holds the city. */
export const isBusy = (failure: unknown) =>
  failure instanceof ApiError && failure.code === 'SERVICE_UNAVAILABLE';

const FIELDS = [...NAME_FIELDS, 'timezone'] as const;
type Content = Pick<ChangeCity, 'name' | 'timezone'>;

export interface CityFormProps {
  readonly city: AdminCity;
  readonly onClose: () => void;
  /** The server checks everything, and its answer names every field that is wrong. */
  readonly onSave: (content: Content) => Promise<void>;
}

/** ADM-01: the names and the time zone. Another zone is confirmed before it is sent (D-01). */
export function CityForm({ city, onClose, onSave }: CityFormProps) {
  const { t, i18n } = useTranslation();
  const form = useForm(FIELDS);
  const busy = t('admin.cityEdit.busy');
  const [name, setName] = useState(city.name);
  const [timezone, setTimezone] = useState(city.timezone);
  const [isConfirming, setIsConfirming] = useState(false);
  // The message above the fields can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const submit = () => {
    if (timezone !== city.timezone) setIsConfirming(true);
    else void form.submit({}, () => onSave({ name, timezone }));
  };
  const confirm = async () => {
    try {
      await onSave({ name, timezone });
    } catch (failure) {
      if (!serverReasons(failure, FIELDS)) throw failure;
      // What is wrong stands at the fields.
      setIsConfirming(false);
      await form.submit({}, () => Promise.reject(failure as Error));
    }
  };
  // A stored zone that the list does not have stays possible.
  const zones = [...new Set([...TIME_ZONES, city.timezone])].toSorted();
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
          <SelectField
            label={t('admin.cityEdit.timezone')}
            hint={t('admin.cityEdit.timezoneHint')}
            name="timezone"
            value={timezone}
            options={zones.map((zone) => ({ value: zone, label: zone }))}
            onChange={setTimezone}
            error={form.reasons.timezone && t('admin.cityEdit.wrongZone')}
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
