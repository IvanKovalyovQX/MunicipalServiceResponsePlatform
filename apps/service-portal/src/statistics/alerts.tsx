import type { AnalyticsBreakdown } from '@msrp/contracts';
import { formatShare } from '@msrp/contracts/statistics';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Icon } from '@msrp/ui';
import { useEffect, useRef } from 'react';
import { alertsInOrder } from './alert-order.ts';
import { nameOf } from './breakdown.tsx';
import styles from './statistics.module.css';

/** So many are shown until all are asked for. */
const FIRST = 5;

export interface AlertsProps {
  readonly breakdown: AnalyticsBreakdown;
  readonly isOpen: boolean;
  readonly onShowAll: () => void;
}

/** ANL-05: the units of the whole city that are above their overdue threshold now. */
export function Alerts({ breakdown, isOpen, onShowAll }: AlertsProps) {
  const { t, i18n } = useTranslation();
  const next = useRef<HTMLLIElement>(null);
  const isAsked = useRef(false);
  // The button that was pressed is gone, so the focus goes to the first item it has added.
  useEffect(() => {
    if (isOpen && isAsked.current) next.current?.focus();
    isAsked.current = false;
  }, [isOpen]);
  const locale = toLocale(i18n.language);
  const alerts = alertsInOrder(breakdown, locale);
  if (alerts.length === 0) return null;
  const shown = isOpen ? alerts : alerts.slice(0, FIRST);
  return (
    <section className={styles.alerts}>
      <h2>
        <Icon name="flag" />
        <span>{t('statistics.alert.heading', { count: alerts.length })}</span>
      </h2>
      <ul>
        {shown.map(({ department, district, active, overdue, thresholdPercent }, index) => (
          <li
            key={`${department.id} ${district.id}`}
            {...(index === FIRST && { ref: next, tabIndex: -1 })}
          >
            {t('statistics.alert.item', {
              department: nameOf(t, 'departmentId', department, locale),
              district: nameOf(t, 'districtId', district, locale),
              share: formatShare({ part: overdue, whole: active }, locale),
              percent: thresholdPercent,
            })}
          </li>
        ))}
      </ul>
      {shown.length < alerts.length && (
        <Actions>
          <Button
            variant="secondary"
            onClick={() => {
              isAsked.current = true;
              onShowAll();
            }}
          >
            {t('statistics.alert.showAll')}
          </Button>
        </Actions>
      )}
      <p className={styles.note}>{t('statistics.alert.explanation')}</p>
    </section>
  );
}
