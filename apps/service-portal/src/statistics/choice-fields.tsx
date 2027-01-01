import { toLocale, useTranslation } from '@msrp/i18n';
import { RadioGroup, SelectField } from '@msrp/ui';
import type { CityOption } from '../city-options.ts';
import { byCityName, useCityText } from '../city-text.ts';
import { KINDS, kindOf, periodAt, periodName, periodsOf, toKind } from './periods.ts';

/** From which period to which there is something to choose. */
export interface Calendar {
  readonly today: string;
  readonly firstDay: string | null;
}

export interface PeriodFieldsProps {
  readonly calendar: Calendar;
  readonly period: string;
  readonly onChange: (period: string) => void;
}

/** ANL-02: a month, a quarter or a year. */
export function PeriodFields({ calendar, period, onChange }: PeriodFieldsProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const kind = kindOf(period);
  return (
    <>
      <RadioGroup
        inline
        label={t('statistics.period')}
        name="kind"
        value={kind}
        options={KINDS.map((value) => ({ value, label: t(`statistics.kind.${value}`) }))}
        onChange={(value) => onChange(periodAt(toKind(value), calendar.today))}
      />
      <SelectField
        label={t(`statistics.kind.${kind}`)}
        name="period"
        value={period}
        options={periodsOf(kind, calendar, period).map((value) => ({
          value,
          label: periodName(t, value, locale),
        }))}
        onChange={onChange}
      />
    </>
  );
}

export interface CityFieldProps {
  readonly cities: readonly CityOption[];
  readonly cityId: string | undefined;
  readonly onChange: (cityId: string) => void;
}

/** Only for a platform admin, who has no city of their own. */
export function CityField({ cities, cityId = '', onChange }: CityFieldProps) {
  const { t, i18n } = useTranslation();
  const cityText = useCityText();
  const byName = byCityName(toLocale(i18n.language));
  return (
    <SelectField
      label={t('statistics.city')}
      name="cityId"
      value={cityId}
      placeholder={t('statistics.cityPlaceholder')}
      options={cities.toSorted(byName).map((city) => ({ value: city.id, label: cityText(city) }))}
      onChange={onChange}
    />
  );
}
