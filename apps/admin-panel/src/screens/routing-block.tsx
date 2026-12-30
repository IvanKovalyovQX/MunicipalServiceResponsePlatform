import type { AdminCategoryRouting, AdminRoutingRule } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Badge, Button, type BadgeProps } from '@msrp/ui';
import { useId } from 'react';
import styles from '../panel.module.css';
import { inOrder, marksOf } from '../route-state.ts';

/** Only a route that is missing needs somebody to act. */
const MARKS = {
  missing: { tone: 'rejected', icon: 'cross' },
  hidden: { tone: 'neutral', icon: 'eye' },
  differs: { tone: 'neutral', icon: 'people' },
} as const satisfies Record<string, Pick<BadgeProps, 'tone' | 'icon'>>;

export interface RoutingBlockProps {
  /** With the rows to show. */
  readonly category: AdminCategoryRouting;
  /** The name of its main department. Absent when it has just been deleted. */
  readonly department?: string;
  readonly onChange: (rule: AdminRoutingRule) => void;
}

/** One category: where its complaints go in each district. */
export function RoutingBlock({ category, department, onChange }: RoutingBlockProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const locale = toLocale(i18n.language);
  const name = category.name[locale];
  const unitText = ({ district, unit }: AdminRoutingRule) => {
    if (!unit) return t('admin.routes.noUnit');
    const served = unit.departmentName[locale];
    return unit.districtId === district.id
      ? served
      : t('admin.routes.otherDistrict', {
          ...{ department: served, district: unit.districtName[locale] },
        });
  };
  return (
    <article className={`${styles.card} ${styles.routes}`} aria-labelledby={headingId}>
      <div className={styles.marked}>
        <h2 id={headingId}>{name}</h2>
        {!category.enabled && (
          <Badge tone="neutral" icon="cross">
            {t('admin.disabled')}
          </Badge>
        )}
      </div>
      {department !== undefined && (
        <p className={styles.line}>
          {t('admin.department')}: {department}
        </p>
      )}
      {category.rules.length === 0 && (
        <p className={styles.line}>{t('admin.routes.noDistricts')}</p>
      )}
      <ul className={styles.rows}>
        {inOrder(category.rules, locale).map((rule) => {
          const district = rule.district.name[locale];
          return (
            <li key={rule.district.id} className={styles.row}>
              <div className={styles.route}>
                <h3>{district}</h3>
                <div className={styles.marked}>
                  <span>{unitText(rule)}</span>
                  {marksOf(category, rule).map((mark) => (
                    <Badge key={mark} {...MARKS[mark]}>
                      {t(`admin.routes.${mark}`)}
                    </Badge>
                  ))}
                </div>
              </div>
              <Button
                variant="secondary"
                fullName={`${t('admin.routes.change')}: ${name}, ${district}`}
                onClick={() => onChange(rule)}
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
