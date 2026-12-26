import type { AdminCategory, AdminDepartment } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Details } from '@msrp/ui';
import { useId } from 'react';
import styles from '../panel.module.css';

export type DepartmentAction = 'edit' | 'delete';

export interface DepartmentCardProps {
  readonly department: AdminDepartment;
  /** Those that have it as their main department. */
  readonly categories: readonly AdminCategory[];
  readonly onAction: (action: DepartmentAction) => void;
}

export function DepartmentCard({ department, categories, onAction }: DepartmentCardProps) {
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const locale = toLocale(i18n.language);
  const name = department.name[locale];
  const nameOf = (category: AdminCategory) =>
    category.enabled
      ? category.name[locale]
      : t('admin.departments.disabledCategory', { name: category.name[locale] });
  const list =
    categories.length === 0 ? (
      t('admin.departments.noCategories')
    ) : (
      <ul className={styles.names}>
        {categories.map((category) => (
          <li key={category.id}>{nameOf(category)}</li>
        ))}
      </ul>
    );
  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>{name}</h2>
      <Details items={[{ term: t('admin.departments.categoriesLink'), value: list }]} />
      <Actions>
        {(['edit', 'delete'] as const).map((action) => (
          <Button
            key={action}
            variant="secondary"
            fullName={`${t(`admin.${action}`)}: ${name}`}
            onClick={() => onAction(action)}
          >
            {t(`admin.${action}`)}
          </Button>
        ))}
      </Actions>
    </article>
  );
}
