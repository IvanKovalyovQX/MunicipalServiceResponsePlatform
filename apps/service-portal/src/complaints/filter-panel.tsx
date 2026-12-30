import type { StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Alert, Button, Checkbox, SelectField, useWide, type Option } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { useQuery } from '@tanstack/react-query';
import { useId, useRef, useState } from 'react';
import styles from './complaints.module.css';
import { DayField } from './day-field.tsx';
import {
  areDaysWrong,
  countBehind,
  isBehind,
  isOffered,
  needsCity,
  withFilter,
  type FilterName,
  type Filters,
} from './filters.ts';
import { keys, noneIfOff, type ComplaintsPort } from './port.ts';

export interface FilterPanelProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly isUnrouted: boolean;
  readonly filters: Filters;
  readonly onChange: (filters: Filters) => void;
}

/**
 * Filters of a list (PRT-01). In a narrow window they stay behind a button, in a wide one only those
 * that are used less.
 */
export function FilterPanel({ me, port, isUnrouted, filters, onChange }: FilterPanelProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const daysWrong = areDaysWrong(filters);
  const [isOpen, setOpen] = useState(daysWrong);
  const [wereDaysWrong, setWereDaysWrong] = useState(daysWrong);
  if (daysWrong !== wereDaysWrong) {
    setWereDaysWrong(daysWrong);
    // The message stands at a field that may be out of sight.
    if (daysWrong) setOpen(true);
  }
  const panel = useRef<HTMLDivElement>(null);
  const isWide = useWide(() => {
    // Otherwise the field with the focus could disappear.
    if (panel.current?.contains(document.activeElement)) setOpen(true);
  });
  const hidden = countBehind(filters, isWide);
  const hintId = useId();
  const isLocked = needsCity(filters, me.role);
  const cityId = me.city?.id ?? filters.cityId ?? '';
  const enabled = cityId !== '';

  const cities = useQuery({
    queryKey: keys.cities,
    enabled: !me.city,
    queryFn: ({ signal }) => port.listCities(signal),
  });
  const categories = useQuery({
    queryKey: keys.categories(cityId),
    enabled,
    queryFn: ({ signal }) => noneIfOff(port.listCategories(cityId, signal)),
  });
  const districts = useQuery({
    queryKey: keys.districts(cityId),
    enabled,
    queryFn: ({ signal }) => noneIfOff(port.listDistricts(cityId, signal)),
  });
  const unitCity = me.city ? null : cityId;
  const units = useQuery({
    queryKey: keys.units(me.id, unitCity),
    enabled: enabled && !isUnrouted,
    queryFn: ({ signal }) => port.listComplaintUnits(unitCity, signal),
  });
  const failed = [cities, categories, districts, units].filter(({ isError }) => isError);

  const isClosed = (name: FilterName) => !isOpen && (!isWide || isBehind(name));
  const set = (name: FilterName) => (value: string) => onChange(withFilter(filters, name, value));
  const select = (
    name: FilterName,
    label: string,
    options: readonly Option[],
    isLoading = false,
  ) => {
    const value = filters[name] ?? '';
    // Otherwise the field would say that nothing is chosen.
    const isUnknown = value !== '' && !options.some((option) => option.value === value);
    const unknown = t(isLoading ? 'common.loading' : 'queue.assigned.unknown');
    return (
      <div hidden={isClosed(name)}>
        <SelectField
          name={name}
          label={label}
          value={value}
          options={[
            ...(name === 'status' ? [] : [{ value: '', label: t('queue.filter.all') }]),
            ...options,
            ...(isUnknown ? [{ value, label: unknown }] : []),
          ]}
          onChange={set(name)}
        />
      </div>
    );
  };
  const named = (items: readonly { id: string; name: { uk: string; en: string } }[] = []) =>
    items.map(({ id, name }) => ({ value: id, label: name[locale] }));
  const status = (['OPEN', 'IN_PROGRESS', 'CLOSED', 'REJECTED'] as const).map((value) => ({
    ...{ value, label: t(`complaint.status.${value}`) },
  }));

  return (
    <section className={`${styles.block} ${styles.search}`} aria-label={t('queue.filter.title')}>
      <div
        // Safari gives no focus to what the mouse presses.
        onClickCapture={({ target }) => {
          if (target instanceof Element) target.closest('button')?.focus();
        }}
      >
        <Button variant="secondary" expanded={isOpen} onClick={() => setOpen(!isOpen)}>
          {hidden > 0 ? t('list.filtersSet', { number: hidden }) : t('queue.filter.title')}
        </Button>
      </div>
      <div ref={panel} className={styles.filters} hidden={!isWide && !isOpen}>
        {isOffered('cityId', me.role, isUnrouted) &&
          select('cityId', t('queue.filter.city'), named(cities.data), cities.isPending)}
        {select('status', t('queue.filter.status'), [
          { value: '', label: t('queue.filter.active') },
          ...status,
        ])}
        {select('priority', t('queue.label.priority'), [
          { value: 'true', label: t('queue.filter.onlyPriority') },
          { value: 'false', label: t('queue.filter.notPriority') },
        ])}
        {isLocked && (
          <p id={hintId} className={styles.note}>
            {t('queue.filter.needsCity')}
          </p>
        )}
        <fieldset
          disabled={isLocked}
          aria-label={t('queue.filter.title')}
          aria-describedby={isLocked ? hintId : undefined}
        >
          {select(
            'categoryId',
            t('queue.filter.category'),
            named(categories.data),
            categories.isPending,
          )}
          {select(
            'districtId',
            t('queue.filter.district'),
            named(districts.data),
            districts.isPending,
          )}
          {isOffered('unitId', me.role, isUnrouted) &&
            select(
              'unitId',
              t('queue.filter.unit'),
              (units.data ?? []).map(({ id, name, active }) => ({
                value: id,
                label: active ? name[locale] : t('portal.unit.inactive', { name: name[locale] }),
              })),
              units.isPending,
            )}
          <DayField
            name="from"
            hidden={isClosed('from')}
            label={t('queue.filter.from')}
            value={filters.from ?? ''}
            onChange={set('from')}
            error={daysWrong ? t('queue.filter.dates') : undefined}
          />
          <DayField
            name="to"
            hidden={isClosed('to')}
            label={t('queue.filter.to')}
            value={filters.to ?? ''}
            onChange={set('to')}
          />
        </fieldset>
        {isOffered('mine', me.role, isUnrouted) && (
          <div className={styles.mine}>
            <Checkbox
              optional
              name="mine"
              label={t('queue.filter.mine')}
              checked={filters.mine === 'true'}
              onChange={(checked) => set('mine')(checked ? 'true' : '')}
            />
          </div>
        )}
      </div>
      {failed[0] && (
        <Alert kind="error">
          <span>{problemText(t, failed[0].error)}</span>
          <Button
            variant="secondary"
            onClick={() => failed.forEach(({ refetch }) => void refetch())}
          >
            {t('state.retry')}
          </Button>
        </Alert>
      )}
    </section>
  );
}
