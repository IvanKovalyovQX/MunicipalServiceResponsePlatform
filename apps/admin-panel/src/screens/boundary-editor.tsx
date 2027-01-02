import type { Position } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import {
  Actions,
  Alert,
  Announcement,
  Button,
  FieldGroup,
  RadioGroup,
  SelectField,
  Stack,
  TextField,
} from '@msrp/ui';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { formatDegrees, toDegrees } from '../boundary.ts';
import { isSamePlace, keyOf, metresBetween, stepFrom } from '../boundary-shape.ts';
import {
  choose,
  choosePoint,
  nearestTo,
  partsOf,
  pointsIn,
  sharedWith,
  type Choice,
  type Work,
} from '../boundary-work.ts';
import styles from '../boundary.module.css';
import type { Editor, Event } from '../use-boundary-editor.ts';
import { PointActions } from './boundary-points.tsx';

/** What the map has to do with the controls. */
export interface EditorMap {
  /** Near enough to show points. */
  readonly arePointsShown: boolean;
  readonly middle: (() => Position) | null;
  /** The next click gives the point its place. */
  readonly isArmed: boolean;
  readonly onArm: (isArmed: boolean) => void;
}
export interface BoundaryEditorProps {
  readonly editor: Editor;
  /** Absent when there is no map: everything else works without it. */
  readonly map?: EditorMap | undefined;
  /** A point was chosen here, so the map goes to it. */
  readonly onSelect: (work: Work) => void;
  /** Points were added or removed, and another one is chosen. */
  readonly onChanged: (work: Work) => void;
}

/** ADM-02, NFR-03: everything that changes points, without a mouse. */
export function BoundaryEditor({ editor, map, onSelect, onChanged }: BoundaryEditorProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { work, isLocked, event, note } = editor;
  const { choice } = work;
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const nameOf = (id: string) =>
    work.districts.find(({ districtId }) => districtId === id)?.name[locale] ?? '';
  const textOf = (of: Event) =>
    'at' in of
      ? t(`admin.boundary.edit.${of.kind}`, {
          longitude: formatDegrees(of.at[0], locale),
          latitude: formatDegrees(of.at[1], locale),
        })
      : t(`admin.boundary.edit.${of.kind}`);
  const byName = work.districts
    .map(({ districtId }) => ({ value: districtId, label: nameOf(districtId) }))
    .toSorted((a, b) => a.label.localeCompare(b.label, locale));
  return (
    <FieldGroup title={t('admin.boundary.edit.title')}>
      <p>{t('admin.boundary.edit.outside')}</p>
      <SelectField
        name="district"
        label={t('admin.boundary.edit.district')}
        placeholder={t('admin.boundary.edit.choose')}
        options={byName}
        value={choice?.districtId ?? ''}
        onChange={(districtId) => onSelect(choose(work, districtId))}
      />
      {choice && (
        <>
          <SelectField
            name="part"
            label={t('admin.boundary.edit.part')}
            options={partsOf(work, choice.districtId).map(({ part, number: count }) => ({
              value: part,
              label:
                part === 'all' || part === 'own'
                  ? t(`admin.boundary.edit.${part}`, { number: number(count) })
                  : t('admin.boundary.edit.with', {
                      ...{ district: nameOf(part), number: number(count) },
                    }),
            }))}
            value={choice.part}
            onChange={(part) => onSelect(choose(work, choice.districtId, part))}
          />
          <PointPicker {...{ work, choice, map, onSelect }} />
          <PointMover {...{ at: choice.at, isLocked, map }} onMove={(to) => editor.moveTo(to)} />
          <PointActions {...{ editor }} onDone={onChanged} />
        </>
      )}
      {note && (
        <Alert key={note.id} kind="error">
          {t(`admin.boundary.edit.${note.of}`)}
        </Alert>
      )}
      <Announcement>{event && <span key={event.id}>{textOf(event.of)}</span>}</Announcement>
    </FieldGroup>
  );
}

