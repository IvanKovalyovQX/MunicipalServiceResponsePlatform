import type { AdminDepartment, AdminUnit } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Badge, Button } from '@msrp/ui';
import { useId } from 'react';
import styles from '../panel.module.css';

export interface ThresholdBlockProps {
  readonly department: AdminDepartment;
  /** Its units, one in each district. */
  readonly units: readonly AdminUnit[];
  readonly onChange: (unit: AdminUnit) => void;
}

/** One department: the threshold of its unit in each district. */
export function ThresholdBlock({ department, units, onChange }: ThresholdBlockProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const locale = toLocale(i18n.language);
  const name = department.name[locale];
  // Shown districts by name, then the hidden ones.
  const rows = units.toSorted(
    (a, b) =>
      Number(b.districtActive) - Number(a.districtActive) ||
      a.districtName[locale].localeCompare(b.districtName[locale], locale),
  );
  return (
    <article className={`${styles.card} ${styles.routes}`} aria-labelledby={headingId}>
      <h2 id={headingId}>{name}</h2>
      {rows.length === 0 && <p className={styles.line}>{t('admin.routes.noDistricts')}</p>}
      <ul className={styles.rows}>
        {rows.map((unit) => {
          const district = unit.districtName[locale];
          return (
            <li key={unit.id} className={styles.row}>
              <div className={styles.route}>
                <h3>{district}</h3>
                <div className={styles.marked}>
                  <span>
                    {t('admin.thresholds.value', { percent: unit.overdueThresholdPercent })}
                  </span>
                  {!unit.districtActive && (
                    <Badge tone="neutral" icon="eye">
                      {t('admin.routes.hidden')}
                    </Badge>
                  )}
                </div>
              </div>
              <Button
                variant="secondary"
                fullName={`${t('admin.routes.change')}: ${name}, ${district}`}
                onClick={() => onChange(unit)}
              >
                {t('admin.routes.change')}
              </Button>
            </li>
          );
        })}
      </ul>
    </article>
  );
}
