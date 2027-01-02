import type {
  BoundaryChanges,
  CityBoundaryPublication,
  Position,
  PublishedDistrict,
} from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import type { BoundaryEditing, BoundaryMapProps } from '@msrp/map';
import { Button, StatusPlace } from '@msrp/ui';
import { formatTime } from '@msrp/ui/dates';
import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react';
import { useBoundaryChanges, type ChangesInput } from './boundary-changes.ts';
import { followOf } from './boundary-follow.ts';
import { mayPublish } from './boundary-publication.ts';
import { keyOf, sidesAt } from './boundary-shape.ts';
import { choosePoint, draftOf, pointsIn, type Work } from './boundary-work.ts';
import { goToHeading } from './go-to-heading.ts';
import { BoundaryEditor } from './screens/boundary-editor.tsx';
import { BoundaryQuestion, BoundarySaving } from './screens/boundary-saving.tsx';
import { BoundaryView } from './screens/boundary-view.tsx';
import { useBoundaryEditor, type EditorInput, type Question } from './use-boundary-editor.ts';
import { useFocusBack } from './use-focus-back.ts';

export interface BoundaryWorkspaceProps extends EditorInput {
  readonly api: EditorInput['api'] & ChangesInput['api'];
  readonly map: ComponentType<BoundaryMapProps>;
  readonly checking: boolean;
  /** The draft is being read. */
  readonly reading: boolean;
  readonly onCheck: () => void;
  readonly onDiscard: () => void;
  /** Nothing when it is not known. */
  readonly publication: CityBoundaryPublication | undefined;
  readonly onPublish: (answer: BoundaryChanges) => void;
  /** Asks that a district follows OpenStreetMap again, or takes that back. */
  readonly onFollow: (district: PublishedDistrict) => void;
}

/** The button that opened each window. */
const OPENERS = {
  far: 'moveHere',
  join: 'join',
  remove: 'save',
  open: 'open',
  replace: 'replace',
  drop: 'drop',
} as const satisfies Record<Question['kind'], string>;
const NONE: readonly never[] = [];

