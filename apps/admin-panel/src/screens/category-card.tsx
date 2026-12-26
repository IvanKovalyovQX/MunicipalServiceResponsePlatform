import type { AdminCategory, AdminDepartment } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Details } from '@msrp/ui';
import { useId } from 'react';
import styles from '../panel.module.css';

export type CategoryAction = 'edit' | 'disable' | 'enable' | 'delete';

export interface CategoryCardProps {
  readonly category: AdminCategory;
  /** Absent while it is not known. */
  readonly department?: AdminDepartment;
  /** Being enabled, which has no dialog. */
  readonly pending: boolean;
  readonly onAction: (action: CategoryAction) => void;
}

export function CategoryCard({ category, department, pending, onAction }: CategoryCardProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const locale = toLocale(i18n.language);
  const { enabled } = category;
  const name = category.name[locale];
  const actions: CategoryAction[] = enabled ? ['edit', 'disable'] : ['edit', 'enable', 'delete'];
  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>{name}</h2>
      <Details
        items={[
          { term: t('admin.examples'), value: category.examples[locale] },
          ...(department ? [{ term: t('admin.department'), value: department.name[locale] }] : []),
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