interface PickerProps extends Pick<BoundaryEditorProps, 'map' | 'onSelect'> {
  readonly work: Work;
  readonly choice: Choice;
}
/** One point of the chosen part: by its number, its neighbours or the middle of the map. */
function PointPicker({ work, choice, map, onSelect }: PickerProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const number = (value: number) => new Intl.NumberFormat(locale).format(value);
  const { districtId, part, at } = choice;
  const points = pointsIn(work, districtId, part);
  const index = points.findIndex((it) => isSamePlace(it, at));
  const pick = (next: number) => onSelect(choose(work, districtId, part, next));
  // What is typed stays as it is until another point is chosen.
  const [typed, setTyped] = useState<{ text: string; index: number }>();
  const type = (text: string) => {
    const wanted = Number(text) - 1;
    const isPoint = /^\d+$/.test(text) && wanted >= 0 && wanted < points.length;
    setTyped({ text, index: isPoint ? wanted : index });
    if (isPoint) pick(wanted);
  };
  const before = points[index - 1];
  const metres = before ? metresBetween(before, at) : 0;
  const shared = sharedWith(work, choice);
  return (
    <>
      <div onBlur={() => setTyped(undefined)}>
        <TextField
          name="point"
          inputMode="numeric"
          label={t('admin.boundary.edit.pointNumber')}
          value={typed?.index === index ? typed.text : String(index + 1)}
          onChange={type}
        />
      </div>
      <Actions>
        <Button variant="secondary" unavailable={index <= 0} onClick={() => pick(index - 1)}>
          {t('admin.boundary.edit.previous')}
        </Button>
        <Button
          variant="secondary"
          unavailable={index >= points.length - 1}
          onClick={() => pick(index + 1)}
        >
          {t('admin.boundary.edit.next')}
        </Button>
        {map && (
          <Button
            variant="secondary"
            unavailable={!map.middle}
            onClick={() => {
              const nearest = map.middle && nearestTo(points, map.middle());
              if (nearest) onSelect(choosePoint(work, nearest));
            }}
          >
            {t('admin.boundary.edit.nearest')}
          </Button>
        )}
      </Actions>
      <div>
        <p role="status">
          {t('admin.boundary.edit.pointOf', {
            ...{ n: number(index + 1), total: number(points.length) },
          })}
        </p>
        <p>
          {t('admin.boundary.edit.latitude')}: {formatDegrees(at[1], locale)}
        </p>
        <p>
          {t('admin.boundary.edit.longitude')}: {formatDegrees(at[0], locale)}
        </p>
        {before && (
          <p>
            {metres < 0.5
              ? t('admin.boundary.edit.distanceNear')
              : t('admin.boundary.edit.distance', { metres: number(Math.round(metres)) })}
          </p>
        )}
        <p>
          {shared.length > 0
            ? t('admin.boundary.edit.sharedWith', {
                districts: shared.map(({ name }) => name[locale]).join(', '),
              })
            : t('admin.boundary.edit.notShared')}
        </p>
      </div>
      {map && !map.arePointsShown && <p>{t('admin.boundary.edit.zoomIn')}</p>}
    </>
  );
}

const STEPS = [1, 10, 100] as const;
const DIRECTIONS = ['north', 'south', 'west', 'east'] as const;

interface MoverProps {
  readonly at: Position;
  readonly isLocked: boolean;
  readonly map: EditorMap | undefined;
  readonly onMove: (to: Position) => void;
}
function PointMover({ at, isLocked, map, onMove }: MoverProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const [step, setStep] = useState(10);
  return (
    <>
      <RadioGroup
        name="step"
        inline
        label={t('admin.boundary.edit.step')}
        options={STEPS.map((metres) => ({
          ...{ value: String(metres), label: t('admin.boundary.edit.metres', { number: metres }) },
        }))}
        value={String(step)}
        onChange={(value) => setStep(Number(value))}
      />
      <Actions>
        {DIRECTIONS.map((direction) => (
          <Button
            key={direction}
            variant="secondary"
            unavailable={isLocked}
            onClick={() => onMove(stepFrom(at, direction, step))}
          >
            {t(`admin.boundary.edit.${direction}`)}
          </Button>
        ))}
      </Actions>
      <Coordinates {...{ at, locale, isLocked, onMove }} />
      {map && <OnMap map={map} isLocked={isLocked} />}
    </>
  );
}

const LIMITS = { latitude: 90, longitude: 180 } as const;
type Axis = keyof typeof LIMITS;
const AXES = ['latitude', 'longitude'] as const;
const WRONG = { latitude: 'badLatitude', longitude: 'badLongitude' } as const;

