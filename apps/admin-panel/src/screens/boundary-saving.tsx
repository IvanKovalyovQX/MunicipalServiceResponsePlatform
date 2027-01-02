import type { LocalizedText } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Alert, Button, Stack } from '@msrp/ui';
import { problemText } from '@msrp/ui/app';
import { areaAround } from '../boundary.ts';
import styles from '../boundary.module.css';
import { changesNoBorder } from '../boundary-work.ts';
import type { Editor } from '../use-boundary-editor.ts';
import type { WantedPlace } from './boundary-lists.tsx';
import { ConfirmDialog } from './confirm-dialog.tsx';

export interface BoundarySavingProps {
  readonly editor: Editor;
  /** Nothing can be saved over an old map, only given up. */
  readonly canEdit: boolean;
  /** In the time zone of the city. */
  readonly timeOf: (time: string) => string;
  readonly onUndo: () => void;
  readonly onShow?: ((place: WantedPlace) => void) | undefined;
}

/** ADM-11: undo and save, and what stands in the way of it. */
export function BoundarySaving({ editor, canEdit, timeOf, onUndo, onShow }: BoundarySavingProps) {
  const { t } = useTranslation();
  const { work, unsaved, conflict, saving, isLocked, save, ask } = editor;
  const said = {
    'map-changed': () => t('admin.boundary.edit.mapChanged'),
    mine: (time: string) => t('admin.boundary.edit.mineElsewhere', { time }),
    theirs: (time: string) => t('admin.boundary.edit.theirs', { time }),
    discarded: () => t('admin.boundary.edit.discarded'),
  };
  const choices =
    conflict?.kind === 'map-changed' ? (['drop'] as const) : (['open', 'replace'] as const);
  return (
    <Stack>
      {canEdit && (
        // `useFocusBack` finds the button that opened a window here.
        <div data-actions="">
          <Actions>
            <Button
              variant="secondary"
              unavailable={isLocked || work.steps.length === 0}
              onClick={onUndo}
            >
              {t('admin.boundary.edit.undo')}
            </Button>
            <Button pending={saving} unavailable={isLocked || unsaved.length === 0} onClick={save}>
              {t('admin.boundary.edit.save')}
            </Button>
          </Actions>
        </div>
      )}
      {canEdit && changesNoBorder(work) && <p>{t('admin.boundary.edit.noChange')}</p>}
      <Refused {...{ editor, onShow }} />
      {conflict && (
        <>
          <Alert kind="error">
            {said[conflict.kind]('savedAt' in conflict ? timeOf(conflict.savedAt) : '')}
          </Alert>
          <div data-actions="">
            <Actions>
              {choices.map((kind) => (
                <Button
                  key={kind}
                  variant="secondary"
                  unavailable={saving}
                  onClick={() => ask({ kind })}
                >
                  {t(`admin.boundary.edit.${kind}`)}
                </Button>
              ))}
            </Actions>
          </div>
        </>
      )}
    </Stack>
  );
}

function Refused({ editor, onShow }: Pick<BoundarySavingProps, 'editor' | 'onShow'>) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const { refusal, work } = editor;
  if (!refusal) return null;
  const { id, of } = refusal;
  if (of.kind !== 'shapes') {
    return (
      <Alert key={id} kind="error">
        {of.kind === 'other' ? problemText(t, of.failure) : t(`admin.boundary.edit.${of.kind}`)}
      </Alert>
    );
  }
  const names = new Map(work.districts.map(({ districtId, name }) => [districtId, name]));
  const show = t('admin.boundary.show');
  return (
    <Alert key={id} kind="error">
      <ul role="list" className={styles.list}>
        {of.shapes.map(({ districtId, kind, place }, index) => {
          const name: LocalizedText | undefined = names.get(districtId);
          const text = t(`admin.boundary.edit.${kind}`, { district: name?.[locale] ?? districtId });
          return (
            <li key={index} className={styles.entry}>
              <p className={styles.facts}>{text}</p>
              {place && onShow && (
                <Button
                  variant="secondary"
                  fullName={`${show}: ${text}`}
                  onClick={() =>
                    onShow({
                      ...{ outlines: [areaAround(place)], highlighted: true },
                      names: name ? [name] : [],
                    })
                  }
                >
                  {show}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </Alert>
  );
}

/** What is asked before a point goes far, or before somebody's work is lost. */
export function BoundaryQuestion({ editor }: Pick<BoundarySavingProps, 'editor'>) {
  const { t, i18n } = useTranslation();
  const { question, answers, ask } = editor;
  if (!question) return null;
  const { kind } = question;
  const close = () => ask(undefined);
  // The window closes at once: how it goes is seen on the page.
  const answer = (act: () => void) => ({
    onClose: close,
    onConfirm: () => Promise.resolve(act()),
  });
  if (kind === 'far') {
    const metres = new Intl.NumberFormat(toLocale(i18n.language)).format(
      Math.round(question.metres),
    );
    return (
      <ConfirmDialog
        title={t('admin.boundary.edit.farTitle', { metres })}
        text={t('admin.boundary.edit.farText')}
        confirm={t('admin.boundary.edit.farConfirm')}
        {...answer(() => answers.far(question.to))}
      />
    );
  }
  if (kind === 'join') {
    const { metres, districts } = question.target;
    return (
      <ConfirmDialog
        title={t('admin.boundary.edit.joinTitle')}
        text={t('admin.boundary.edit.joinText', {
          metres: Math.ceil(metres),
          districts: districts.map(({ name }) => name[toLocale(i18n.language)]).join(', '),
        })}
        confirm={t('admin.boundary.edit.joinConfirm')}
        {...answer(() => answers.join(question.target))}
      />
    );
  }
  const title = t(`admin.boundary.edit.${kind === 'remove' ? 'removeTitle' : kind}`);
  return (
    <ConfirmDialog
      title={title}
      text={t(`admin.boundary.edit.${kind}Text`)}
      confirm={kind === 'remove' ? t('admin.boundary.edit.removeConfirm') : title}
      {...answer(answers[kind])}
    />
  );
}
