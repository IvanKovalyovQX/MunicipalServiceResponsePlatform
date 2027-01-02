import type { CityBoundaryPublication } from '@msrp/contracts';
import { toLocale, useTranslation, type TFunction } from '@msrp/i18n';
import { Actions, Button, Checkbox, Dialog, NoticePlace } from '@msrp/ui';
import { Form, useForm } from '@msrp/ui/app';
import { useState } from 'react';
import type { Asked } from '../boundary-publication.ts';

type Publication = NonNullable<CityBoundaryPublication['publication']>;
const KIND = { FAILED: 'error', PUBLISHED: 'success' } as const;
type TimeOf = (time: string) => string;

function textOf(t: TFunction, publication: Publication, timeOf: TimeOf): string {
  const { state, waitingForImport, failureCode = 'INTERNAL', publishedAt } = publication;
  if (state === 'CONFIRMED') return t('admin.boundary.publish.waiting');
  if (state === 'PUBLISHING') {
    return t(`admin.boundary.publish.${waitingForImport ? 'otherImport' : 'running'}`);
  }
  if (state === 'FAILED') return t(`admin.boundary.publish.failed.${failureCode}`);
  return t('admin.boundary.publish.done', { time: publishedAt ? timeOf(publishedAt) : '' });
}

/** ADM-11: what happens with the last publication of borders. Its place is always on the page. */
export function PublicationState(props: {
  readonly publication: Publication | undefined;
  /** In the time zone of the city. */
  readonly timeOf: TimeOf;
}) {
  const { publication, timeOf } = props;
  const { t } = useTranslation();
  return (
    <>
      <NoticePlace
        // One place for every state: a change is read out, and a reading without one is not.
        notice={
          publication && {
            ...{ id: 0, kind: KIND[publication.state as keyof typeof KIND] ?? 'info' },
            children: textOf(t, publication, timeOf),
          }
        }
      />
      {publication && (
        <p>{t(`admin.boundary.publish.${publication.confirmedByMe ? 'byMe' : 'byOther'}`)}</p>
      )}
      {(publication?.notDrawn ?? 0) > 0 && (
        <p>{t('admin.mapUpdate.notDrawn', { count: publication!.notDrawn! })}</p>
      )}
    </>
  );
}

const FIELDS = ['newProblems'] as const;
export interface PublishBordersDialogProps {
  readonly asked: Asked;
  readonly cityName: string;
  readonly timeOf: TimeOf;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}

/** ADM-11: the last question before residents get other borders. */
export function PublishBordersDialog(props: PublishBordersDialogProps) {
  const { asked, cityName, timeOf, onClose, onConfirm } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const form = useForm(FIELDS);
  const [isTicked, setTicked] = useState(false);
  const { city, draft, moved, openComplaints, reportWaits, wanted, noLongerFollow } = asked;
  const mustTick = wanted.newProblems > 0;
  const close = () => {
    if (!form.pending) onClose();
  };
  const submit = () =>
    void form.submit(mustTick && !isTicked ? { newProblems: 'REQUIRED' } : {}, onConfirm);
  return (
    <Dialog title={t('admin.boundary.publish.title')} onClose={close}>
      <p>
        {t(`admin.boundary.publish.${draft.savedByMe ? 'textMine' : 'textOther'}`, {
          ...{ city: cityName, time: timeOf(draft.savedAt) },
        })}
      </p>
      <p>{t('admin.boundary.publish.moved', { count: moved })}</p>
      <p>{t('admin.boundary.publish.complaints', { count: openComplaints })}</p>
      <p>{t('admin.boundary.publish.final')}</p>
      {!city.enabled && (
        <p>{t(`admin.boundary.publish.${city.awaitsOpening ? 'notOpen' : 'disabled'}`)}</p>
      )}
      {reportWaits && <p>{t('admin.boundary.publish.reportWaits')}</p>}
      {noLongerFollow.length > 0 && (
        <p>
          {t('admin.boundary.follow.endsRequest', {
            districts: noLongerFollow.map((name) => name[locale]).join(', '),
          })}
        </p>
      )}
      <Form form={form} onSubmit={submit}>
        {mustTick && (
          <Checkbox
            name="newProblems"
            label={t('admin.boundary.publish.tick', { count: wanted.newProblems })}
            checked={isTicked}
            onChange={setTicked}
            error={form.reasons.newProblems && t('admin.boundary.publish.tickMissing')}
          />
        )}
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" variant="danger" pending={form.pending}>
            {t('admin.boundary.publish.confirm')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
