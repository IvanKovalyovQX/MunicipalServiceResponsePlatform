import { useTranslation } from '@msrp/i18n';
import { Actions, Button } from '@msrp/ui';
import type { Work } from '../boundary-work.ts';
import type { Editor } from '../use-boundary-editor.ts';

export interface PointActionsProps {
  readonly editor: Editor;
  /** The points have changed, and another one is chosen. */
  readonly onDone: (work: Work) => void;
}

/** ADM-02: a new point, one point less, or two points made one. */
export function PointActions({ editor, onDone }: PointActionsProps) {
  const { t } = useTranslation();
  const { isLocked, addPoint, removePoint, askToJoin } = editor;
  const act = (change: () => Work | undefined) => () => {
    const work = change();
    if (work) onDone(work);
  };
  return (
    // `useFocusBack` finds the button that opened a window here.
    <div data-actions="">
      <Actions>
        <Button variant="secondary" unavailable={isLocked} onClick={act(addPoint)}>
          {t('admin.boundary.edit.add')}
        </Button>
        <Button variant="secondary" unavailable={isLocked} onClick={act(removePoint)}>
          {t('admin.boundary.edit.remove')}
        </Button>
        <Button variant="secondary" unavailable={isLocked} onClick={askToJoin}>
          {t('admin.boundary.edit.join')}
        </Button>
      </Actions>
    </div>
  );
}
