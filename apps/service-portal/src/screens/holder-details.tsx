import type { StaffAccount } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Details, type DetailsProps } from '@msrp/ui';

type Holder = Pick<StaffAccount, 'email' | 'role' | 'city' | 'units'>;

/** What a request asks for or a staff member has. */
export function HolderDetails({ holder, more }: { holder: Holder; more: DetailsProps['items'] }) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { email, role, city, units } = holder;
  // An executor always has units, so an empty list means that their names could not be loaded.
  const unitNames =
    role === 'EXECUTOR' && units.length === 0
      ? t('portal.field.unitsUnknown')
      : units.map(({ name }) => name[locale]).join('; ');
  return (
    <Details
      items={[
        { term: t('field.email'), value: email },
        { term: t('portal.field.role'), value: t(`portal.roles.${role}`) },
        ...(city ? [{ term: t('portal.field.city'), value: city.name[locale] }] : []),
        ...(unitNames ? [{ term: t('portal.field.units'), value: unitNames }] : []),
        ...more,
      ]}
    />
  );
}
