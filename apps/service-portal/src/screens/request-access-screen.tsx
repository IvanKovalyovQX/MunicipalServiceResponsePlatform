import type { StaffRole } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Button, TextField } from '@msrp/ui';
import {
  checkEmail,
  checkName,
  collect,
  fieldText,
  Form,
  Loaded,
  useForm,
  type Loadable,
} from '@msrp/ui/app';
import { PUBLIC_ARTICLE } from '@msrp/ui/help';
import { useId, useState } from 'react';
import { Link } from 'react-router';
import { AssignmentFields } from '../assignment-fields.tsx';
import {
  ASSIGNMENT_FIELDS,
  checkAssignment,
  EMPTY_ASSIGNMENT,
  type Assignment,
} from '../assignment.ts';
import type { CityOption } from '../city-options.ts';
import { PortalPage } from '../portal-page.tsx';
import { reviewUnits, type UnitsByCity } from '../unit-options.ts';

const ROLES: readonly StaffRole[] = ['EXECUTOR', 'CONTROLLER', 'PORTAL_ADMIN', 'PLATFORM_ADMIN'];
const FIELDS = ['name', 'email', ...ASSIGNMENT_FIELDS] as const;

export interface AccessForm {
  readonly name: string;
  readonly email: string;
  readonly role: StaffRole;
  readonly cityId: string;
  readonly unitIds?: string[];
}

export interface RequestAccessScreenProps {
  readonly cities: Loadable<readonly CityOption[]>;
  readonly units: UnitsByCity;
  /** The units of this city are needed. */
  readonly onCity: (cityId: string) => void;
  readonly onSubmit: (form: AccessForm) => Promise<void>;
}

export function RequestAccessScreen(props: RequestAccessScreenProps) {
  const { cities, units, onCity, onSubmit } = props;
  const { t } = useTranslation();
  const form = useForm(FIELDS);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [chosen, setAssignment] = useState<Assignment>(EMPTY_ASSIGNMENT);
  const { value: assignment, canSave } = reviewUnits(chosen, units);
  const [done, setDone] = useState(false);
  const problemId = useId();

  if (done) {
    return (
      <PortalPage card title={t('portal.access.doneTitle')} help={PUBLIC_ARTICLE} focusTitle>
        <p>{t('portal.access.done')}</p>
      </PortalPage>
    );
  }

  const submit = () => {
    const { role, cityId, unitIds } = assignment;
    const reasons = {
      ...collect({ name: checkName(name), email: checkEmail(email) }),
      ...checkAssignment(assignment, true),
    };
    void form.submit(reasons, async () => {
      if (role === '') return;
      await onSubmit({
        name: name.trim(),
        email: email.trim(),
        role,
        cityId,
        ...(role === 'EXECUTOR' ? { unitIds: [...unitIds] } : {}),
      });
      setDone(true);
    });
  };

  return (
    <PortalPage card title={t('portal.access.title')} help={PUBLIC_ARTICLE}>
      <p>{t('portal.access.intro')}</p>
      <Loaded value={cities}>
        {(list) => (
          <Form form={form} onSubmit={submit}>
            <TextField
              label={t('portal.field.name')}
              name="name"
              autoComplete="name"
              value={name}
              onChange={setName}
              error={fieldText(t, 'name', form.reasons.name)}
            />
            <TextField
              label={t('portal.field.workEmail')}
              name="email"
              type="email"
              autoComplete="email"
              value={email}
              onChange={setEmail}
              error={fieldText(t, 'email', form.reasons.email)}
            />
            <AssignmentFields
              value={assignment}
              onChange={(value) => {
                setAssignment(value);
                if (value.cityId !== assignment.cityId) onCity(value.cityId);
              }}
              roles={ROLES}
              cities={list}
              units={units}
              reasons={form.reasons}
              showCity
              problemId={problemId}
            />
            <Button
              type="submit"
              pending={form.pending}
              unavailable={!canSave}
              describedBy={canSave ? undefined : problemId}
            >
              {t('portal.access.submit')}
            </Button>
          </Form>
        )}
      </Loaded>
      <p>
        <Link to="/sign-in">{t('auth.signIn')}</Link>
      </p>
    </PortalPage>
  );
}
