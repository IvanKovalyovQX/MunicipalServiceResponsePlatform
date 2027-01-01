import type { StaffRole, StaffUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { CheckboxGroup, SelectField } from '@msrp/ui';
import { fieldText, Loaded, type Reasons } from '@msrp/ui/app';
import type { ReactNode } from 'react';
import type { Assignment, AssignmentField } from './assignment.ts';
import { isCityDisabled, type CityOption } from './city-options.ts';
import { byCityName, useCityText } from './city-text.ts';
import { useUnitText } from './unit-lines.tsx';
import { canSaveUnits, unitOptions, type UnitLine, type UnitsByCity } from './unit-options.ts';

export interface AssignmentFieldsProps {
  readonly value: Assignment;
  readonly onChange: (value: Assignment) => void;
  readonly roles: readonly StaffRole[];
  readonly cities: readonly CityOption[];
  readonly units: UnitsByCity;
  /** Units that the person has or asked for in the chosen city, active or not. */
  readonly own?: readonly StaffUnit[];
  /** Says that an inactive unit cannot be given back. For units that are held already. */
  readonly inactiveHint?: boolean;
  readonly reasons: Reasons<AssignmentField>;
  readonly showCity: boolean;
  /** ID for the text that says why the role cannot be saved now. */
  readonly problemId: string;
}

export function AssignmentFields(props: AssignmentFieldsProps) {
  const { value, onChange, roles, cities, units, reasons, showCity } = props;
  const { own = [], inactiveHint = false, problemId } = props;
  const { t, i18n } = useTranslation();
  const unitText = useUnitText();
  const isDisabled = isCityDisabled(value, cities);
  const locale = toLocale(i18n.language);
  const cityText = useCityText();
  const toOption = (city: CityOption) => ({ value: city.id, label: cityText(city) });

  const unitGroup = (options: readonly UnitLine[], message?: ReactNode) => (
    <CheckboxGroup
      label={t('portal.field.units')}
      hint={
        inactiveHint && options.some(({ inactive }) => inactive)
          ? t('portal.unit.inactiveHint')
          : undefined
      }
      name="unitIds"
      options={options.map((line) => ({ value: line.id, label: unitText(line) }))}
      values={value.unitIds}
      onChange={(unitIds) => onChange({ ...value, unitIds })}
      error={fieldText(t, 'unitIds', reasons.unitIds)}
    >
      {message && <p>{message}</p>}
    </CheckboxGroup>
  );
  const chooseUnits = () => {
    const ofCity = units.get(value.cityId);
    if (!ofCity) return unitGroup([], t('portal.field.unitsNoCity'));
    const isUnknown = !canSaveUnits(value.role, ofCity, own) && ofCity.status !== 'loading';
    const problem = (
      <span id={problemId} role="status">
        {t('portal.field.unitsUnknown')}
      </span>
    );
    // `Loaded` keeps its place in all states, because it holds the focus after "Try again".
    return (
      <>
        {isUnknown && unitGroup([], problem)}
        <Loaded value={ofCity}>
          {(active) => {
            if (isUnknown) return null;
            const options = unitOptions(active, own, locale);
            return unitGroup(
              options,
              options.length === 0 ? t('portal.field.unitsEmpty') : undefined,
            );
          }}
        </Loaded>
      </>
    );
  };

  return (
    <>
      <SelectField
        label={t('portal.field.role')}
        name="role"
        placeholder={t('portal.field.rolePlaceholder')}
        options={roles.map((role) => ({ value: role, label: t(`portal.roles.${role}`) }))}
        value={value.role}
        onChange={(role) => onChange({ ...value, role: role as StaffRole })}
        error={fieldText(t, 'role', reasons.role)}
      />
      {showCity && (
        <SelectField
          label={t('portal.field.city')}
          name="cityId"
          placeholder={t('portal.field.cityPlaceholder')}
          options={cities.toSorted(byCityName(locale)).map(toOption)}
          value={value.cityId}
          // Units belong to one city, so the earlier choice no longer applies.
          onChange={(cityId) => onChange({ ...value, cityId, unitIds: [] })}
          error={fieldText(t, 'cityId', reasons.cityId)}
        />
      )}
      {isDisabled && (
        <p id={problemId} role="status">
          {t('portal.city.noRole')}
        </p>
      )}
      {value.role === 'EXECUTOR' && !isDisabled && chooseUnits()}
    </>
  );
}
