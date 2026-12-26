import type { AdminRoutingRule } from '@msrp/contracts';
import { toLocale, useTranslation } from '@msrp/i18n';
import { Actions, Button, Dialog, NoticePlace, revealFocus, SelectField } from '@msrp/ui';
import { fieldText, Form, useForm } from '@msrp/ui/app';
import { ApiError } from '@msrp/ui/http';
import { useEffect, useState } from 'react';
import type { UnitChoice } from '../route-state.ts';

const NO_UNIT = 'none';
const NOT_CHOSEN = '';

/** It was deleted, or somebody else closed its department. */
export const isUnitRefused = (failure: unknown): boolean =>
  failure instanceof ApiError && failure.errors.some(({ field }) => field === 'unitId');

export interface RouteDialogProps {
  /** In the language of the page. */
  readonly category: string;
  /** The route as it was when the dialog opened. */
  readonly rule: AdminRoutingRule;
  /** What may be chosen now. */
  readonly choices: readonly UnitChoice[];
  readonly onClose: () => void;
  /** Null removes the route. */
  readonly onSave: (unitId: string | null) => Promise<void>;
}

export function RouteDialog({ category, rule, choices, onClose, onSave }: RouteDialogProps) {
  const { t, i18n } = useTranslation();
  const locale = toLocale(i18n.language);
  const form = useForm(['unitId']);
  const [wanted, setWanted] = useState(rule.unit?.id ?? NO_UNIT);
  // A unit that is not offered (any more) must be chosen again, and never becomes "No unit".
  const isOffered = wanted === NO_UNIT || choices.some(({ unitId }) => unitId === wanted);
  const chosen = isOffered ? wanted : NOT_CHOSEN;
  // The message above the field can push the button that was used out of sight.
  useEffect(revealFocus, [form.failure]);
  // What is being saved would otherwise end without anybody seeing its result.
  const close = () => {
    if (!form.pending) onClose();
  };
  const save = async () => {
    try {
      await onSave(chosen === NO_UNIT ? null : chosen);
    } catch (failure) {
      if (isUnitRefused(failure)) setWanted(NOT_CHOSEN);
      throw failure;
    }
  };
  const reason = form.reasons.unitId;
  const isRemoval = chosen === NO_UNIT && rule.unit !== null;
  return (
    <Dialog
      title={t('admin.routes.dialogTitle', { category, district: rule.district.name[locale] })}
      onClose={close}
    >
      <Form
        form={form}
        onSubmit={() => void form.submit(chosen === NOT_CHOSEN ? { unitId: 'REQUIRED' } : {}, save)}
      >
        <SelectField
          label={t('admin.routes.unit')}
          name="unitId"
          placeholder={t('admin.routes.chooseUnit')}
          value={chosen}
          onChange={setWanted}
          options={[
            { value: NO_UNIT, label: t('admin.routes.noUnit') },
            ...choices.map(({ unitId, department }) => ({
              ...{ value: unitId, label: department.name[locale] },
            })),
          ]}
          error={
            reason === 'INVALID' ? t('admin.routes.unitRefused') : fieldText(t, 'unitId', reason)
          }
        />
        <NoticePlace
          notice={
            isRemoval
              ? { kind: 'info', id: 0, children: t('admin.routes.removalWarning') }
              : undefined
          }
        />
        <Actions>
          <Button variant="secondary" unavailable={form.pending} onClick={close}>
            {t('common.cancel')}
          </Button>
          <Button type="submit" pending={form.pending}>
            {t('admin.save')}
          </Button>
        </Actions>
      </Form>
    </Dialog>
  );
}
