import type { LocalizedText, StaffComplaint } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Alert, SelectField } from '@msrp/ui';
import { Loaded, toLoadable } from '@msrp/ui/app';
import { useQuery } from '@tanstack/react-query';
import { useEffect } from 'react';
import { placeOf, type FormValue, type Place, type Problems } from './action-form.ts';
import { keys, noneIfOff, type ComplaintsPort } from './port.ts';

/** The last transfer names the present district. Before one it is that of the object. */
export const districtOf = ({ log, object }: StaffComplaint): LocalizedText =>
  log.findLast(({ district }) => district)?.district?.to ?? object.districtName;

interface PlaceFieldsProps {
  readonly port: ComplaintsPort;
  readonly card: StaffComplaint;
  readonly value: FormValue;
  /** It may have been sent already, and has to be sent again as it was. */
  readonly isFixed: boolean;
  readonly errors: { readonly categoryId?: string; readonly districtId?: string };
  /** `problems`: what the person has to be told about a choice that was taken back. */
  readonly onChange: (change: Partial<Place>, problems?: Problems) => void;
  /** Whether there is anything to choose from. */
  readonly onPossible: (isPossible: boolean) => void;
}

/** Where a complaint is sent: a category and a district, which together decide the unit (D-03). */
export function PlaceFields(props: PlaceFieldsProps) {
  const { port, card, value, isFixed, errors, onChange, onPossible } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { cityId } = card;
  const lists = useQuery({
    queryKey: [...keys.categories(cityId), 'and districts'],
    staleTime: 0,
    queryFn: async ({ signal }) => {
      const [cities, categories, districts] = await Promise.all([
        port.listCities(signal),
        noneIfOff(port.listCategories(cityId, signal)),
        noneIfOff(port.listDistricts(cityId, signal)),
      ]);
      return { isOn: cities.some(({ id }) => id === cityId), categories, districts };
    },
  });
  const isPossible = lists.data?.isOn === true;
  useEffect(() => onPossible(isPossible), [isPossible, onPossible]);
  // A disabled category is not offered, but the complaint may keep it.
  const enabled = lists.data?.categories.filter((it) => it.enabled) ?? [];
  const districts = lists.data?.districts ?? [];
  const isGone = (id: string, items: readonly { id: string }[], own: string) =>
    isPossible && !isFixed && id !== '' && id !== own && !items.some((it) => it.id === id);
  const categoryGone = isGone(value.categoryId, enabled, card.category.id);
  const districtGone = isGone(value.districtId, districts, card.districtId);
  useEffect(() => {
    // Otherwise the field would show one place and the form would send another.
    if (!categoryGone && !districtGone) return;
    onChange(
      { ...(categoryGone && { categoryId: '' }), ...(districtGone && { districtId: '' }) },
      {
        ...(categoryGone && { categoryId: { text: 'categoryGone' } }),
        ...(districtGone && { districtId: { text: 'unchanged' } }),
      },
    );
  });
  // The present place is no choice: if a colleague changes it, the field follows.
  const choice = (id: string, own: string) => (id === own && !isFixed ? '' : id);
  const present = placeOf(value, card);
  return (
    <Loaded value={toLoadable(lists)}>
      {({ isOn }) => {
        if (!isOn) return <Alert kind="info">{t('queue.error.cityOff')}</Alert>;
        const named = (items: readonly { id: string; name: LocalizedText }[]) =>
          items.map(({ id, name }) => ({ value: id, label: name[locale] }));
        const withPresent = (
          items: readonly { id: string; name: LocalizedText }[],
          own: { id: string; name: LocalizedText },
          chosen: string,
        ) => {
          const all = named(items.some(({ id }) => id === own.id) ? items : [own, ...items]);
          const isKnown = all.some((option) => option.value === chosen);
          return isKnown ? all : [...all, { value: chosen, label: t('queue.assigned.unknown') }];
        };
        return (
          <>
            <SelectField
              name="categoryId"
              label={t('queue.form.category')}
              value={present.categoryId}
              options={withPresent(enabled, card.category, present.categoryId)}
              error={errors.categoryId}
              onChange={(id) => onChange({ categoryId: choice(id, card.category.id) })}
            />
            <SelectField
              name="districtId"
              label={t('queue.form.district')}
              value={present.districtId}
              options={withPresent(
                districts,
                { id: card.districtId, name: districtOf(card) },
                present.districtId,
              )}
              error={errors.districtId}
              onChange={(id) => onChange({ districtId: choice(id, card.districtId) })}
            />
          </>
        );
      }}
    </Loaded>
  );
}

interface ReasonFieldProps {
  readonly port: ComplaintsPort;
  readonly card: StaffComplaint;
  readonly value: string;
  readonly error?: string;
  readonly onChange: (code: string) => void;
}
export function ReasonField({ port, card, value, error, onChange }: ReasonFieldProps) {
  const { t, i18n } = useTranslation();
  const reasons = useQuery({
    queryKey: keys.reasons(card.cityId),
    staleTime: 0,
    queryFn: ({ signal }) => port.listRejectionReasons(card.cityId, signal),
  });
  return (
    <Loaded value={toLoadable(reasons)}>
      {(items) => (
        <SelectField
          name="reason"
          label={t('queue.form.reason')}
          placeholder={t('queue.form.chooseReason')}
          // One that is no longer offered cannot be sent again.
          value={items.some(({ code }) => code === value) ? value : ''}
          options={items.map(({ code, name }) => ({
            ...{ value: code, label: name[toLocale(i18n.language)] },
          }))}
          error={error}
          onChange={onChange}
        />
      )}
    </Loaded>
  );
}
