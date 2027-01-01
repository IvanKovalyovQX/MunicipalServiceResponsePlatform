import type { FieldReason, Locale, WantedMapSource } from '@msrp/contracts';
import { TIME_ZONES } from '@msrp/contracts/time-zones';
import { toLocale, useTranslation } from '@msrp/i18n';
import { LANGUAGE_NAMES, SelectField, TextField } from '@msrp/ui';
import type { Reasons } from '@msrp/ui/app';

interface FieldProps<T> {
  readonly value: T;
  readonly isWrong: boolean;
  readonly onChange: (value: T) => void;
}

/** Nothing is chosen while the value is empty. */
export function ZoneField(props: FieldProps<string> & { readonly stored?: string }) {
  const { value, isWrong, onChange, stored } = props;
  const { t } = useTranslation();
  // A stored zone that the list does not have stays possible.
  const zones = [...new Set([...TIME_ZONES, ...(stored ? [stored] : [])])].toSorted();
  return (
    <SelectField
      label={t('admin.cityEdit.timezone')}
      hint={t('admin.cityEdit.timezoneHint')}
      name="timezone"
      value={value}
      placeholder={stored ? undefined : t('admin.newCity.chooseZone')}
      options={zones.map((zone) => ({ value: zone, label: zone }))}
      onChange={onChange}
      error={isWrong ? t('admin.cityEdit.wrongZone') : undefined}
    />
  );
}

export function LanguageField({ value, isWrong, onChange }: FieldProps<Locale>) {
  const { t } = useTranslation();
  return (
    <SelectField
      label={t('admin.cityLanguage.label')}
      hint={t('admin.cityLanguage.hint')}
      name="defaultLanguage"
      value={value}
      options={LANGUAGE_NAMES.map(({ code, name: label }) => ({
        ...{ value: code, label, lang: code },
      }))}
      onChange={(next) => onChange(toLocale(next))}
      error={isWrong ? t('fieldError.INVALID') : undefined}
    />
  );
}

/** The last two refuse the source as a whole, and are shown at its first field. */
export const SOURCE_FIELDS = [
  ...(['source.boundary', 'source.districtLevel', 'source', 'mapUpdate'] as const),
];
const LEVELS = Array.from({ length: 11 }, (_, index) => String(index + 1));
/** The server reads the boundary. This only finds the number, to name the city that has it. */
export const relationIn = (boundary: string) =>
  Number(/^(?:.*\/relation\/)?(\d{1,9})(?!\d)/i.exec(boundary.trim())?.[1]);

export interface SourceFieldsProps {
  readonly source: WantedMapSource;
  readonly reasons: Reasons<(typeof SOURCE_FIELDS)[number]>;
  /** The name of the other city with this boundary, if it is known. */
  readonly usedBy?: string;
  readonly onChange: (source: WantedMapSource) => void;
}

/** ADM-01: where the map of a city comes from. A level of 0 is one that is not chosen. */
export function SourceFields({ source, reasons, usedBy, onChange }: SourceFieldsProps) {
  const { t } = useTranslation();
  const boundaryText = (reason: FieldReason) => {
    if (reason !== 'REUSED') return t('admin.newCity.boundaryWrong');
    return usedBy
      ? t('admin.newCity.boundaryUsed', { city: usedBy })
      : t('admin.newCity.boundaryUsedUnknown');
  };
  const error = () => {
    if (reasons.source) return t('admin.newCity.sourceFixed');
    if (reasons.mapUpdate) return t('admin.newCity.sourceBusy');
    return reasons['source.boundary'] && boundaryText(reasons['source.boundary']);
  };
  return (
    <>
      <TextField
        label={t('admin.newCity.boundary')}
        hint={t('admin.newCity.boundaryHint')}
        name="source.boundary"
        value={source.boundary}
        onChange={(boundary) => onChange({ ...source, boundary })}
        error={error()}
      />
      <SelectField
        label={t('admin.newCity.level')}
        hint={t('admin.newCity.levelHint')}
        name="source.districtLevel"
        value={source.districtLevel === 0 ? '' : String(source.districtLevel)}
        placeholder={t('admin.newCity.chooseLevel')}
        options={LEVELS.map((level) => ({ value: level, label: level }))}
        onChange={(level) => onChange({ ...source, districtLevel: Number(level) })}
        error={reasons['source.districtLevel'] && t('admin.newCity.levelWrong')}
      />
    </>
  );
}
