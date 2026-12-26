import type { AdminRejectionReason } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Details } from '@msrp/ui';
import { useId } from 'react';
import styles from '../panel.module.css';

export type ReasonAction = 'edit' | 'disable' | 'enable';

export interface ReasonCardProps {
  readonly reason: AdminRejectionReason;
  /** Being enabled, which has no dialog. */
  readonly pending: boolean;
  readonly onAction: (action: ReasonAction) => void;
}

export function ReasonCard({ reason, pending, onAction }: ReasonCardProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const { enabled } = reason;
  const name = reason.name[toLocale(i18n.language)];
  const actions: ReasonAction[] = ['edit', enabled ? 'disable' : 'enable'];
  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>{name}</h2>
      <Details
        items={[
          { term: t('admin.status'), value: t(enabled ? 'admin.enabled' : 'admin.disabled') },
        ]}
      />
      <Actions>
        {actions.map((action) => (
          <Button
            key={action}
            variant="secondary"
            fullName={`${t(`admin.${action}`)}: ${name}`}
            pending={action === 'enable' && pending}
            onClick={() => onAction(action)}
          >
            {t(`admin.${action}`)}
          </Button>
        ))}
      </Actions>
    </article>
  );
}
