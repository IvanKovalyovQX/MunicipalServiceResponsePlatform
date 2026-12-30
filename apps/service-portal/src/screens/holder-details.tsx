import type { StaffAccount } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Details, type DetailsProps } from '@msrp/ui';
import styles from '../portal.module.css';
import { UnitLines } from '../unit-lines.tsx';

type Holder = Pick<StaffAccount, 'email' | 'role' | 'city' | 'units'>;

/** What a request asks for or a staff member has. */
export function HolderDetails({ holder, more }: { holder: Holder; more: DetailsProps['items'] }) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { email, role, city, units } = holder;
  return (
    <div className={styles.facts}>
      <Details
        items={[
          { term: t('field.email'), value: email },
          { term: t('portal.field.role'), value: t(`portal.roles.${role}`) },
          ...(city ? [{ term: t('portal.field.city'), value: city.name[locale] }] : []),
          ...(units.length > 0
            ? [{ term: t('portal.field.units'), value: <UnitLines units={units} /> }]
            : []),
          ...more,
        ]}
      />
    </div>
  );
}
