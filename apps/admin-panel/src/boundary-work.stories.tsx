import type { BoundaryDraft } from '@msrp/contracts';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { ApiError } from '@msrp/ui/http';
import { expect, fireEvent, fn, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { held, small, smallSaved } from './boundary-edit-story-kit.tsx';
import { at, shape, WEST } from './boundary-example.ts';
import {
  changesOf,
  endQuietly,
  publicationOf,
  withoutUnusedButton,
  withoutWork,
} from './boundary-story-kit.tsx';
import { addAfter } from './boundary-points.ts';
import { begin, choose, move, unsavedIn } from './boundary-work.ts';
import {
  answers,
  goTo,
  nameOf,
  nobody,
  Panel,
  pathNow,
  title,
  type Globals,
} from './city-pages-story-kit.tsx';
import { api, boundaryWorks, SESSION_CHANNEL } from './session.ts';
import { admin, adminCityA, adminCityB, cityA, failsWith, texts } from './story-kit.tsx';

/** stage3-boundary-move AC-09 AC-10 ADM-11 D-06: the whole panel, with the unsaved work of a tab. */
const PAGE = `/cities/${cityA.id}/district-boundaries`;
const MOVED = at(0, 410);
const read = fn<typeof api.getBoundaryDraft>();
const save = fn<typeof api.saveBoundaryDraft>();
const leave = fn<typeof api.signOut>();
/** Requests that go to the server itself. */
const asked = fn<typeof fetch>();
const meta: Meta<typeof Panel> = {
  title: 'Admin/District boundaries: unsaved work',
  component: Panel,
  args: { path: '/' },
  beforeEach: () => {
    withoutWork();
    const showButton = withoutUnusedButton();
    const restore = answers({
      all: () =>
        Promise.resolve([
          { ...adminCityA, hasMap: true },
          { ...adminCityB, hasMap: true },
        ]),
      open: nobody,
    })();
    read.mockReset().mockImplementation((id) => Promise.resolve({ ...small(), cityId: id }));
    spyOn(api, 'getBoundaryDraft').mockImplementation(read);
    save.mockReset().mockResolvedValue(smallSaved(2, {}));
    spyOn(api, 'saveBoundaryDraft').mockImplementation(save);
    spyOn(api, 'getBoundaryChanges').mockImplementation((_id, seen) =>
      Promise.resolve(changesOf(seen)),
    );
    spyOn(api, 'getBoundaryPublication').mockImplementation(() => Promise.resolve(publicationOf()));
    return () => {
      withoutWork();
      showButton();
      restore();
    };
  },
};
export default meta;
type Story = StoryObj<typeof Panel>;

/** What a person did on the page of city A: one point of West, 10 m to the north. */
function work() {
  boundaryWorks.claim(admin.id);
  const result = move(choose(begin(small()), WEST, 'all', 3), MOVED);
  if (result.kind !== 'moved') throw new Error('The point was not moved');
  boundaryWorks.keep(result.work, adminCityA.name);
}
const kept = () => {
  const now = boundaryWorks.read(adminCityA.id);
  return now ? unsavedIn(now).length : 0;
};
const nameOfWest = (globals: Globals) =>
  small().districts[0]!.name[globals.locale === 'en' ? 'en' : 'uk'];
const edit = (globals: Globals) => {
  const t = texts(globals);
  const onPage = (key: 'unsaved' | 'tabOnly' | 'kept' | 'marked') =>
    t(`admin.boundary.edit.${key}`, {
      districts: nameOfWest(globals),
    });
  const button = (key: 'undo' | 'save' | 'west' | 'add' | 'remove' | 'join') =>
    screen.findByRole('button', { name: t(`admin.boundary.edit.${key}`) });
  return { t, onPage, button };
};
/** True when the browser would ask before the tab is closed. */
const warns = () => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
/** stage3-boundary-move AC-09(a) AC-10 O-2 G-7 */
export const OnOtherPages: Story = {
  play: async ({ globals }) => {
    const { t, onPage, button } = edit(globals);
    await title(t('cities'));
    await expect(warns()).toBe(false);
    await expect(screen.queryByText(onPage('marked'))).toBeNull();
    work();
    const mark = await screen.findByText(onPage('marked'));
    await expect(screen.getAllByText(onPage('marked'))).toHaveLength(1);
    await expect(mark.closest('tr, article')).toHaveTextContent(nameOf(globals));
    await waitFor(() => expect(warns()).toBe(true));
    for (const path of [`/cities/${cityA.id}/settings`, '/help']) {
      await goTo(path);
      await expect(document.querySelector('dialog')).toBeNull();
      await expect(warns()).toBe(true);
    }
    await goTo(`/cities/${adminCityB.id}/district-boundaries`);
    await expect(await button('save')).toHaveAttribute('aria-disabled', 'true');
    await expect(screen.queryByText(onPage('tabOnly'))).toBeNull();

    await goTo(PAGE);
    await expect(await screen.findByText(onPage('unsaved'))).toBeVisible();
    await expect(screen.getByLabelText(t('admin.boundary.edit.pointNumber'))).toHaveValue('4');
    await userEvent.click(await button('undo'));
    await waitFor(() => expect(warns()).toBe(false));
    await expect(save).not.toHaveBeenCalled();
  },
};

/** stage3-boundary-points AC-03(a) ADM-02 O-5: a new point that was not moved is nothing to lose. */
export const NothingToLose: Story = {
  play: async ({ globals }) => {
    const { t, onPage } = edit(globals);
    await title(t('cities'));
    boundaryWorks.claim(admin.id);
    const added = addAfter(choose(begin(small()), WEST));
    if (added.kind !== 'added') throw new Error('No point was added');
    boundaryWorks.keep(added.work, adminCityA.name);
    await expect(boundaryWorks.read(adminCityA.id)?.steps).toHaveLength(1);
    await expect(screen.queryByText(onPage('marked'))).toBeNull();
    await expect(warns()).toBe(false);
    // The same work with a move: now there is.
    const moved = move(added.work, at(200, -10));
    if (moved.kind !== 'moved') throw new Error('The point was not moved');
    boundaryWorks.keep(moved.work, adminCityA.name);
    await expect(await screen.findByText(onPage('marked'))).toBeVisible();
    await waitFor(() => expect(warns()).toBe(true));
  },
};

/** stage3-boundary-points AC-10(a) ADM-11 D-07: the page is left and opened again during a save. */
let answer = held<BoundaryDraft>();
export const BackDuringASave: Story = {
  args: { path: PAGE },
  beforeEach: () => {
    answer = held<BoundaryDraft>();
    save.mockReset().mockReturnValue(answer.promise);
  },
  play: async ({ globals }) => {
    const { t, onPage, button } = edit(globals);
    const city = nameOf(globals);
    await title(t('admin.boundary.title', { city }));
    work();
    await screen.findByText(onPage('unsaved'));
    await userEvent.click(await button('save'));
    await expect(save).toHaveBeenCalledTimes(1);
    await goTo('/help');
    await goTo(PAGE);
    await screen.findByText(onPage('unsaved'));
    const steps = boundaryWorks.read(adminCityA.id)?.steps;
    for (const key of ['west', 'add', 'remove', 'join', 'undo', 'save'] as const) {
      await expect(await button(key)).toHaveAttribute('aria-disabled', 'true');
      await userEvent.click(await button(key));
    }
    await expect(boundaryWorks.read(adminCityA.id)?.steps).toBe(steps);
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(save).toHaveBeenCalledTimes(1);
    answer.give(smallSaved(2, { [WEST]: shape([0, 0], [400, 0], [400, 400], [0, 410]) }));
    await waitFor(async () => expect(await button('add')).not.toHaveAttribute('aria-disabled'));
    await expect(screen.queryByText(onPage('unsaved'))).toBeNull();
    await expect(await button('save')).toHaveAttribute('aria-disabled', 'true');
    await expect(save).toHaveBeenCalledTimes(1);
    // stage3-boundary-preview AC-09(b) ADM-11 G-9: this page says it, looks once, and says it once.
    const saved = t('admin.boundary.edit.saved');
    await expect(await screen.findByText(saved)).toBeVisible();
    await expect(read).toHaveBeenCalledTimes(3);
    await goTo('/help');
    await goTo(PAGE);
    await expect(await button('save')).toHaveAttribute('aria-disabled', 'true');
    await expect(screen.queryByText(saved)).toBeNull();
    await expect(read).toHaveBeenCalledTimes(4);
  },
};

/** stage3-boundary-preview AC-09(b) ADM-11 G-9: it is refused, before or after the return. */
type How = 'crosses' | 'conflict';
const refusals: Record<How, () => Promise<never>> = {
  crosses: failsWith(400, 'VALIDATION_FAILED', {
    errors: [{ field: 'districts.0.outline', reason: 'SELF_INTERSECTION', districtId: WEST }],
  }),
  conflict: failsWith(409, 'VERSION_CONFLICT'),
};
let refusal = held<void>();
const refusedWhileAway = (how: How, isBack: boolean): Story => ({
  args: { path: PAGE },
  beforeEach: () => {
    refusal = held<void>();
    save.mockReset().mockImplementation(() => refusal.promise.then(refusals[how]));
  },
  play: async ({ globals }) => {
    const { t, onPage, button } = edit(globals);
    await title(t('admin.boundary.title', { city: nameOf(globals) }));
    work();
    await screen.findByText(onPage('unsaved'));
    await userEvent.click(await button('save'));
    await expect(save).toHaveBeenCalledTimes(1);
    await goTo('/help');
    await expect(read).toHaveBeenCalledTimes(1);
    if (!isBack) {
      refusal.give();
      await waitFor(() => expect(boundaryWorks.isSaving(adminCityA.id)).toBe(false));
      // The page that was left does not look.
      await expect(read).toHaveBeenCalledTimes(1);
    }
    await goTo(PAGE);
    await screen.findByText(onPage('unsaved'));
    if (isBack) {
      await expect(read).toHaveBeenCalledTimes(2);
      await expect(await button('save')).toHaveAttribute('aria-disabled', 'true');
      refusal.give();
    }
    const said = {
      crosses: t('admin.boundary.edit.crosses', { district: nameOfWest(globals) }),
      conflict: t('admin.boundary.edit.failed'),
    }[how];
    const alert = await screen.findByText(said);
    await expect(alert.closest('[role=alert]')).not.toBeNull();
    await expect(read).toHaveBeenCalledTimes(3);
    await expect(screen.getByText(onPage('unsaved'))).toBeVisible();
    await waitFor(async () => expect(await button('save')).not.toHaveAttribute('aria-disabled'));
    await goTo('/help');
    await goTo(PAGE);
    await screen.findByText(onPage('unsaved'));
    await expect(screen.queryByText(said)).toBeNull();
    await expect(save).toHaveBeenCalledTimes(1);
  },
});
export const RefusedBeforeTheReturn = refusedWhileAway('crosses', false);
export const RefusedAfterTheReturn = refusedWhileAway('crosses', true);
export const ConflictBeforeTheReturn = refusedWhileAway('conflict', false);
export const ConflictAfterTheReturn = refusedWhileAway('conflict', true);

const problem = (status: number, code: string) => () =>
  Promise.resolve(new Response(JSON.stringify({ code, status }), { status }));

/** stage3-boundary-move AC-09(b)(d) G-4 G-5: the session ends while the page saves or discards. */
const ended = (how: 'save' | 'discard', isSame: boolean): Story => ({
  args: { path: PAGE },
  beforeEach: () => {
    const draft = smallSaved(1, { [WEST]: shape([0, 0], [400, 0], [400, 400], [0, 405]) });
    spyOn(api, 'getBoundaryDraft').mockResolvedValue(how === 'save' ? small() : draft);
    spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
    if (!isSame) {
      const other = { ...admin, id: 'another' };
      spyOn(api, 'verifyTwoFactor').mockImplementation(() => {
        spyOn(api, 'getMe').mockResolvedValue(other);
        return Promise.resolve(other);
      });
    }
    // The answer of the server itself, so that the panel finds out as it always does.
    spyOn(api, 'saveBoundaryDraft').mockRestore();
    asked.mockReset().mockImplementation(problem(401, 'UNAUTHENTICATED'));
    spyOn(window, 'fetch').mockImplementation(asked);
  },
  play: async ({ globals, abortSignal }) => {
    // The runner plays a story again when it sets the language. Such a play must not go on typing
    // into the next story.
    const isOver = () => abortSignal.aborted;
    const { t, onPage, button } = edit(globals);
    const city = nameOf(globals);
    await title(t('admin.boundary.title', { city }));
    if (isOver()) return;
    work();
    await screen.findByText(onPage('unsaved'));
    if (isOver()) return;
    if (how === 'save') await userEvent.click(await button('save'));
    else {
      const name = t('admin.boundary.discard.action');
      await userEvent.click(await screen.findByRole('button', { name }));
      const dialog = document.querySelector<HTMLElement>('dialog')!;
      await userEvent.click(within(dialog).getByRole('button', { name }));
    }
    await title(t('auth.signInTitle'));
    await expect(asked).toHaveBeenCalledTimes(1);
    await expect(await screen.findByText(onPage('kept'))).toBeVisible();
    await expect(warns()).toBe(true);
    const fill = async (field: HTMLElement, text: string) => {
      await userEvent.click(field);
      if (!isOver()) await userEvent.paste(text);
    };
    await fill(await screen.findByLabelText(t('field.email')), 'pl@example.test');
    if (isOver()) return;
    await fill(screen.getByLabelText(t('field.password')), 'some password');
    if (isOver()) return;
    await userEvent.keyboard('{Enter}');
    const code = await screen.findByLabelText(t('portal.setup.code'));
    await expect(screen.getByText(onPage('kept'))).toBeVisible();
    if (isOver()) return;
    await fill(code, '123456');
    if (isOver()) return;
    await userEvent.keyboard('{Enter}');
    await title(t('admin.boundary.title', { city }));
    await button('save');
    await expect(pathNow()).toBe(PAGE);
    if (isSame) {
      await expect(await screen.findByText(onPage('unsaved'))).toBeVisible();
      await expect(screen.getByLabelText(t('admin.boundary.edit.pointNumber'))).toHaveValue('4');
      await expect(await button('undo')).not.toHaveAttribute('aria-disabled');
      await expect(warns()).toBe(true);
    } else {
      await expect(screen.queryByText(onPage('tabOnly'))).toBeNull();
      await expect(await button('undo')).toHaveAttribute('aria-disabled', 'true');
      await expect(kept()).toBe(0);
      await expect(warns()).toBe(false);
    }
    // Nothing is sent again by itself.
    await expect(asked).toHaveBeenCalledTimes(1);
  },
});
export const SessionEndsInASave = ended('save', true);
export const SessionEndsInADiscard = ended('discard', true);
export const AnotherPersonSignsIn = ended('save', false);

/** stage3-boundary-move AC-09(b) G-4 */
export const SessionWarning: Story = {
  beforeEach: () => {
    const session = { idleSeconds: 300, endsInSeconds: 43_200, warningSeconds: 300 };
    spyOn(api, 'getMe').mockResolvedValue({ ...admin, session });
  },
  play: async ({ globals }) => {
    const { onPage } = edit(globals);
    const dialog = await screen.findByRole('alertdialog');
    await expect(within(dialog).queryByText(onPage('kept'))).toBeNull();
    work();
    await expect(await within(dialog).findByText(onPage('kept'))).toBeVisible();
  },
};

/** stage3-boundary-move AC-09(e) O-1 G-5 */
export const SignOut: Story = {
  beforeEach: () => {
    leave
      .mockReset()
      .mockRejectedValueOnce(new ApiError(503, 'SERVICE_UNAVAILABLE'))
      .mockResolvedValue();
    spyOn(api, 'signOut').mockImplementation(leave);
  },
  play: async ({ globals }) => {
    const { t, onPage } = edit(globals);
    await title(t('cities'));
    work();
    await screen.findByText(onPage('marked'));
    const name = t('auth.signOut');
    const signOut = screen.getByRole('button', { name });
    const dialog = () => within(document.querySelector<HTMLElement>('dialog')!);
    await userEvent.click(signOut);
    const text = t('admin.boundary.edit.signOutText', { cities: nameOf(globals) });
    await expect(dialog().getByText(text)).toBeVisible();
    await userEvent.click(dialog().getByRole('button', { name: t('common.cancel') }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await expect(signOut).toHaveFocus();
    await userEvent.click(signOut);
    void fireEvent(document.querySelector('dialog')!, new Event('cancel', { cancelable: true }));
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await expect(leave).not.toHaveBeenCalled();
    await userEvent.click(signOut);
    await userEvent.click(dialog().getByRole('button', { name }));
    await expect(await dialog().findByRole('alert')).toBeVisible();
    await expect(kept()).toBe(1);
    await userEvent.click(dialog().getByRole('button', { name }));
    await title(t('auth.signInTitle'));
    await expect(kept()).toBe(0);
    await expect(screen.queryByText(onPage('kept'))).toBeNull();
    await expect(warns()).toBe(false);
  },
};
/** stage3-boundary-move AC-09(e) O-1: nothing to lose, nothing to ask. */
export const SignOutWithoutWork: Story = {
  beforeEach: () => void spyOn(api, 'signOut').mockResolvedValue(),
  play: async ({ globals }) => {
    const { t } = edit(globals);
    await title(t('cities'));
    await userEvent.click(screen.getByRole('button', { name: t('auth.signOut') }));
    await title(t('auth.signInTitle'));
    await expect(document.querySelector('dialog')).toBeNull();
  },
};
/** stage3-boundary-move AC-09(f) O-1 G-5 */
export const SignedOutInAnotherTab: Story = {
  play: async ({ globals }) => {
    const { t, onPage } = edit(globals);
    await title(t('cities'));
    work();
    await screen.findByText(onPage('marked'));
    const tab = new BroadcastChannel(SESSION_CHANNEL);
    tab.postMessage('signed-out');
    await title(t('auth.signInTitle'));
    tab.close();
    await expect(document.querySelector('dialog')).toBeNull();
    await expect(kept()).toBe(0);
    await expect(screen.queryByText(onPage('kept'))).toBeNull();
    await expect(warns()).toBe(false);
  },
};

endQuietly(
  OnOtherPages,
  NothingToLose,
  BackDuringASave,
  RefusedBeforeTheReturn,
  RefusedAfterTheReturn,
  ConflictBeforeTheReturn,
  ConflictAfterTheReturn,
  SessionEndsInASave,
  SessionEndsInADiscard,
  AnotherPersonSignsIn,
  SessionWarning,
  SignOut,
  SignOutWithoutWork,
  SignedOutInAnotherTab,
);
