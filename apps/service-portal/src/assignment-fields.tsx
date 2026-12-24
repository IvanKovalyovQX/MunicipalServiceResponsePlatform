import type { LocalizedText, StaffRole, Unit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { CheckboxGroup, SelectField } from '@msrp/ui';
import { fieldText, Loaded, type Loadable, type Reasons } from '@msrp/ui/app';
import type { Assignment, AssignmentField } from './assignment.ts';

export interface CityOption {
  readonly id: string;
  readonly name: LocalizedText;
}

export type UnitsByCity = ReadonlyMap<string, Loadable<readonly Unit[]>>;

export interface AssignmentFieldsProps {
  readonly value: Assignment;
  readonly onChange: (value: Assignment) => void;
  readonly roles: readonly StaffRole[];
  readonly cities: readonly CityOption[];
  readonly units: UnitsByCity;
  readonly reasons: Reasons<AssignmentField>;
  readonly showCity: boolean;
}

export function AssignmentFields(props: AssignmentFieldsProps) {
  const { value, onChange, roles, cities, units, reasons, showCity } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const byName = (a: { name: LocalizedText }, b: { name: LocalizedText }) =>
    a.name[locale].localeCompare(b.name[locale], locale);
  const toOption = ({ id, name }: CityOption) => ({ value: id, label: name[locale] });

  const unitGroup = (list: readonly Unit[], message?: string) => (
    <CheckboxGroup
      label={t('portal.field.units')}
      name="unitIds"
      options={list.toSorted(byName).map(toOption)}
      values={value.unitIds}
      onChange={(unitIds) => onChange({ ...value, unitIds })}
      error={fieldText(t, 'unitIds', reasons.unitIds)}
    >
      {message && <p>{message}</p>}
    </CheckboxGroup>
  );
  const unitsOfCity = units.get(value.cityId);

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
          options={cities.toSorted(byName).map(toOption)}
          value={value.cityId}
          // Units belong to one city, so the earlier choice no longer applies.
          onChange={(cityId) => onChange({ ...value, cityId, unitIds: [] })}
          error={fieldText(t, 'cityId', reasons.cityId)}
        />
      )}
      {value.role === 'EXECUTOR' &&
        (unitsOfCity ? (
          <Loaded value={unitsOfCity}>
            {(list) =>
              unitGroup(list, list.length === 0 ? t('portal.field.unitsEmpty') : undefined)
            }
          </Loaded>
        ) : (
          unitGroup([], t('portal.field.unitsNoCity'))
        ))}
    </>
  );
}
