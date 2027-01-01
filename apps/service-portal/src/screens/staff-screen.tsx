import type { AdminCity, Locale, StaffAccount, StaffMe } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Actions, Alert, Badge, Button, Dialog, StateMessage } from '@msrp/ui';
import { Form, Loaded, useForm, type Loadable } from '@msrp/ui/app';
import { useId } from 'react';
import { grantableRoles, helpFor } from '../access.ts';
import type { AccountAction } from '../api.ts';
import { AssignmentFields } from '../assignment-fields.tsx';
import { ASSIGNMENT_FIELDS, assignmentOf, checkAssignment, hasCity } from '../assignment.ts';
import { citiesFor, roleBlock, type CityOption } from '../city-options.ts';
import { PortalPage } from '../portal-page.tsx';
import { readyOr } from '../ready-or.ts';
import styles from '../portal.module.css';
import { reviewUnits, type UnitsByCity } from '../unit-options.ts';
import type { StaffDialog } from '../work.tsx';
import { HolderDetails } from './holder-details.tsx';

export interface StaffNotice {
  /** Changes with every message, so that a repeated one is announced again. */
  readonly id: number;
  readonly kind: 'done' | 'conflict' | 'notFound';
  readonly name: string;
}

export interface StaffScreenProps {
  readonly me: StaffMe;
  readonly onLanguage: (locale: Locale) => void;
  readonly staff: Loadable<readonly StaffAccount[]>;
  readonly cities: readonly CityOption[];
  /** Every city, for a platform admin only. */
  readonly closedCities?: Loadable<readonly AdminCity[]> | undefined;
  readonly units: UnitsByCity;
  readonly dialog?: StaffDialog;
  readonly onDialog: (dialog: StaffDialog | undefined) => void;
  readonly notice?: StaffNotice;
  readonly onConfirm: (account: StaffAccount, dialog: StaffDialog) => Promise<void>;
}

export function StaffScreen(props: StaffScreenProps) {
  const { me, onLanguage, staff, cities, units, dialog, onDialog, notice, onConfirm } = props;
  const { closedCities } = props;
  const { t } = useTranslation();
  return (
    <PortalPage
      me={me}
      onLanguage={onLanguage}
      help={helpFor(me.role, '/staff')}
      title={t('portal.staff.title')}
      broad
    >
      {notice && (
        <Alert key={notice.id} kind={notice.kind === 'done' ? 'success' : 'error'} takeFocus>
          {t(`portal.staff.${notice.kind}`, { name: notice.name })}
        </Alert>
      )}
      <Loaded value={staff}>
        {(list) => {
          const chosen = dialog && list.find(({ id }) => id === dialog.id);
          return (
            <>
              {list.length === 0 && <StateMessage kind="empty" text={t('portal.staff.empty')} />}
              <ul className={styles.cards}>
                {list.map((account) => (
                  <li key={account.id}>
                    <StaffCard account={account} own={account.id === me.id} onDialog={onDialog} />
                  </li>
                ))}
              </ul>
              {chosen && dialog.action === 'role' && (
                <RoleDialog
                  me={me}
                  account={chosen}
                  dialog={dialog}
                  onDialog={onDialog}
                  cities={citiesFor(me, cities, chosen, readyOr(closedCities, []))}
                  closedCities={closedCities}
                  units={units}
                  onConfirm={(confirmed) => onConfirm(chosen, confirmed)}
                />
              )}
              {chosen && dialog.action !== 'role' && (
                <ConfirmDialog
                  action={dialog.action}
                  name={chosen.name}
                  onClose={() => onDialog(undefined)}
                  onConfirm={() => onConfirm(chosen, dialog)}
                />
              )}
            </>
          );
        }}
      </Loaded>
    </PortalPage>
  );
}

interface StaffCardProps {
  readonly account: StaffAccount;
  readonly own: boolean;
  readonly onDialog: StaffScreenProps['onDialog'];
}

