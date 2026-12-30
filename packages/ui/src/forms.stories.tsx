import { createI18n, toLocale, useTranslation } from '@msrp/i18n';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ApiError } from './http.ts';
import {
  Actions,
  Alert,
  Apart,
  Block,
  NoticePlace,
  Spoken,
  StatusPlace,
  AppHeader,
  Button,
  Checkbox,
  CheckboxGroup,
  CopyButton,
  Details,
  Dialog,
  FieldGroup,
  LoneLink,
  PageLayout,
  SelectField,
  Stack,
  TextField,
} from './index.ts';
import { CredentialsForm, Loaded, type Loadable } from './app/index.ts';

const meta: Meta = {
  title: 'UI/Forms',
};
export default meta;
type Story = StoryObj;

const onAction = fn();
const texts = (globals: Record<string, unknown>) => createI18n(toLocale(String(globals.locale))).t;

function Fields({ invalid = false }: { invalid?: boolean }) {
  const { t } = useTranslation();
  const [text, setText] = useState(invalid ? 'olena@' : '');
  const [password, setPassword] = useState('');
  const [note, setNote] = useState('');
  const [role, setRole] = useState('');
  const [units, setUnits] = useState<string[]>([]);
  const [saved, setSaved] = useState(false);
  const required = invalid ? t('fieldError.REQUIRED') : undefined;
  return (
    <Stack>
      <TextField
        label={t('field.email')}
        name="email"
        type="email"
        autoComplete="email"
        value={text}
        onChange={setText}
        error={invalid ? t('fieldError.email') : undefined}
      />
      <TextField
        label={t('field.newPassword')}
        hint={t('field.passwordHint')}
        name="password"
        type="password"
        autoComplete="new-password"
        value={password}
        onChange={setPassword}
        error={required}
      />
      <TextField
        label={t('portal.requests.reason')}
        name="reason"
        multiline
        optional
        value={note}
        onChange={setNote}
        error={invalid ? t('fieldError.reasonLong') : undefined}
      />
      <SelectField
        label={t('portal.field.role')}
        name="role"
        placeholder={t('portal.field.rolePlaceholder')}
        options={[{ value: 'EXECUTOR', label: t('portal.roles.EXECUTOR') }]}
        value={role}
        onChange={setRole}
        error={invalid ? t('fieldError.role') : undefined}
      />
      <CheckboxGroup
        label={t('portal.field.units')}
        name="units"
        options={[
          { value: 'a', label: t('objects.building') },
          { value: 'b', label: t('objects.street') },
        ]}
        values={units}
        onChange={setUnits}
        error={invalid ? t('fieldError.units') : undefined}
      />
      <Checkbox
        label={t('portal.codes.saved')}
        name="saved"
        checked={saved}
        onChange={setSaved}
        error={invalid ? t('portal.codes.savedError') : undefined}
      />
    </Stack>
  );
}

export const FieldsEmpty: Story = {
  render: () => <Fields />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const password = canvas.getByLabelText(t('field.newPassword'));
    await userEvent.click(password);
    await userEvent.paste('Sunny-Harbor-2026');
    await expect(password).toHaveValue('Sunny-Harbor-2026');
    await userEvent.selectOptions(canvas.getByLabelText(t('portal.field.role')), 'EXECUTOR');
    const building = canvas.getByLabelText(t('objects.building'));
    await userEvent.click(building);
    await userEvent.click(canvas.getByLabelText(t('objects.street')));
    await userEvent.click(building);
    await expect(building).not.toBeChecked();
    await expect(canvas.getByLabelText(t('objects.street'))).toBeChecked();
  },
};

export const FieldsWithErrors: Story = {
  render: () => <Fields invalid />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const email = canvas.getByLabelText(t('field.email'));
    await expect(email).toHaveAccessibleDescription(t('fieldError.email'));
    await expect(email).toBeInvalid();
    await expect(canvas.getByLabelText(t('field.newPassword'))).toHaveAccessibleDescription(
      `${t('field.passwordHint')} ${t('fieldError.REQUIRED')}`,
    );
    await expect(canvas.getByRole('group')).toHaveAccessibleDescription(t('fieldError.units'));
  },
};

function Buttons(state: { pending?: boolean; unavailable?: boolean }) {
  const { t } = useTranslation();
  return (
    <Actions>
      <Button {...state} onClick={onAction}>
        {t('auth.signIn')}
      </Button>
      <Button variant="secondary" {...state} onClick={onAction}>
        {t('common.cancel')}
      </Button>
      <Button variant="danger" {...state} onClick={onAction}>
        {t('account.delete')}
      </Button>
    </Actions>
  );
}

export const ButtonVariants: Story = { render: () => <Buttons /> };
export const ButtonsPending: Story = {
  render: () => <Buttons pending />,
  play: async ({ canvasElement }) => {
    onAction.mockClear();
    const [first] = within(canvasElement).getAllByRole('button');
    await userEvent.tab();
    await expect(first).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(onAction).not.toHaveBeenCalled();
  },
};

