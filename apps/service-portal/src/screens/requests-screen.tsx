import type { AccessRequest, AdminCity, City, Locale, StaffMe } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Dialog, StateMessage, TextField } from '@msrp/ui';
import { collect, fieldText, Form, Loaded, useForm, type Loadable } from '@msrp/ui/app';
import { useId } from 'react';
import { grantableRoles, helpFor } from '../access.ts';
import { AssignmentFields } from '../assignment-fields.tsx';
import {
  ASSIGNMENT_FIELDS,
  assignmentOf,
  checkAssignment,
  hasCity,
  type Assignment,
} from '../assignment.ts';
import { citiesFor, roleBlock } from '../city-options.ts';
import { PortalPage } from '../portal-page.tsx';
import { readyOr } from '../ready-or.ts';
import styles from '../portal.module.css';
import { reviewUnits, type UnitsByCity } from '../unit-options.ts';
import type { RequestDraft } from '../work.tsx';
import { HolderDetails } from './holder-details.tsx';

export interface RequestsNotice {
  /** Changes with every message, so that a repeated one is announced again. */
  readonly id: number;
  readonly kind: 'approved' | 'rejected' | 'conflict';
  readonly name: string;
}

export interface RequestsScreenProps {
  readonly me: StaffMe;
  readonly onLanguage: (locale: Locale) => void;
  readonly requests: Loadable<readonly AccessRequest[]>;
  readonly cities: readonly City[];
  /** Every city, for a platform admin only. */
  readonly closedCities?: Loadable<readonly AdminCity[]> | undefined;
  readonly units: UnitsByCity;
  readonly drafts: Readonly<Record<string, RequestDraft>>;
  readonly onDraft: (id: string, draft: RequestDraft) => void;
  readonly notice?: RequestsNotice;
  readonly onApprove: (request: AccessRequest, assignment: Assignment) => Promise<void>;
  readonly onReject: (request: AccessRequest, reason: string) => Promise<void>;
}

export const newDraft = (request: AccessRequest): RequestDraft => ({
  open: false,
  assignment: assignmentOf(request),
  rejecting: false,
  reason: '',
});

export function RequestsScreen(props: RequestsScreenProps) {
  const { me, onLanguage, requests, notice, drafts, onDraft, ...card } = props;
  const { t } = useTranslation();
  return (
    <PortalPage
      me={me}
      onLanguage={onLanguage}
      help={helpFor(me.role, '/requests')}
      title={t('portal.requests.title')}
      broad
    >
      {notice && (
        <Alert key={notice.id} kind={notice.kind === 'conflict' ? 'error' : 'success'} takeFocus>
          {t(`portal.requests.${notice.kind}`, { name: notice.name })}
        </Alert>
      )}
      <Loaded value={requests}>
        {(list) =>
          list.length === 0 ? (
            <StateMessage kind="empty" text={t('portal.requests.empty')} />
          ) : (
            <ul className={styles.cards}>
              {list.map((request) => (
                <li key={request.id}>
                  <RequestCard
                    {...card}
                    me={me}
                    request={request}
                    draft={drafts[request.id] ?? newDraft(request)}
                    onDraft={(draft) => onDraft(request.id, draft)}
                  />
                </li>
              ))}
            </ul>
          )
        }
      </Loaded>
    </PortalPage>
  );
}

type RequestCardProps = Pick<
  RequestsScreenProps,
  'me' | 'cities' | 'closedCities' | 'units' | 'onApprove' | 'onReject'
> & {
  readonly request: AccessRequest;
  readonly draft: RequestDraft;
  readonly onDraft: (draft: RequestDraft) => void;
};

