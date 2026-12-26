import type { AdminDepartment } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { NameForm, type NameFormProps } from './name-form.tsx';

export interface DepartmentFormProps extends Pick<NameFormProps, 'onClose' | 'onSave'> {
  /** Absent for a new one. */
  readonly department?: AdminDepartment;
}

export function DepartmentForm({ department, ...actions }: DepartmentFormProps) {
  const { t } = useTranslation();
  return (
    <NameForm
      title={t(department ? 'admin.departments.editTitle' : 'admin.departments.newTitle')}
      note={department && t('admin.departments.newName')}
      reused={t('admin.departments.reused')}
      name={department?.name}
      {...actions}
    />
  );
}