export const ButtonsUnavailable: Story = {
  render: () => <Buttons unavailable />,
  play: async ({ canvasElement }) => {
    onAction.mockClear();
    const [first] = within(canvasElement).getAllByRole('button');
    await userEvent.tab();
    await expect(first).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    await expect(onAction).not.toHaveBeenCalled();
  },
};

function Alerts() {
  const { t } = useTranslation();
  return (
    <Stack>
      <Alert kind="error">{t('problem.temporary')}</Alert>
      <Alert kind="info">{t('link.missing')}</Alert>
      <Alert kind="success">{t('recovery.done')}</Alert>
      <NoticePlace />
      <NoticePlace notice={{ kind: 'success', id: 1, children: t('recovery.done') }} />
      <StatusPlace notices={[]} />
      <StatusPlace notices={[t('statistics.late'), t('statistics.incomplete')]}>
        <Spoken sign="—" words={t('statistics.noData')} />
      </StatusPlace>
    </Stack>
  );
}
export const Alerts_: Story = {
  name: 'Alerts',
  render: () => <Alerts />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getAllByRole('alert')).toHaveLength(1);
    // The place of a notice is there also while it is empty.
    const places = canvas.getAllByRole('status');
    await expect(places).toHaveLength(6);
    await expect(places[4]).toBeEmptyDOMElement();
    const [spoken, ...notices] = [...(places[5]?.children ?? [])];
    await expect(notices).toHaveLength(2);
    // The sign is seen and not read; the words are read and not seen.
    await expect(spoken?.querySelector('[aria-hidden="true"]')).toHaveTextContent('—');
    await expect(spoken?.lastElementChild?.getBoundingClientRect().width).toBeLessThanOrEqual(1);
  },
};

function DialogDemo() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}>{t('account.delete')}</Button>
      {open && (
        <Dialog title={t('account.deleteTitle')} onClose={() => setOpen(false)}>
          <p>{t('account.deleteText')}</p>
          <Actions>
            <Button variant="secondary" onClick={() => setOpen(false)}>
              {t('common.cancel')}
            </Button>
          </Actions>
        </Dialog>
      )}
    </>
  );
}

export const DialogOpen: Story = {
  render: () => <DialogDemo />,
  play: async ({ canvasElement }) => {
    await userEvent.click(within(canvasElement).getByRole('button'));
    const dialog = within(canvasElement).getByRole('dialog');
    await expect(dialog.matches(':modal')).toBe(true);
    await expect(within(dialog).getByRole('heading')).toHaveFocus();
  },
};

export const DialogReturnsFocus: Story = {
  render: () => <DialogDemo />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const opener = canvas.getByRole('button');
    await userEvent.click(opener);
    await userEvent.click(within(canvas.getByRole('dialog')).getByRole('button'));
    await expect(canvas.queryByRole('dialog')).not.toBeInTheDocument();
    await expect(opener).toHaveFocus();
  },
};

function BusyDialog() {
  const { t } = useTranslation();
  return (
    <Dialog title={t('account.deleteTitle')} onClose={onAction}>
      <Actions>
        <Button variant="secondary">{t('common.cancel')}</Button>
        <Button pending>{t('account.delete')}</Button>
      </Actions>
    </Dialog>
  );
}
/** B-11: a second Escape closes it in the browser, though the screen still needs it. */
export const DialogStays: Story = {
  render: () => <BusyDialog />,
  play: async ({ canvasElement, globals }) => {
    onAction.mockClear();
    const dialog = within(canvasElement).getByRole<HTMLDialogElement>('dialog');
    const button = within(dialog).getByRole('button', { name: texts(globals)('account.delete') });
    button.focus();
    dialog.close();
    await waitFor(() => expect(onAction).toHaveBeenCalledOnce());
    await waitFor(() => expect(dialog.matches(':modal')).toBe(true));
    await expect(button).toHaveFocus();
  },
};

function Copy() {
  const { t } = useTranslation();
  return (
    <CopyButton
      text="JBSWY3DPEHPK3PXP"
      label={t('common.copy')}
      copied={t('common.copied')}
      failed={t('common.copyFailed')}
    />
  );
}
export const Copying: Story = { render: () => <Copy /> };

function Layout() {
  const { t } = useTranslation();
  const [result, setResult] = useState(false);
  return (
    <PageLayout
      header={<AppHeader name={t('app.name')} />}
      title={t('auth.account')}
      appName={t('app.name')}
      focusTitle={result}
    >
      <Details items={[{ term: t('field.email'), value: `${'long'.repeat(20)}@example.test` }]} />
      {!result && <Button onClick={() => setResult(true)}>{t('auth.signIn')}</Button>}
    </PageLayout>
  );
}
export const Page: Story = {
  render: () => <Layout />,
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button'));
    await expect(canvas.getByRole('heading', { level: 1 })).toHaveFocus();
    await expect(document.title).toBe(`${t('auth.account')} – ${t('app.name')}`);
  },
};

