import type { BoundaryDraft } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryMapProps } from '@msrp/map';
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
import {
  BoundaryDistricts,
  BoundaryProblems,
  useNameOf,
  type WantedPlace,
} from './boundary-lists.tsx';

export interface BoundaryViewProps {
  readonly data: BoundaryDraft;
  /** Replaced in stories by one that shows what it is given. */
  readonly map: ComponentType<BoundaryMapProps>;
  /** What is known about the draft, and what can be done with it. */
  readonly children: ReactNode;
  readonly checking: boolean;
  readonly onCheck: () => void;
}

/** Always the same, so that the map does not draw it again. */
const NONE: readonly never[] = [];

/** The map with its legend, and everything that it shows in words. */
export function BoundaryView({ data, map, children, checking, onCheck }: BoundaryViewProps) {
  const { t } = useTranslation();
  const nameOf = useNameOf();
  const [hasCanvas, setCanvas] = useState(true);
  const [shown, setShown] = useState<{ id: number; of: BoundaryDraft; place: WantedPlace }>();
  const mapPlace = useRef<HTMLDivElement>(null);
  const problems = useRef<HTMLHeadingElement>(null);
  // A place belongs to the answer that it came with.
  const place = shown?.of === data ? shown.place : null;
  const show = (next: WantedPlace) => {
    setShown((last) => ({ id: (last?.id ?? 0) + 1, of: data, place: next }));
    mapPlace.current?.scrollIntoView({ block: 'nearest' });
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
  const onShow = hasCanvas ? show : undefined;
  return (
    <div className={styles.page}>
      <div className={styles.about}>{children}</div>
      <div ref={mapPlace} className={styles.mapPlace}>
        <BoundaryCanvas data={data} map={map} place={place} onError={noCanvas} />
        <Announcement>
          {place && (
            <span key={shown?.id}>{t('admin.boundary.shown', { what: nameOf(place) })}</span>
          )}
        </Announcement>
      </div>
      <div className={styles.lists}>
        <BoundaryDistricts data={data} onShow={onShow} />
        <BoundaryProblems {...{ data, onShow, checking }} heading={problems} onCheck={check} />
      </div>
    </div>
  );
}

interface CanvasProps extends Pick<BoundaryViewProps, 'data' | 'map'> {
  readonly place: WantedPlace | null;
  readonly onError: () => void;
}
function BoundaryCanvas({ data, map: BoundaryMap, place, onError }: CanvasProps) {
  const { t, i18n } = useTranslation();
  const [hasFailed, setFailed] = useState(false);
  const files = data.districts.flatMap(({ tilesUrl }) => tilesUrl ?? []);
  const key = files.join('\n');
  const [lost, setLost] = useState<string>();
  const isBare = lost === key || files.length < data.districts.length;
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
                draft={data.draft?.districts ?? NONE}
                problems={data.problems?.items ?? NONE}
                place={place}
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
          <ul role="list" className={styles.legend}>
            {(['published', 'draft', 'overlap', 'gap'] as const).map((kind) => (
              <li key={kind}>
                <span className={`${styles.sign} ${styles[kind]}`} />
                {t(`admin.boundary.legend.${kind}`)}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
