import type { BoundaryDraft, OutlinedDistrict } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryEditing, BoundaryMapProps } from '@msrp/map';
import { Announcement, StatusPlace } from '@msrp/ui';
import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
} from 'react';
import styles from '../boundary.module.css';
import { goToHeading } from '../go-to-heading.ts';
import type { ShownChanges } from '../boundary-changes.ts';
import type { MayPublish } from '../boundary-publication.ts';
import { BoundaryChangesSection } from './boundary-changes.tsx';
import {
  BoundaryDistricts,
  BoundaryProblems,
  useNameOf,
  type DistrictsProps,
  type WantedPlace,
} from './boundary-lists.tsx';

export interface BoundaryViewProps extends Pick<DistrictsProps, 'followOf' | 'onFollow'> {
  readonly data: BoundaryDraft;
  /** The changed districts as they are on this page, saved or not. */
  readonly draft: readonly OutlinedDistrict[];
  /** The overlaps and gaps are those of the last save. */
  readonly isUnsaved: boolean;
  readonly editing: BoundaryEditing | undefined;
  /** What changes the borders. Without a map it has to do without it. */
  readonly controls: (canvas: {
    readonly hasCanvas: boolean;
    readonly onShow: ((place: WantedPlace) => void) | undefined;
  }) => ReactNode;
  /** Replaced in stories by one that shows what it is given. */
  readonly map: ComponentType<BoundaryMapProps>;
  /** What is known about the draft, and what can be done with it. */
  readonly children: ReactNode;
  /** Nothing without a saved draft on the districts of now. */
  readonly changes: ShownChanges | undefined;
  readonly mayPublish: MayPublish;
  readonly onPublish: () => void;
  readonly checking: boolean;
  readonly onCheck: () => void;
}

/** Always the same, so that the map does not draw it again. */
const NONE: readonly never[] = [];

/** The map with its legend, and everything that it shows in words. */
export function BoundaryView(props: BoundaryViewProps) {
  const { data, draft, isUnsaved, map, editing, controls, children, changes, checking, onCheck } =
    props;
  const { mayPublish, onPublish, followOf, onFollow } = props;
  const { t } = useTranslation();
  const nameOf = useNameOf();
  const [hasCanvas, setCanvas] = useState(true);
  const [shown, setShown] = useState<{ id: number; of: object; place: WantedPlace }>();
  const [mapPlace, setMapPlace] = useState<HTMLDivElement | null>(null);
  const problems = useRef<HTMLHeadingElement>(null);
  const counted = changes?.now.kind === 'known' ? changes.now.answer : undefined;
  // A place belongs to the answer that it came with.
  const isThere = shown !== undefined && (shown.of === data || shown.of === counted);
  const place = isThere ? shown.place : null;
  const showOf = (of: object) => (next: WantedPlace) => {
    setShown((last) => ({ id: (last?.id ?? 0) + 1, of, place: next }));
    mapPlace?.scrollIntoView({ block: 'nearest' });
  };
  const hasAsked = useRef(false);
  const check = () => {
    hasAsked.current = true;
    onCheck();
  };
  useEffect(() => {
    if (!hasAsked.current) return;
    hasAsked.current = false;
    // The button may be gone. After a failed reading `BoundaryPage` moves the focus.
    if (document.activeElement === document.body) problems.current?.focus();
  }, [data]);
  useEffect(() => {
    // The buttons beside the districts go together with the map.
    const isLost = document.activeElement === document.body;
    if (!hasCanvas && isLost && navigator.userActivation.hasBeenActive) goToHeading();
  }, [hasCanvas]);
  const noCanvas = useCallback(() => setCanvas(false), []);
  const onShow = hasCanvas ? showOf(data) : undefined;
  return (
    <div className={styles.page}>
      <div className={styles.about}>{children}</div>
      <div ref={setMapPlace} className={styles.mapPlace}>
        <BoundaryCanvas {...{ data, draft, isUnsaved, map, editing, place }} onError={noCanvas} />
        <Announcement>
          {place && (
            <span key={shown?.id}>{t('admin.boundary.shown', { what: nameOf(place) })}</span>
          )}
        </Announcement>
      </div>
      <div className={styles.lists}>
        {controls({ hasCanvas, onShow })}
        <BoundaryDistricts {...{ data, draft, followOf, onFollow, onShow }} />
        <BoundaryProblems
          {...{ data, isUnsaved, onShow, checking }}
          heading={problems}
          onCheck={check}
        />
        {changes && (
          <BoundaryChangesSection
            {...{ data, changes, isUnsaved, mayPublish, onPublish }}
            onShow={hasCanvas && counted ? showOf(counted) : undefined}
          />
        )}
      </div>
    </div>
  );
}

interface CanvasProps extends Pick<
  BoundaryViewProps,
  'data' | 'draft' | 'isUnsaved' | 'map' | 'editing'
> {
  readonly place: WantedPlace | null;
  readonly onError: () => void;
}
function BoundaryCanvas(props: CanvasProps) {
  const { data, draft, isUnsaved, map: BoundaryMap, editing, place, onError } = props;
  const { t, i18n } = useTranslation();
  const [hasFailed, setFailed] = useState(false);
  const files = data.districts.flatMap(({ tilesUrl }) => tilesUrl ?? []);
  const key = files.join('\n');
  const [lost, setLost] = useState<string>();
  const isBare = lost === key || files.length < data.districts.length;
  const textOf = (kind: 'published' | 'draft' | 'overlap' | 'gap') => {
    if (isUnsaved && kind === 'overlap') return t('admin.boundary.edit.legendOverlap');
    if (isUnsaved && kind === 'gap') return t('admin.boundary.edit.legendGap');
    return t(`admin.boundary.legend.${kind}`);
  };
  const notices = [
    ...(hasFailed ? [t('admin.boundary.noCanvas')] : []),
    ...(!hasFailed && isBare ? [t('admin.boundary.noBackground')] : []),
  ];
  return (
    <>
      <StatusPlace notices={notices} />
      {!hasFailed && (
        <>
          <div className={styles.map}>
            <Suspense fallback={<p>{t('common.loading')}</p>}>
              <BoundaryMap
                tilesUrls={files}
                published={data.districts}
                draft={draft}
                problems={data.problems?.items ?? NONE}
                place={place}
                editing={editing}
                locale={toLocale(i18n.language)}
                labels={{
                  map: t('admin.boundary.mapTitle'),
                  zoomIn: t('map.zoomIn'),
                  zoomOut: t('map.zoomOut'),
                }}
                onError={() => {
                  setFailed(true);
                  onError();
                }}
                onBackgroundError={() => setLost(key)}
              />
            </Suspense>
          </div>
          <ul role="list" aria-label={t('district.legend')} className={styles.legend}>
            {(['published', 'draft', 'overlap', 'gap'] as const).map((kind) => (
              <li key={kind}>
                <span className={`${styles.sign} ${styles[kind]}`} />
                {textOf(kind)}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