const show = (value: Loadable<string>) => <Loaded value={value}>{(text) => <p>{text}</p>}</Loaded>;
export const DataLoading: Story = { render: () => show({ status: 'loading' }) };
export const DataFailed: Story = {
  render: () => show({ status: 'error', error: new ApiError(502, undefined), retry: onAction }),
  play: async ({ canvasElement }) => {
    onAction.mockClear();
    await userEvent.click(within(canvasElement).getByRole('button'));
    await expect(onAction).toHaveBeenCalledOnce();
  },
};

const onSubmit = fn(() => Promise.resolve());
export const FocusOnFirstInvalidField: Story = {
  render: () => <CredentialsForm submitLabel="OK" onSubmit={onSubmit} />,
  play: async ({ canvasElement, globals }) => {
    onSubmit.mockClear();
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button'));
    await expect(canvas.getByLabelText(texts(globals)('field.email'))).toHaveFocus();
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};

/** AC-NFR-05: Enter in an empty field keeps the focus there, so the error must be announced. */
export const ErrorWhereTheFocusIs: Story = {
  render: () => <CredentialsForm submitLabel="OK" onSubmit={() => Promise.resolve()} />,
  play: async ({ canvasElement, globals }) => {
    const canvas = within(canvasElement);
    const t = texts(globals);
    const region = canvasElement.querySelector('[aria-live="assertive"]')!;
    await expect(region).toBeEmptyDOMElement();
    const email = canvas.getByLabelText(t('field.email'));
    await userEvent.type(email, '{Enter}');
    await expect(email).toHaveFocus();
    await expect(region).toHaveTextContent(t('fieldError.REQUIRED'));
  },
};

const longNames = Array.from({ length: 12 }, (_, index) => ({
  value: String(index),
  label: `${index} `.padEnd(60, '0123456789 '),
}));

/** AC-NFR-03, WCAG 1.4.4: with large text on a phone the options wrap and must not overlap. */
export const OptionsWithLargeText: Story = {
  render: () => (
    <div style={{ width: '300px' }}>
      <CheckboxGroup label="0" name="units" options={longNames} values={[]} onChange={onAction} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    const root = document.documentElement;
    root.style.fontSize = '24px';
    try {
      const texts = within(canvasElement)
        .getAllByRole('checkbox')
        .map((box) => box.nextElementSibling!.getBoundingClientRect());
      for (const [index, { bottom }] of texts.slice(0, -1).entries()) {
        await expect(texts[index + 1]!.top).toBeGreaterThanOrEqual(bottom);
      }
    } finally {
      root.style.fontSize = '';
    }
  },
};

/** A part of a long form: its note belongs to the group, not to one field. */
export const Group: Story = {
  render: function Render() {
    const { t } = useTranslation();
    const [days, setDays] = useState('14');
    return (
      <PageLayout title={t('admin.settings.link')} appName={t('admin.name')} header={null}>
        <FieldGroup title={t('admin.settings.times')} note={t('admin.settings.timesNote')}>
          <TextField
            label={t('admin.settings.resolutionHours')}
            name="days"
            inputMode="numeric"
            value={days}
            onChange={setDays}
          />
        </FieldGroup>
      </PageLayout>
    );
  },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    const canvas = within(canvasElement);
    const group = canvas.getByRole('group', { name: t('admin.settings.times') });
    await expect(group).toHaveAccessibleDescription(t('admin.settings.timesNote'));
    await expect(canvas.getByRole('heading', { level: 2 })).toHaveTextContent(
      t('admin.settings.times'),
    );
  },
};

function PartsOfAPage() {
  const { t } = useTranslation();
  return (
    <PageLayout
      header={null}
      appName={t('app.name')}
      title={t('complaint.pageNumber', { number: 1024 })}
    >
      <LoneLink>
        <a href="#mine">{t('complaint.mine')}</a>
      </LoneLink>
      <Block result>
        <h2>{t('complaint.evidence')}</h2>
      </Block>
      <Block>
        <h2>{t('report.description')}</h2>
      </Block>
      <Apart>
        <Button>{t('auth.signOut')}</Button>
      </Apart>
    </PageLayout>
  );
}
/** stage1-look-complaints AC-01, AC-06, AC-NFR-03: blocks, a link on its own line, a control apart. */
export const BlocksOfAPage: Story = {
  parameters: { forced: true, windows: [[320, 568]] },
  render: () => <PartsOfAPage />,
  play: async ({ canvas, globals }) => {
    const t = texts(globals);
    const blockOf = (name: string) =>
      canvas.getByRole('heading', { name }).closest('section') as HTMLElement;
    const result = blockOf(t('complaint.evidence'));
    const plain = blockOf(t('report.description'));
    await expect(getComputedStyle(result).borderTopWidth).toBe('2px');
    await expect(getComputedStyle(plain).borderTopWidth).toBe('1px');
    const link = canvas.getByRole('link', { name: t('complaint.mine') });
    await expect(link.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    const button = canvas.getByRole('button', { name: t('auth.signOut') });
    const space = button.getBoundingClientRect().top - plain.getBoundingClientRect().bottom;
    await expect(space).toBeGreaterThanOrEqual(24);
  },
};