function StaffCard({ account, own, onDialog }: StaffCardProps) {
  const { t } = useTranslation();
  const headingId = useId();
  const { id, name, status, twoFactorEnabled } = account;
  const blocked = status === 'BLOCKED';
  const button = (label: string, dialog: StaffDialog) => (
    <Button variant="secondary" describedBy={headingId} onClick={() => onDialog(dialog)}>
      {label}
    </Button>
  );
  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>{name}</h2>
      <Badge tone={blocked ? 'rejected' : 'resolved'} icon={blocked ? 'cross' : 'check'}>
        {blocked ? t('portal.staff.blocked') : t('portal.staff.active')}
      </Badge>
      <HolderDetails
        holder={account}
        more={[
          {
            term: t('portal.staff.twoFactor'),
            value: twoFactorEnabled
              ? t('portal.staff.twoFactorOn')
              : t('portal.staff.twoFactorOff'),
          },
        ]}
      />
      {/* Nobody can act on their own account (D-04). */}
      {own ? (
        <p>{t('portal.staff.self')}</p>
      ) : (
        <Actions>
          {blocked
            ? button(t('portal.staff.unblock'), { id, action: 'unblock' })
            : button(t('portal.staff.block'), { id, action: 'block' })}
          {button(t('portal.staff.changeRole'), {
            id,
            action: 'role',
            assignment: assignmentOf(account),
          })}
          {button(t('portal.staff.resetTwoFactor'), { id, action: '2fa-reset' })}
        </Actions>
      )}
    </article>
  );
}

const CONFIRM = {
  block: { title: 'blockTitle', text: 'blockText', button: 'block' },
  unblock: { title: 'unblockTitle', text: 'unblockText', button: 'unblock' },
  '2fa-reset': { title: 'resetTitle', text: 'resetText', button: 'resetTwoFactor' },
} as const satisfies Record<AccountAction, object>;

interface ConfirmDialogProps {
  readonly action: AccountAction;
  readonly name: string;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}

function ConfirmDialog({ action, name, onClose, onConfirm }: ConfirmDialogProps) {
  const { t } = useTranslation();
  const form = useForm<never>([]);
  const { title, text, button } = CONFIRM[action];
  return (
    <Dialog title={t(`portal.staff.${title}`)} onClose={onClose}>
      <p>{t(`portal.staff.${text}`, { name })}</p>
      <Form form={form} onSubmit={() => void form.submit({}, onConfirm)}>
        <Actions>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            variant={action === 'unblock' ? 'primary' : 'danger'}
            pending={form.pending}
          >
            {t(`portal.staff.${button}`)}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}

type RoleDraft = Extract<StaffDialog, { action: 'role' }>;

interface RoleDialogProps {
  readonly me: StaffMe;
  readonly account: StaffAccount;
  readonly dialog: RoleDraft;
  readonly onDialog: StaffScreenProps['onDialog'];
  readonly cities: readonly CityOption[];
  readonly closedCities: StaffScreenProps['closedCities'];
  readonly units: UnitsByCity;
  readonly onConfirm: (dialog: RoleDraft) => Promise<void>;
}

function RoleDialog(props: RoleDialogProps) {
  const { me, account, dialog, onDialog, cities, closedCities, units, onConfirm } = props;
  const { t } = useTranslation();
  const form = useForm(ASSIGNMENT_FIELDS);
  const { value: assignment, own, ...reviewed } = reviewUnits(dialog.assignment, units, account);
  const block = roleBlock(me, assignment, cities);
  const canSave = reviewed.canSave && !block;
  const showCity = hasCity(assignment.role);
  const problemId = useId();
  const close = () => onDialog(undefined);
  return (
    <Dialog title={t('portal.staff.changeRoleTitle')} onClose={close}>
      <p>{t('portal.staff.changeRoleText', { name: account.name })}</p>
      <Form
        form={form}
        onSubmit={() =>
          void form.submit(checkAssignment(assignment, showCity), () =>
            onConfirm({ ...dialog, assignment }),
          )
        }
      >
        <AssignmentFields
          value={assignment}
          onChange={(value) => onDialog({ ...dialog, assignment: value })}
          roles={grantableRoles(me.role)}
          cities={cities}
          closedCities={closedCities}
          block={block}
          units={units}
          own={own}
          inactiveHint
          reasons={form.reasons}
          showCity={showCity}
          problemId={problemId}
        />
        <Actions>
          <Button variant="secondary" onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            pending={form.pending}
            unavailable={!canSave}
            describedBy={canSave ? undefined : problemId}
          >
            {t('portal.staff.saveRole')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