function Coordinates({
  at,
  locale,
  isLocked,
  onMove,
}: Omit<MoverProps, 'map'> & { locale: string }) {
  const { t } = useTranslation();
  const form = useRef<HTMLFormElement>(null);
  const key = keyOf(at);
  // What is typed belongs to one place of one point.
  const [typed, setTyped] = useState<{ of: string; texts: Partial<Record<Axis, string>> }>();
  const [wrong, setWrong] = useState<{
    readonly of: string;
    readonly axes: readonly Axis[];
    /** One for each try. */
    readonly id: number;
    /** Said aloud: the focus is there already, so nothing else would read the error. */
    readonly said?: Axis | undefined;
  }>();
  const refusals = useRef(0);
  // Forgotten at once, or it would be back together with the place after an undo.
  if (typed && typed.of !== key) setTyped(undefined);
  if (wrong && wrong.of !== key) setWrong(undefined);
  const texts = typed?.of === key ? typed.texts : {};
  const axes = wrong?.of === key ? wrong.axes : [];
  const { id: refusal, said } = wrong ?? {};
  const present = { latitude: at[1], longitude: at[0] };
  const valueOf = (axis: Axis) => {
    const text = texts[axis];
    return text === undefined ? present[axis] : toDegrees(text, LIMITS[axis]);
  };
  useEffect(() => {
    // Not when a field is corrected: the other one would take what is typed.
    if (refusal !== undefined) form.current?.querySelector<HTMLElement>('[data-invalid]')?.focus();
  }, [refusal]);
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (isLocked) return;
    const [latitude, longitude] = [valueOf('latitude'), valueOf('longitude')];
    if (latitude === undefined || longitude === undefined) {
      const axes = AXES.filter((axis) => valueOf(axis) === undefined);
      const { activeElement } = document;
      const isThere = activeElement === form.current?.elements.namedItem(axes[0]!);
      refusals.current += 1;
      return setWrong({
        ...{ of: key, axes, id: refusals.current },
        said: isThere ? axes[0] : undefined,
      });
    }
    setWrong(undefined);
    onMove([longitude, latitude]);
  };
  return (
    <form ref={form} noValidate onSubmit={submit}>
      <Stack>
        {AXES.map((axis) => (
          <TextField
            key={axis}
            name={axis}
            label={t(`admin.boundary.edit.${axis}`)}
            value={texts[axis] ?? formatDegrees(present[axis], locale)}
            error={axes.includes(axis) ? t(`admin.boundary.edit.${WRONG[axis]}`) : undefined}
            onChange={(text) => {
              setTyped({ of: key, texts: { ...texts, [axis]: text } });
              setWrong((last) => last && { ...last, axes: last.axes.filter((it) => it !== axis) });
            }}
          />
        ))}
        <div>
          <Button type="submit" variant="secondary" unavailable={isLocked}>
            {t('admin.boundary.edit.moveHere')}
          </Button>
        </div>
        <Announcement>
          {said && axes.includes(said) && (
            <span key={refusal}>{t(`admin.boundary.edit.${WRONG[said]}`)}</span>
          )}
        </Announcement>
      </Stack>
    </form>
  );
}

/** The next click on the map is the new place. Escape and any window that opens end the waiting. */
function OnMap({ map, isLocked }: { map: EditorMap; isLocked: boolean }) {
  const { t } = useTranslation();
  const { isArmed, onArm } = map;
  const place = useRef<HTMLDivElement>(null);
  const wasArmed = useRef(false);
  useEffect(() => {
    const hasEnded = wasArmed.current && !isArmed;
    wasArmed.current = isArmed;
    if (!hasEnded || document.querySelector('dialog[open]')) return;
    // "Cancel" has gone, or the map was clicked. Any other control that ended it keeps the focus.
    const { activeElement } = document;
    const isLost = activeElement === document.body || activeElement?.tagName === 'CANVAS';
    if (isLost) place.current?.querySelector('button')?.focus();
  }, [isArmed]);
  useEffect(() => {
    if (!isArmed) return;
    const end = () => onArm(false);
    const onKey = ({ key }: KeyboardEvent) => key === 'Escape' && end();
    const onFocus = ({ target }: FocusEvent) => {
      if ((target as Element).closest('dialog')) end();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('focusin', onFocus);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('focusin', onFocus);
    };
  }, [isArmed, onArm]);
  return (
    <div ref={place} className={styles.onMap}>
      <Actions>
        <Button variant="secondary" unavailable={isLocked || isArmed} onClick={() => onArm(true)}>
          {t('admin.boundary.edit.onMap')}
        </Button>
        {isArmed && (
          <Button variant="secondary" onClick={() => onArm(false)}>
            {t('common.cancel')}
          </Button>
        )}
      </Actions>
      <div role="status">{isArmed && <p>{t('admin.boundary.edit.onMapWait')}</p>}</div>
    </div>
  );
}
