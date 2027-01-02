import type { LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Button } from '@msrp/ui';
import { formatDay } from '@msrp/ui/dates';
import { useEffect, useRef } from 'react';
import type { AskedFollow, FollowEntry } from '../boundary-follow.ts';
import { goToHeading } from '../go-to-heading.ts';
import { ConfirmDialog } from './confirm-dialog.tsx';

/** ADM-02, ADM-04: that the district is edited, and why it cannot be given back now. */
export function FollowText({ isWaiting, why }: FollowEntry) {
  const { t } = useTranslation();
  return (
    <>
      <p>{t(`admin.boundary.follow.${isWaiting ? 'waiting' : 'edited'}`)}</p>
      {why && <p>{t(`admin.boundary.follow.${why}`)}</p>}
    </>
  );
}

export const FOLLOW_LABEL = { follow: 'action', withdraw: 'withdraw' } as const;
interface FollowButtonProps {
  readonly districtId: string;
  readonly name: string;
  readonly action: FollowEntry['action'];
  readonly onPress: () => void;
}
/** Its place stays when the button goes, and sends the focus to the heading. */
export function FollowButton({ districtId, name, action, onPress }: FollowButtonProps) {
  const { t } = useTranslation();
  const hasFocus = useRef(false);
  useEffect(() => {
    if (!hasFocus.current || document.activeElement !== document.body) return;
    hasFocus.current = false;
    goToHeading();
  }, [action]);
  const label = action && t(`admin.boundary.follow.${FOLLOW_LABEL[action]}`);
  return (
    // `useFocusBack` finds the button that opened the window here.
    <div
      data-actions={districtId}
      onFocus={() => (hasFocus.current = true)}
      onBlur={() => (hasFocus.current = false)}
    >
      {label && (
        <Button key={action} variant="secondary" fullName={`${label}: ${name}`} onClick={onPress}>
          {label}
        </Button>
      )}
    </div>
  );
}

export interface FollowDialogProps {
  readonly asked: AskedFollow;
  readonly onClose: () => void;
  readonly onConfirm: () => Promise<void>;
}
/** ADM-04: what happens to the district, and when. */
export function FollowDialog({ asked, onClose, onConfirm }: FollowDialogProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { name, neighbours, osmGone, reportWaits, timeZone } = asked;
  const namesOf = (list: readonly LocalizedText[]) => list.map((it) => it[locale]).join(', ');
  return (
    <ConfirmDialog
      title={t('admin.boundary.follow.title')}
      text={t('admin.boundary.follow.text', { district: name[locale] })}
      note={t('admin.boundary.follow.back')}
      confirm={t('admin.boundary.follow.confirm')}
      {...{ onClose, onConfirm }}
    >
      {neighbours.length > 0 && (
        <p>{t('admin.boundary.follow.neighbours', { districts: namesOf(neighbours) })}</p>
      )}
      {osmGone && (
        <p>
          {osmGone.dataDate
            ? t('admin.boundary.follow.gone', {
                date: formatDay(osmGone.dataDate, timeZone, locale),
              })
            : t('admin.boundary.follow.goneUndated')}
        </p>
      )}
      {reportWaits && <p>{t('admin.boundary.follow.reportWaits')}</p>}
    </ConfirmDialog>
  );
}