/** ADM-02, ADM-03, ADM-11: the borders that were read, and what this person does with them. */
export function BoundaryWorkspace(props: BoundaryWorkspaceProps) {
  const { city, data, map, checking, onCheck, onDiscard } = props;
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const editor = useBoundaryEditor(props);
  const { work, unsaved, conflict, isLocked, isBusy, question, choose, moveTo } = editor;
  const isUnsaved = unsaved.length > 0;
  const { api, reading, reread, publication, onPublish, onFollow } = props;
  const changes = useBoundaryChanges({ api, data, saving: isBusy, reading, reread });
  const now = changes?.now ?? { kind: 'waiting' };
  // On other districts nothing can be saved any more, so nothing is changed either.
  const canEdit = data.state !== 'OUT_OF_DATE' && conflict?.kind !== 'map-changed';
  const timeOf = (time: string) => formatTime(time, city.timezone, locale);
  const namesOf = (list: readonly { readonly name: typeof city.name }[]) =>
    list.map(({ name }) => name[locale]).join(', ');

  const [lookAt, setLookAt] = useState<BoundaryEditing['lookAt']>(null);
  const [arePointsShown, setPointsShown] = useState(true);
  const [middle, setMiddle] = useState<(() => Position) | null>(null);
  const [wantsPlace, setWantsPlace] = useState(false);
  // For good: it must not wait again when the save is over.
  if (wantsPlace && (isLocked || !canEdit)) setWantsPlace(false);
  const isArmed = wantsPlace && !isLocked && work.choice !== null;
  const show = (now: Work) => {
    setWantsPlace(false);
    if (now.choice) setLookAt({ at: now.choice.at });
  };
  const select = (next: Work) => {
    choose(next);
    show(next);
  };

  useFocusBack(question && { label: t(`admin.boundary.edit.${OPENERS[question.kind]}`) });
  const before = useRef({ hasConflict: false, canEdit, hasChanges: false });
  const hasConflict = conflict !== undefined;
  const hasChanges = changes !== undefined;
  useEffect(() => {
    // The buttons of a conflict go together with it, all controls when the map is out of date, and
    // those of the changes with the draft.
    const last = before.current;
    const hasGone =
      (last.hasConflict && !hasConflict) ||
      (last.canEdit && !canEdit) ||
      (last.hasChanges && !hasChanges);
    before.current = { hasConflict, canEdit, hasChanges };
    if (hasGone && document.activeElement === document.body) goToHeading();
  }, [hasConflict, canEdit, hasChanges]);

  const { districts, choice } = work;
  const chosenIn = choice?.districtId;
  const points = useMemo(
    () => (chosenIn ? pointsIn({ districts }, chosenIn, 'all') : NONE),
    [districts, chosenIn],
  );
  const key = choice && keyOf(choice.at);
  const chosen = useMemo(() => points.find((at) => keyOf(at) === key) ?? null, [points, key]);
  const sides = useMemo(() => (chosen ? sidesAt(districts, chosen) : NONE), [districts, chosen]);
  const editing: BoundaryEditing | undefined = canEdit
    ? {
        ...{ points, chosen, sides, lookAt, armed: isArmed, locked: isLocked },
        onChoose: (at) => choose(choosePoint(work, at)),
        onMove: (to) => {
          setWantsPlace(false);
          moveTo(to);
        },
        onPointsShown: setPointsShown,
        onMiddle: (next) => setMiddle(() => next),
      }
    : undefined;

  return (
    <>
      <BoundaryView
        {...{ data, map, checking, onCheck, editing, isUnsaved, changes }}
        mayPublish={mayPublish({
          ...{ data, now, isUnsaved, isBusy: isBusy || reading, state: publication },
        })}
        followOf={(district) =>
          followOf(district, {
            ...{ data, unsaved, isBusy: isBusy || reading, state: publication },
            hasSource: city.source !== undefined,
          })
        }
        onFollow={(district) => {
          editor.forget();
          onFollow(district);
        }}
        onPublish={() => {
          if (now.kind !== 'known') return;
          editor.forget();
          onPublish(now.answer);
        }}
        draft={isUnsaved ? draftOf(work) : (data.draft?.districts ?? NONE)}
        controls={({ hasCanvas, onShow }) => (
          <>
            {canEdit && (
              <BoundaryEditor
                editor={editor}
                map={
                  hasCanvas ? { arePointsShown, middle, isArmed, onArm: setWantsPlace } : undefined
                }
                onSelect={select}
                onChanged={show}
              />
            )}
            {(canEdit || conflict) && (
              <BoundarySaving
                {...{ editor, canEdit, timeOf, onShow }}
                onUndo={() => {
                  const before = editor.undoStep();
                  if (before) show(before);
                }}
              />
            )}
          </>
        )}
      >
        <p>{t('admin.boundary.intro')}</p>
        <StatusPlace
          notices={data.state === 'OUT_OF_DATE' ? [t('admin.boundary.outOfDate')] : []}
        />
        {data.draft ? (
          <>
            <p>
              {t(`admin.boundary.${data.draft.savedByMe ? 'savedByMe' : 'savedByOther'}`, {
                time: timeOf(data.draft.savedAt),
              })}
            </p>
            <p>{t('admin.boundary.changed', { districts: namesOf(data.draft.districts) })}</p>
            {/* `useFocusBack` finds the button here. */}
            <div data-actions="">
              <Button
                variant="secondary"
                unavailable={isBusy}
                onClick={() => {
                  editor.forget();
                  onDiscard();
                }}
              >
                {t('admin.boundary.discard.action')}
              </Button>
            </div>
          </>
        ) : (
          <p>{t('admin.boundary.noDraft')}</p>
        )}
        {isUnsaved && (
          <>
            <p>{t('admin.boundary.edit.unsaved', { districts: namesOf(unsaved) })}</p>
            <p>{t('admin.boundary.edit.tabOnly')}</p>
          </>
        )}
      </BoundaryView>
      <BoundaryQuestion editor={editor} />
    </>
  );
}