function RequestCard(props: RequestCardProps) {
  const { me, cities, closedCities, units, onApprove, onReject, request, draft, onDraft } = props;
  const { t, i18n } = useTranslation();
  const headingId = useId();
  const form = useForm(ASSIGNMENT_FIELDS);
  const { value: assignment, own, ...reviewed } = reviewUnits(draft.assignment, units, request);
  const showCity = hasCity(assignment.role);
  const problemId = useId();
  const cityChoice = citiesFor(me, cities, request, readyOr(closedCities, []));
  const block = roleBlock(me, assignment, cityChoice);
  const canSave = reviewed.canSave && !block;
  // The browser's own zone only while nobody can say where the city is.
  const zoneOf = () => cities.find(({ id }) => id === request.city?.id)?.timezone;
  const requestedAt = new Intl.DateTimeFormat(toLocale(i18n.language), {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: request.city?.timezone ?? zoneOf(),
  }).format(new Date(request.createdAt));

  return (
    <article className={styles.card} aria-labelledby={headingId}>
      <h2 id={headingId}>{request.name}</h2>
      <HolderDetails
        holder={request}
        more={[{ term: t('portal.field.requestedAt'), value: requestedAt }]}
      />
      <Actions>
        <Button
          variant="secondary"
          expanded={draft.open}
          describedBy={headingId}
          onClick={() => onDraft({ ...draft, open: !draft.open })}
        >
          {draft.open ? t('portal.requests.collapse') : t('portal.requests.review')}
        </Button>
      </Actions>
      {draft.open && (
        <div className={styles.review}>
          <Form
            form={form}
            onSubmit={() =>
              void form.submit(checkAssignment(assignment, showCity), () =>
                onApprove(request, assignment),
              )
            }
          >
            <AssignmentFields
              value={assignment}
              onChange={(value) => onDraft({ ...draft, assignment: value })}
              roles={grantableRoles(me.role)}
              cities={cityChoice}
              closedCities={closedCities}
              block={block}
              units={units}
              own={own}
              reasons={form.reasons}
              showCity={showCity}
              problemId={problemId}
            />
            <Actions>
              <Button
                type="submit"
                pending={form.pending}
                unavailable={!canSave}
                describedBy={canSave ? headingId : `${headingId} ${problemId}`}
              >
                {t('portal.requests.approve')}
              </Button>
              <Button
                variant="danger"
                // An answer on its way decides the request already.
                unavailable={form.pending}
                describedBy={headingId}
                onClick={() => onDraft({ ...draft, rejecting: true })}
              >
                {t('portal.requests.reject')}
              </Button>
            </Actions>
          </Form>
        </div>
      )}
      {draft.open && draft.rejecting && (
        <RejectDialog
          name={request.name}
          reason={draft.reason}
          onReason={(reason) => onDraft({ ...draft, reason })}
          onClose={() => onDraft({ ...draft, rejecting: false })}
          onReject={() => onReject(request, draft.reason.trim())}
        />
      )}
    </article>
  );
}

const REASON_FIELDS = ['reason'] as const;

interface RejectDialogProps {
  readonly name: string;
  readonly reason: string;
  readonly onReason: (reason: string) => void;
  readonly onClose: () => void;
  readonly onReject: () => Promise<void>;
}

function RejectDialog({ name, reason, onReason, onClose, onReject }: RejectDialogProps) {
  const { t } = useTranslation();
  const form = useForm(REASON_FIELDS);
  const tooLong = [...reason.trim()].length > 500;
  return (
    <Dialog title={t('portal.requests.rejectTitle')} onClose={onClose}>
      <p>{t('portal.requests.rejectText', { name })}</p>
      <Form
        form={form}
        onSubmit={() =>
          void form.submit(collect({ reason: tooLong ? 'TOO_LONG' : undefined }), onReject)
        }
      >
        <TextField
          label={t('portal.requests.reason')}
          hint={t('portal.requests.reasonHint')}
          name="reason"
          multiline
          optional
          value={reason}
          onChange={onReason}
          error={fieldText(t, 'reason', form.reasons.reason)}
        />
        <Actions>
          <Button variant="secondary" onClick={onClose}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {t('portal.requests.reject')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
