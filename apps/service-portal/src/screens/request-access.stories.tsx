import type { Meta, StoryObj } from '@storybook/react-vite';
import { useState } from 'react';
import { expect, fn, userEvent, within } from 'storybook/test';
import {
  cities,
  cityA,
  cityB,
  expectHelp,
  failsWith,
  inRouter,
  texts,
  unavailable,
  units,
  unitsWithoutEast,
} from '../story-kit.tsx';
import {
  RequestAccessScreen,
  type AccessForm,
  type RequestAccessScreenProps,
} from './request-access-screen.tsx';

const onSubmit = fn((form: AccessForm) => Promise.resolve(void form));

const meta: Meta<typeof RequestAccessScreen> = {
  title: 'Portal/Request access',
  component: RequestAccessScreen,
  decorators: [inRouter],
  parameters: { path: '/request-access', card: true },
  afterEach: ({ globals }) => expectHelp(globals, 'staff-access'),
  args: { cities: { status: 'ready', data: cities }, units, onCity: () => undefined, onSubmit },
};
export default meta;
type Story = StoryObj<typeof RequestAccessScreen>;
type Play = NonNullable<Story['play']>;

export const Empty: Story = { parameters: { focusAt: [[1280, 640]] } };
export const Loading: Story = { args: { cities: { status: 'loading' } } };
export const Unavailable: Story = { args: { cities: unavailable } };

/** AC-32. On a low window the focus frame at its lower edge is whole (stage1-look-map AC-NFR-02). */
export const FieldErrors: Story = {
  parameters: { focusAt: [[1280, 640]] },
  play: async ({ canvasElement, globals }) => {
    const t = texts(globals);
    onSubmit.mockClear();
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByLabelText(t('portal.field.workEmail')), 'not-an-email');
    await userEvent.click(canvas.getByRole('button', { name: t('portal.access.submit') }));
    await expect(canvas.getByLabelText(t('portal.field.name'))).toHaveFocus();
    const described = [
      ['portal.field.name', 'fieldError.REQUIRED'],
      ['portal.field.workEmail', 'fieldError.email'],
      ['portal.field.role', 'fieldError.role'],
      ['portal.field.city', 'fieldError.city'],
    ] as const;
    for (const [label, error] of described) {
      await expect(canvas.getByLabelText(t(label))).toHaveAccessibleDescription(t(error));
    }
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};

const chooseExecutor: Play = async ({ canvasElement, globals }) => {
  const t = texts(globals);
  const canvas = within(canvasElement);
  await userEvent.type(canvas.getByLabelText(t('portal.field.name')), 'Petro Koval');
  await userEvent.type(canvas.getByLabelText(t('portal.field.workEmail')), 'petro@example.test');
  await userEvent.selectOptions(canvas.getByLabelText(t('portal.field.role')), 'EXECUTOR');
  await userEvent.selectOptions(canvas.getByLabelText(t('portal.field.city')), cityA.id);
};

/** AC-31: five departments for every district of the chosen city, and none of another city. */
export const ExecutorUnits: Story = {
  play: async (context) => {
    await chooseExecutor(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(10);
    await userEvent.selectOptions(canvas.getByLabelText(t('portal.field.city')), cityB.id);
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(5);
    await expect(canvas.queryByText(/Західний|West/)).not.toBeInTheDocument();
  },
};
export const ExecutorWithoutUnits: Story = {
  play: async (context) => {
    onSubmit.mockClear();
    await chooseExecutor(context);
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: t('portal.access.submit') }));
    await expect(canvas.getAllByRole('checkbox')[0]).toHaveFocus();
    await expect(
      canvas.getByRole('group', { name: t('portal.field.units') }),
    ).toHaveAccessibleDescription(t('fieldError.units'));
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};
/** stage1-catalog AC-13: "no units yet" is said only when the catalog answered with none. */
const unitsEmpty = (isShown: boolean): Play =>
  async function play(context) {
    await chooseExecutor(context);
    const text = texts(context.globals)('portal.field.unitsEmpty');
    const found = within(context.canvasElement).queryAllByText(text);
    await expect(found).toHaveLength(isShown ? 1 : 0);
  };
export const NoUnitsYet: Story = {
  args: { units: new Map([[cityA.id, { status: 'ready', data: [] }]]) },
  play: unitsEmpty(true),
};
export const UnitsLoading: Story = {
  args: { units: new Map([[cityA.id, { status: 'loading' }]]) },
  play: unitsEmpty(false),
};
export const UnitsUnavailable: Story = {
  args: { units: new Map([[cityA.id, unavailable]]) },
  play: async (context) => {
    await unitsEmpty(false)(context);
    // Nothing can be chosen, so the form does not ask for a choice.
    const t = texts(context.globals);
    const canvas = within(context.canvasElement);
    onSubmit.mockClear();
    await userEvent.click(canvas.getByRole('button', { name: t('portal.access.submit') }));
    await expect(canvas.queryByText(t('fieldError.units'))).not.toBeInTheDocument();
    await expect(onSubmit).not.toHaveBeenCalled();
  },
};
/** stage1-catalog AC-NFR-05: "Try again" vanishes while loading, and the focus must not. */
const UnitsOnRetry = (args: RequestAccessScreenProps) => {
  const [ready, setReady] = useState(false);
  const [loading, setLoading] = useState(false);
  const retry = () => {
    setLoading(true);
    setTimeout(() => setReady(true), 100);
  };
  const failed = { status: 'error', error: new Error('down'), retry } as const;
  const ofCity = loading ? ({ status: 'loading' } as const) : failed;
  return <RequestAccessScreen {...args} units={ready ? units : new Map([[cityA.id, ofCity]])} />;
};
export const UnitsLoadedOnRetry: Story = {
  render: (args) => <UnitsOnRetry {...args} />,
  play: async (context) => {
    await chooseExecutor(context);
    const canvas = within(context.canvasElement);
    await userEvent.click(
      canvas.getByRole('button', { name: texts(context.globals)('state.retry') }),
    );
    const [first] = await canvas.findAllByRole('checkbox');
    await userEvent.tab();
    await expect(first).toHaveFocus();
  },
};
/** stage1-catalog AC-21 */
export const HiddenDistrictNotOffered: Story = {
  args: { units: unitsWithoutEast },
  play: async (context) => {
    await chooseExecutor(context);
    const canvas = within(context.canvasElement);
    await expect(canvas.getAllByRole('checkbox')).toHaveLength(5);
    await expect(canvas.queryByText(/Східний|East/)).not.toBeInTheDocument();
  },
};

const send: Play = async (context) => {
  await chooseExecutor(context);
  const canvas = within(context.canvasElement);
  await userEvent.click(canvas.getAllByRole('checkbox')[0]!);
  const name = texts(context.globals)('portal.access.submit');
  await userEvent.click(canvas.getByRole('button', { name }));
};

export const Received: Story = {
  play: async (context) => {
    onSubmit.mockClear();
    await send(context);
    const name = texts(context.globals)('portal.access.doneTitle');
    const canvas = within(context.canvasElement);
    await expect(await canvas.findByRole('heading', { name })).toHaveFocus();
    await expect(onSubmit.mock.calls).toEqual([
      [expect.objectContaining({ name: 'Petro Koval', role: 'EXECUTOR', cityId: cityA.id })],
    ]);
  },
};
export const TooManyRequests: Story = {
  args: { onSubmit: failsWith(429, 'RATE_LIMITED', { retryAfter: 3600 }) },
  play: async (context) => {
    await send(context);
    await expect(await within(context.canvasElement).findByRole('alert')).toHaveTextContent('60');
  },
};
