import type { StaffUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { linesOf, type UnitLine } from './unit-options.ts';

/** Writes a unit out. That it is inactive is said in words, not by colour alone (DF-15). */
export function useUnitText(): (unit: UnitLine) => string {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  return ({ name, number, inactive }) => {
    const known =
      name?.[locale] ??
      (number === undefined
        ? t('portal.unit.unknown')
        : t('portal.unit.unknownNumber', { number }));
    return inactive ? t('portal.unit.inactive', { name: known }) : known;
  };
}

/** Every unit of a person or request, or that they could not be loaded. */
export function UnitLines({ units }: { units: readonly StaffUnit[] }) {
  const { t } = useTranslation();
  const text = useUnitText();
  const lines = linesOf(units);
  if (!lines) return t('portal.field.unitsUnknown');
  return (
    <ul>
      {lines.map((line) => (
        <li key={line.id}>{text(line)}</li>
      ))}
    </ul>
  );
}
