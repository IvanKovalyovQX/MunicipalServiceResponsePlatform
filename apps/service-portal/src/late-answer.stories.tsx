import type { StaffMe } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, screen, userEvent, waitFor, within } from 'storybook/test';
import { answers, Portal, visitedBy, type Globals } from './portal-story-kit.tsx';
import { petro, platformAdmin, portalAdmin, staff, texts } from './story-kit.tsx';

/** stage1-look-decisions AC-04: an answer that comes late is about its own window only. */
const meta: Meta<typeof Portal> = { title: 'Portal/Late answer', component: Portal };
export default meta;
type Story = StoryObj<typeof Portal>;

let answer: (response: Response) => void;
/** The server is asked, and answers when the story says so. */
const waitsFor = (who: StaffMe, end: string, others?: () => void) => () => {
  const restore = visitedBy(who)();
  const waiting = Promise.withResolvers<Response>();
  answer = waiting.resolve;
  answers.set(end, () => waiting.promise);
  others?.();
  return restore;
};
const [, executor, blocked] = staff;
const cards = async () => (await screen.findAllByRole('article')).map((card) => within(card));
const press = (place: Pick<typeof screen, 'getByRole'>, name: string) =>
  userEvent.click(place.getByRole('button', { name }));
const dialog = () => within(screen.getByRole('dialog'));
const isAsked = (name: string) =>
  waitFor(() => expect(dialog().getByRole('button', { name })).toHaveAttribute('aria-disabled'));

const beginBlocking = async (globals: Globals) => {
  const t = texts(globals);
  await press((await cards())[1]!, t('portal.staff.block'));
  await press(dialog(), t('portal.staff.block'));
  await isAsked(t('portal.staff.block'));
};
const blockingIsDone = async (globals: Globals) => {
  answer(Response.json(executor));
  const done = texts(globals)('portal.staff.done', { name: executor!.name });
  await expect(await screen.findByText(done)).toBeInTheDocument();
};

/** The window of the answer itself closes. */
export const OwnWindowCloses: Story = {
  args: { path: '/staff' },
  beforeEach: waitsFor(platformAdmin, '/block'),
  play: async ({ globals }) => {
    await beginBlocking(globals);
    await blockingIsDone(globals);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  },
};
export const AnotherPerson: Story = {
  args: { path: '/staff' },
  beforeEach: waitsFor(platformAdmin, '/block'),
  play: async ({ globals }) => {
    const t = texts(globals);
    await beginBlocking(globals);
    await press(dialog(), t('common.cancel'));
    await press((await cards())[2]!, t('portal.staff.changeRole'));
    const role = dialog().getByLabelText(t('portal.field.role'));
    await userEvent.selectOptions(role, 'PORTAL_ADMIN');
    await blockingIsDone(globals);
    await expect(role).toBeVisible();
    await expect(role).toHaveValue('PORTAL_ADMIN');
    const text = t('portal.staff.changeRoleText', { name: blocked!.name });
    await expect(dialog().getByText(text)).toBeVisible();
  },
};
export const AnotherAction: Story = {
  args: { path: '/staff' },
  beforeEach: waitsFor(platformAdmin, '/block'),
  play: async ({ globals }) => {
    const t = texts(globals);
    await beginBlocking(globals);
    await press(dialog(), t('common.cancel'));
    await press((await cards())[1]!, t('portal.staff.resetTwoFactor'));
    await blockingIsDone(globals);
    await expect(
      dialog().getByText(t('portal.staff.resetText', { name: executor!.name })),
    ).toBeVisible();
  },
};

const other = { ...petro, id: 'request-2', name: 'Олена Шевчук' };
const twoRequests = () =>
  answers.set('/staff/access-requests', () =>
    Promise.resolve(Response.json({ items: [petro, other], nextCursor: null })),
  );
export const AnotherRequest: Story = {
  args: { path: '/requests' },
  beforeEach: waitsFor(portalAdmin, `/${petro.id}/decision`, twoRequests),
  play: async ({ globals }) => {
    const t = texts(globals);
    const [first, second] = await cards();
    for (const card of [first!, second!]) await press(card, t('portal.requests.review'));
    await press(first!, t('portal.requests.reject'));
    await press(dialog(), t('portal.requests.reject'));
    await isAsked(t('portal.requests.reject'));
    await press(dialog(), t('common.cancel'));
    await press(second!, t('portal.requests.reject'));
    const reason = dialog().getByLabelText(t('portal.requests.reason'));
    await userEvent.type(reason, '444 / 4');
    answer(Response.json(petro));
    const done = t('portal.requests.rejected', { name: petro.name });
    await expect(await screen.findByText(done)).toBeInTheDocument();
    await expect(reason).toBeVisible();
    await expect(reason).toHaveValue('444 / 4');
  },
};
/** While a request is being approved, it cannot be rejected as well. */
export const RejectWhileApproving: Story = {
  args: { path: '/requests' },
  beforeEach: waitsFor(portalAdmin, `/${petro.id}/decision`, twoRequests),
  play: async ({ globals }) => {
    const t = texts(globals);
    const [first] = await cards();
    await press(first!, t('portal.requests.review'));
    const reject = first!.getByRole('button', { name: t('portal.requests.reject') });
    await expect(reject).not.toHaveAttribute('aria-disabled');
    await press(first!, t('portal.requests.approve'));
    await userEvent.click(reject);
    await expect(screen.queryByRole('dialog')).toBeNull();
    answer(Response.json(petro));
    const done = t('portal.requests.approved', { name: petro.name });
    await expect(await screen.findByText(done)).toBeVisible();
  },
};
