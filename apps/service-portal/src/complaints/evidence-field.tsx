import type { MediaKind, StaffComplaint, StaffMe, UnattachedMedia } from '@msrp/contracts';
import { useTranslation } from '@msrp/i18n';
import { Announcement } from '@msrp/ui';
import { toLoadable, type Loadable } from '@msrp/ui/app';
import { EarlierFiles, FilesField, type DraftFile, type DraftFiles } from '@msrp/ui/complaints';
import { ApiError } from '@msrp/ui/http';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { filesIn, useWork } from '../work.tsx';
import styles from './complaints.module.css';
import { keys, type ComplaintsPort } from './port.ts';

export interface EvidenceFieldProps {
  readonly me: StaffMe;
  readonly port: ComplaintsPort;
  readonly card: StaffComplaint;
  readonly files: readonly DraftFile[];
  readonly store: DraftFiles;
  readonly error?: string;
}

/** Photos and videos that prove the work (LIF-05), and own files that were uploaded before. */
export function EvidenceField({ me, port, card, files, store, error }: EvidenceFieldProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const place = useRef<HTMLDivElement>(null);
  const [removals, setRemovals] = useState(0);
  // Without them, as in a city that is switched off, the server decides.
  const limits = useQuery({
    queryKey: keys.limits(card.cityId),
    staleTime: 0,
    queryFn: ({ signal }) => port.getLimits(card.cityId, signal),
  }).data;
  const mediaKey = keys.media(me.id);
  const earlier: Loadable<readonly UnattachedMedia[]> = toLoadable(
    useQuery({
      queryKey: mediaKey,
      staleTime: 0,
      queryFn: ({ signal }) => port.listMedia(signal),
    }),
  );
  // Also those of other complaints: removing one here would break the closing there.
  const used = filesIn(useWork().work(me.id));
  const unused: typeof earlier =
    earlier.status === 'ready'
      ? {
          status: 'ready',
          data: earlier.data.filter(({ id }) => !used.has(id) && !store.isDeleted(id)),
        }
      : earlier;
  const left = unused.status === 'ready' ? unused.data.length : 0;
  const before = useRef(left);
  useEffect(() => {
    // The section goes away with its last file, and with it what had the focus.
    if (left < before.current && document.activeElement === document.body) place.current?.focus();
    before.current = left;
  }, [left]);

  const room = (kind: MediaKind, most: number | undefined) =>
    (most ?? Infinity) - files.filter((file) => file.kind === kind).length;
  /** It is deleted on the server, so it must not be offered again. */
  const forget = (id: string) => {
    queryClient.setQueryData<UnattachedMedia[]>(mediaKey, (items) =>
      items?.filter((item) => item.id !== id),
    );
  };
  return (
    <div ref={place} tabIndex={-1} className={styles.block}>
      <FilesField
        staysInList
        label={t('queue.label.evidence')}
        files={files}
        limits={limits}
        error={error}
        onAdd={(added) => store.add(added)}
        onRemove={(key) => {
          const id = files.find((file) => file.key === key)?.id;
          store.remove(key);
          if (id) forget(id);
          setRemovals((count) => count + 1);
        }}
        onRetry={(key) => store.retry(key)}
        onCheckAgain={(key) => store.checkAgain(key)}
      />
      <EarlierFiles
        value={unused}
        cityId={card.cityId}
        timeZone={card.timeZone}
        room={{ PHOTO: room('PHOTO', limits?.maxPhotos), VIDEO: room('VIDEO', limits?.maxVideos) }}
        onAdd={(item) => store.addEarlier(item)}
        onRemove={async ({ id }) => {
          await port.deleteMedia(id).catch((failure: unknown) => {
            // Already gone, which is what was asked for.
            if (!(failure instanceof ApiError && failure.status === 404)) throw failure;
          });
          store.noteDeleted(id);
          forget(id);
          setRemovals((count) => count + 1);
        }}
      />
      <Announcement>
        {removals > 0 && <span key={removals}>{t('queue.fileRemoved')}</span>}
      </Announcement>
    </div>
  );
}
