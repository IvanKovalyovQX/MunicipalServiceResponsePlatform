import type { BoundaryDraft, CityBoundaryPublication, StaffMe } from '@msrp/contracts';
import { ApiError } from '@msrp/ui/http';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, screen, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { held, small, smallSaved } from './boundary-edit-story-kit.tsx';
import { at, EAST, shape, WEST } from './boundary-example.ts';
import {
  changesOf,
  endQuietly,
  publicationOf,
  withoutUnusedButton,
  withoutWork,
} from './boundary-story-kit.tsx';
import { begin, choose, move, unsavedIn, type Work } from './boundary-work.ts';
import {
  answers,
  goTo,
  nameOf,
  nobody,
  Panel,
  title,
  type Globals,
} from './city-pages-story-kit.tsx';
import { api, boundaryWorks, queryClient, SESSION_CHANNEL } from './session.ts';
import { admin, adminCityA, texts } from './story-kit.tsx';

/**
 * stage3-edited-borders AC-08 ADM-11 D-05 G-6: a late answer to one person, when somebody else may
 * have signed in on the tab.
 */
const other: StaffMe = { ...admin, id: 'another' };
const save = fn<typeof api.saveBoundaryDraft>();
const discard = fn<typeof api.discardBoundaryDraft>();
const read = fn<typeof api.getBoundaryDraft>();
const conflict = () => new ApiError(409, 'VERSION_CONFLICT');
/** West as A saved it before. */
const savedWest = shape([0, 0], [400, 0], [400, 400], [0, 405]);
const meta: Meta<typeof Panel> = {
  title: 'Admin/District boundaries: late answers',
  component: Panel,
  args: { path: `/cities/${adminCityA.id}/district-boundaries` },
  beforeEach: () => {
    withoutWork();
    const showButton = withoutUnusedButton();
    const restore = answers({
      all: () => Promise.resolve([{ ...adminCityA, hasMap: true }]),
      open: nobody,
    })();
    read.mockReset().mockImplementation(() => Promise.resolve(small()));
    save.mockReset().mockImplementation(() => Promise.resolve(smallSaved(2, {})));
    discard.mockReset().mockImplementation(() => Promise.resolve({ ...small(), version: 2 }));
    spyOn(api, 'getBoundaryDraft').mockImplementation(read);
    spyOn(api, 'saveBoundaryDraft').mockImplementation(save);
    spyOn(api, 'getBoundaryChanges').mockImplementation((_id, seen) =>
      Promise.resolve(changesOf(seen)),
    );
    spyOn(api, 'getBoundaryPublication').mockImplementation(() => Promise.resolve(publicationOf()));
    spyOn(api, 'discardBoundaryDraft').mockImplementation(discard);
    return () => {
      withoutWork();
      showButton();
      restore();
    };
  },
};
export default meta;
type Story = StoryObj<typeof Panel>;

const workOf = (data: BoundaryDraft, north: number): Work => {
  const result = move(choose(begin(data), WEST, 'all', 3), at(0, north));
  if (result.kind !== 'moved') throw new Error('The point was not moved');
  return result.work;
};
/** One corner of West, on the page that is open. */
const work = (north = 410, data = small()) =>
  boundaryWorks.keep(workOf(data, north), adminCityA.name);
const keptNow = () => boundaryWorks.read(adminCityA.id);

const pageOf = (globals: Globals) => {
  const t = texts(globals);
  const name = (key: 'save' | 'open') => t(`admin.boundary.edit.${key}`);
  const press = async (key: 'save' | 'open') =>
    userEvent.click(await screen.findByRole('button', { name: name(key) }));
  const opened = () => title(t('admin.boundary.title', { city: nameOf(globals) }));
  const inDialog = async (text: string) => {
    const dialog = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('dialog[open]');
      if (!found) throw new Error('No dialog is open');
      return found;
    });
    await userEvent.click(within(dialog).getByRole('button', { name: text }));
  };
  /** Nothing about the result of a save or a discard. */
  const silent = async () => {
    const edit = ['saved', 'samePublished', 'failed'] as const;
    const results = ['done', 'gone', 'changed'] as const;
    const publishing = ['refused', 'busy', 'noAnswer', 'waiting'] as const;
    for (const text of [
      ...publishing.map((key) => t(`admin.boundary.publish.${key}`)),
      ...edit.map((key) => t(`admin.boundary.edit.${key}`)),
      ...results.map((key) => t(`admin.boundary.discard.${key}`)),
    ]) {
      await expect(screen.queryByText(text)).toBeNull();
    }
  };
  return { t, name, press, opened, inDialog, silent };
};
/** Long enough for a further request: `SamePersonAgain` sees one within it. */
const aWhile = () => new Promise((resolve) => setTimeout(resolve, 300));

/** The session ends, and this person goes through the whole sign-in on the same tab. */
async function signIn(
  me: StaffMe,
  globals: Globals,
  isOver: () => boolean,
  arrive = () => Promise.resolve(),
) {
  const { t, opened } = pageOf(globals);
  spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
  spyOn(api, 'verifyTwoFactor').mockImplementation(() => {
    spyOn(api, 'getMe').mockResolvedValue(me);
    return Promise.resolve(me);
  });
  queryClient.setQueryData(['staff', 'me'], null);
  await title(t('auth.signInTitle'));
  const fill = async (label: string, text: string) => {
    await userEvent.click(await screen.findByLabelText(label));
    // A play that the runner has ended must not go on typing into the next story.
    if (!isOver()) await userEvent.paste(text);
  };
  await fill(t('field.email'), 'pl@example.test');
  await fill(t('field.password'), 'some password');
  if (isOver()) return;
  await userEvent.keyboard('{Enter}');
  await fill(t('portal.setup.code'), '123456');
  if (isOver()) return;
  await userEvent.keyboard('{Enter}');
  await arrive();
  await opened();
  await screen.findByRole('button', { name: pageOf(globals).name('save') });
}

/** With an answer that the story gives, or refuses. */
function waiting<T>() {
  const { promise, give } = held<() => T>();
  const answered = promise.then((answer) => answer());
  // An ended play may refuse what nobody waits for. Whoever does wait still gets the refusal.
  answered.catch(() => undefined);
  return {
    promise: answered,
    give: (value: T) => give(() => value),
    refuse: (error: Error) =>
      give(() => {
        throw error;
      }),
  };
}
let answer = waiting<BoundaryDraft>();
const renew = () => void (answer = waiting<BoundaryDraft>());

/** W1: saved, while B, who has no work, is there. */
export const SavedForSomebodyElse: Story = {
  beforeEach: () => {
    renew();
    save.mockReturnValue(answer.promise);
  },
  play: async ({ globals, abortSignal }) => {
    const { press, opened, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await press('save');
    await expect(save).toHaveBeenCalledTimes(1);
    await signIn(other, globals, () => abortSignal.aborted);
    if (abortSignal.aborted) return;
    const [readings, before] = [read.mock.calls.length, keptNow()];
    answer.give(smallSaved(2, { [WEST]: savedWest }));
    await aWhile();
    await expect(keptNow()).toBe(before);
    await expect(boundaryWorks.unsaved()).toEqual([]);
    await expect(read).toHaveBeenCalledTimes(readings);
    await expect(save).toHaveBeenCalledTimes(1);
    await silent();
  },
};

/** W2: another tab says that somebody signed in, and the server has not said who. */
let who = waiting<StaffMe>();
const whileNobodyKnowsWho = (give: () => void): Story => ({
  beforeEach: () => {
    renew();
    who = waiting<StaffMe>();
    save.mockReturnValue(answer.promise);
  },
  play: async ({ globals }) => {
    const { t, press, opened, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await press('save');
    await expect(save).toHaveBeenCalledTimes(1);
    const before = keptNow();
    const getMe = spyOn(api, 'getMe').mockReset().mockReturnValue(who.promise);
    const tab = new BroadcastChannel(SESSION_CHANNEL);
    tab.postMessage('signed-in');
    await waitFor(() => expect(getMe).toHaveBeenCalled());
    tab.close();
    const readings = read.mock.calls.length;
    give();
    await aWhile();
    await expect(read).toHaveBeenCalledTimes(readings);
    await expect(save).toHaveBeenCalledTimes(1);
    await expect(keptNow()).toBe(before);
    await silent();
    // It was the same person. The work is there, and is compared with a new reading.
    who.give(admin);
    await opened();
    await expect(await screen.findByText(t('admin.boundary.edit.tabOnly'))).toBeVisible();
    await expect(read.mock.calls.length).toBeGreaterThan(readings);
    await expect(unsavedIn(keptNow()!)).toHaveLength(1);
    await expect(save).toHaveBeenCalledTimes(1);
  },
});
export const RefusedWhileNobodyKnowsWho = whileNobodyKnowsWho(() => answer.refuse(conflict()));
export const SavedWhileNobodyKnowsWho = whileNobodyKnowsWho(() =>
  answer.give(smallSaved(2, { [WEST]: savedWest })),
);

/**
 * W3 to W5: B is there with own work while the page waits. The page stays open here, because a
 * reading that a sign-in cancels may never deliver, and then the check would not be needed.
 */
const takenOver = () => {
  boundaryWorks.claim(other.id);
  work(420);
  return keptNow();
};
export const TakenOverInAReading: Story = {
  beforeEach: () => {
    renew();
    save.mockRejectedValue(conflict());
  },
  play: async ({ globals }) => {
    const { press, opened, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await screen.findByText(texts(globals)('admin.boundary.edit.tabOnly'));
    const readings = read.mock.calls.length;
    read.mockReturnValueOnce(answer.promise);
    await press('save');
    await waitFor(() => expect(read).toHaveBeenCalledTimes(readings + 1));
    const theirs = takenOver();
    // The same version: for A it would be sent once more.
    answer.give(small());
    await aWhile();
    await expect(save).toHaveBeenCalledTimes(1);
    await expect(read).toHaveBeenCalledTimes(readings + 1);
    await expect(keptNow()).toBe(theirs);
    await silent();
  },
};

export const TakenOverInOpening: Story = {
  beforeEach: () => {
    renew();
    save.mockRejectedValue(conflict());
  },
  play: async ({ globals }) => {
    const { name, press, opened, inDialog, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await screen.findByText(texts(globals)('admin.boundary.edit.tabOnly'));
    const theirDraft = smallSaved(
      2,
      { [EAST]: shape([400, 0], [800, 0], [820, 400], [400, 400]) },
      false,
    );
    read.mockResolvedValue(theirDraft);
    await press('save');
    await screen.findByRole('button', { name: name('open') });
    const readings = read.mock.calls.length;
    read.mockReturnValueOnce(answer.promise);
    await press('open');
    await inDialog(name('open'));
    await waitFor(() => expect(read).toHaveBeenCalledTimes(readings + 1));
    const theirs = takenOver();
    answer.give(theirDraft);
    await aWhile();
    await expect(keptNow()).toBe(theirs);
    await expect(save).toHaveBeenCalledTimes(1);
    await expect(read).toHaveBeenCalledTimes(readings + 1);
    await silent();
  },
};

const discarding = (isRefused: boolean): Story => ({
  beforeEach: () => {
    renew();
    read.mockResolvedValue(smallSaved(1, { [WEST]: savedWest }));
    discard.mockReturnValue(answer.promise);
  },
  play: async ({ globals }) => {
    const { t, opened, inDialog, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    const action = t('admin.boundary.discard.action');
    await userEvent.click(await screen.findByRole('button', { name: action }));
    await inDialog(action);
    await expect(discard).toHaveBeenCalledTimes(1);
    const theirs = takenOver();
    const readings = read.mock.calls.length;
    if (isRefused) answer.refuse(conflict());
    else answer.give({ ...small(), version: 2 });
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await aWhile();
    await expect(keptNow()).toBe(theirs);
    await expect(read).toHaveBeenCalledTimes(readings);
    await expect(discard).toHaveBeenCalledTimes(1);
    await silent();
  },
});
export const DiscardedForSomebodyElse = discarding(false);
export const DiscardRefusedForSomebodyElse = discarding(true);

/** W6: A signs in again before the answer, and then everything goes on as it always did. */
export const SamePersonAgain: Story = {
  beforeEach: () => {
    renew();
    save.mockReturnValueOnce(answer.promise);
  },
  play: async ({ globals, abortSignal }) => {
    const { t, press, opened } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await press('save');
    await expect(save).toHaveBeenCalledTimes(1);
    await signIn(admin, globals, () => abortSignal.aborted);
    if (abortSignal.aborted) return;
    await expect(unsavedIn(keptNow()!)).toHaveLength(1);
    const readings = read.mock.calls.length;
    answer.refuse(conflict());
    await aWhile();
    // stage3-boundary-preview AC-09(b): the page that was left sends nothing more. The one that is
    // open looks what is saved, and says that this work is not.
    await expect(read).toHaveBeenCalledTimes(readings + 1);
    await expect(save).toHaveBeenCalledTimes(1);
    await expect(boundaryWorks.unsaved()).toHaveLength(1);
    await expect(await screen.findByText(t('admin.boundary.edit.failed'))).toBeVisible();
  },
};

/** stage3-boundary-preview AC-09(b) ADM-11 D-05 G-9: what came of it is not told to somebody else. */
export const NotToldToSomebodyElse: Story = {
  beforeEach: () => {
    renew();
    save.mockReturnValue(answer.promise);
  },
  play: async ({ globals, abortSignal }) => {
    const { press, opened, silent } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    work();
    await press('save');
    await goTo('/help');
    answer.give(smallSaved(2, { [WEST]: savedWest }));
    await waitFor(() => expect(boundaryWorks.left(adminCityA.id)).toBeDefined());
    await expect(read).toHaveBeenCalledTimes(1);
    await signIn(
      other,
      globals,
      () => abortSignal.aborted,
      async () => {
        await title(texts(globals)('help.title'));
        await goTo(`/cities/${adminCityA.id}/district-boundaries`);
      },
    );
    if (abortSignal.aborted) return;
    await expect(boundaryWorks.left(adminCityA.id)).toBeUndefined();
    await aWhile();
    await silent();
    // It was read once more, for the page of B.
    await expect(read).toHaveBeenCalledTimes(2);
    await expect(boundaryWorks.unsaved()).toEqual([]);
    await expect(save).toHaveBeenCalledTimes(1);
  },
};

/** stage3-boundary-publish AC-10 ADM-11 G-8: the question, its tick and its answer are of one person. */
const publish = fn<typeof api.publishBoundaryDraft>();
let confirmed = waiting<CityBoundaryPublication>();
const asked = (next: StaffMe, isSent: boolean): Story => ({
  beforeEach: () => {
    confirmed = waiting<CityBoundaryPublication>();
    publish.mockReset().mockReturnValue(confirmed.promise);
    spyOn(api, 'publishBoundaryDraft').mockImplementation(publish);
    const draft = smallSaved(1, { [WEST]: savedWest });
    const problems = { total: 1, newTotal: 1, items: [] };
    read.mockResolvedValue({ ...draft, problems });
  },
  play: async ({ globals, abortSignal }) => {
    const { t, opened, inDialog, silent } = pageOf(globals);
    const own = confirmed;
    const ask = async () => {
      const name = t('admin.boundary.publish.action');
      await userEvent.click(await screen.findByRole('button', { name }));
      return screen.findByRole('checkbox');
    };
    await opened();
    boundaryWorks.claim(admin.id);
    await userEvent.click(await ask());
    await expect(screen.getByRole('checkbox')).toBeChecked();
    if (isSent) await inDialog(t('admin.boundary.publish.confirm'));
    await expect(publish).toHaveBeenCalledTimes(isSent ? 1 : 0);
    await signIn(next, globals, () => abortSignal.aborted);
    if (abortSignal.aborted) return;
    await expect(document.querySelector('dialog')).toBeNull();
    if (isSent) own.refuse(conflict());
    await aWhile();
    await expect(document.querySelector('dialog')).toBeNull();
    await silent();
    // Asked anew, with nothing ticked.
    await expect(await ask()).not.toBeChecked();
    await expect(publish).toHaveBeenCalledTimes(isSent ? 1 : 0);
  },
});
export const DialogForSomebodyElse = asked(other, false);
export const DialogAfterSigningInAgain = asked(admin, false);
export const ConfirmedForSomebodyElse = asked(other, true);
/** The page stays open here, as in W3: only the change of the owner can close the question. */
export const DialogOnAPageTakenOver: Story = {
  beforeEach: asked(other, false).beforeEach,
  play: async ({ globals }) => {
    const { t, opened } = pageOf(globals);
    await opened();
    boundaryWorks.claim(admin.id);
    const name = t('admin.boundary.publish.action');
    await userEvent.click(await screen.findByRole('button', { name }));
    await userEvent.click(await screen.findByRole('checkbox'));
    await expect(document.querySelector('dialog')).not.toBeNull();
    boundaryWorks.claim(other.id);
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await userEvent.click(await screen.findByRole('button', { name }));
    await expect(await screen.findByRole('checkbox')).not.toBeChecked();
    await expect(publish).not.toHaveBeenCalled();
  },
};

/** stage3-boundary-publish AC-09 AC-10 G-7: said once, by the page of the same person that is open. */
const leftWhile = (how: 'discard' | 'publish', failure: () => Error): Story => ({
  beforeEach: () => {
    renew();
    confirmed = waiting<CityBoundaryPublication>();
    publish.mockReset().mockReturnValue(confirmed.promise);
    spyOn(api, 'publishBoundaryDraft').mockImplementation(publish);
    discard.mockReturnValue(answer.promise);
    read.mockResolvedValue(smallSaved(1, { [WEST]: savedWest }));
  },
  play: async ({ globals }) => {
    const { t, opened, inDialog } = pageOf(globals);
    const request = how === 'publish' ? confirmed : answer;
    const page = `/cities/${adminCityA.id}/district-boundaries`;
    await opened();
    boundaryWorks.claim(admin.id);
    const action = t(`admin.boundary.${how}.action`);
    await userEvent.click(await screen.findByRole('button', { name: action }));
    await inDialog(how === 'publish' ? t('admin.boundary.publish.confirm') : action);
    await goTo('/help');
    request.refuse(failure());
    await waitFor(() => expect(boundaryWorks.left(adminCityA.id)).toBeDefined());
    await goTo(page);
    const text = how === 'publish' ? t('admin.boundary.publish.refused') : t('problem.temporary');
    await expect(await screen.findByText(text)).toBeVisible();
    await expect(screen.getAllByText(text)).toHaveLength(1);
    await goTo('/help');
    await goTo(page);
    await opened();
    await aWhile();
    await expect(screen.queryByText(text)).toBeNull();
    await expect((how === 'publish' ? publish : discard).mock.calls).toHaveLength(1);
  },
});
export const DiscardFailedAfterLeaving = leftWhile(
  'discard',
  () => new ApiError(503, 'SERVICE_UNAVAILABLE'),
);
export const ConfirmationRefusedAfterLeaving = leftWhile('publish', conflict);

/** stage3-district-follow AC-11 ADM-04: the question and its answer are of one person. */
const followed = fn<typeof api.followOpenStreetMap>();
let stored = waiting<void>();
const followable = (): BoundaryDraft => {
  const data = small();
  const edited = { version: 5, canFollow: true, neighbourIds: [] };
  return {
    ...data,
    districts: data.districts.map((it) => (it.districtId === WEST ? { ...it, edited } : it)),
  };
};
const beforeFollowing = () => {
  stored = waiting<void>();
  followed.mockReset().mockReturnValue(stored.promise);
  spyOn(api, 'followOpenStreetMap').mockImplementation(followed);
  read.mockImplementation(() => Promise.resolve(followable()));
};
const askToFollow = async (globals: Globals) => {
  const name = new RegExp(`^${texts(globals)('admin.boundary.follow.action')}: `);
  await userEvent.click(await screen.findByRole('button', { name }));
  await waitFor(() => expect(document.querySelector('dialog')).not.toBeNull());
};
/** None of the ends of it is told. */
const nothingFollowed = async (globals: Globals) => {
  const t = texts(globals);
  const { en, uk } = small().districts[0]!.name;
  for (const text of [
    ...[t('admin.boundary.follow.done', { district: nameIn(globals, { en, uk }) })],
    ...(['refused', 'busy', 'noAnswer'] as const).map((key) => t(`admin.boundary.follow.${key}`)),
  ]) {
    await expect(screen.queryByText(text)).toBeNull();
  }
};
const nameIn = (globals: Globals, name: { uk: string; en: string }) =>
  globals.locale === 'en' ? name.en : name.uk;
export const FollowDialogOnAPageTakenOver: Story = {
  beforeEach: beforeFollowing,
  play: async ({ globals }) => {
    await pageOf(globals).opened();
    boundaryWorks.claim(admin.id);
    await askToFollow(globals);
    boundaryWorks.claim(other.id);
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    await aWhile();
    await expect(followed).not.toHaveBeenCalled();
  },
};
export const FollowedForSomebodyElse: Story = {
  beforeEach: beforeFollowing,
  play: async ({ globals }) => {
    const { t, opened, inDialog } = pageOf(globals);
    const own = stored;
    await opened();
    boundaryWorks.claim(admin.id);
    await askToFollow(globals);
    await inDialog(t('admin.boundary.follow.confirm'));
    await expect(followed).toHaveBeenCalledTimes(1);
    boundaryWorks.claim(other.id);
    await waitFor(() => expect(document.querySelector('dialog')).toBeNull());
    const readings = read.mock.calls.length;
    own.give();
    await aWhile();
    await nothingFollowed(globals);
    await expect(read).toHaveBeenCalledTimes(readings);
    await expect(boundaryWorks.left(adminCityA.id)).toBeUndefined();
    await expect(followed).toHaveBeenCalledTimes(1);
  },
};
export const FollowedAfterLeaving: Story = {
  beforeEach: beforeFollowing,
  play: async ({ globals }) => {
    const { t, opened, inDialog } = pageOf(globals);
    const own = stored;
    const page = `/cities/${adminCityA.id}/district-boundaries`;
    await opened();
    boundaryWorks.claim(admin.id);
    await askToFollow(globals);
    await inDialog(t('admin.boundary.follow.confirm'));
    await goTo('/help');
    own.give();
    await waitFor(() => expect(boundaryWorks.left(adminCityA.id)).toBeDefined());
    await goTo(page);
    const district = nameIn(globals, small().districts[0]!.name);
    const text = t('admin.boundary.follow.done', { district });
    await expect(await screen.findByText(text)).toBeVisible();
    await expect(screen.getAllByText(text)).toHaveLength(1);
    await goTo('/help');
    await goTo(page);
    await opened();
    await aWhile();
    await expect(screen.queryByText(text)).toBeNull();
    await expect(followed).toHaveBeenCalledTimes(1);
  },
};

endQuietly(
  SavedForSomebodyElse,
  RefusedWhileNobodyKnowsWho,
  SavedWhileNobodyKnowsWho,
  TakenOverInAReading,
  TakenOverInOpening,
  DiscardedForSomebodyElse,
  DiscardRefusedForSomebodyElse,
  SamePersonAgain,
  NotToldToSomebodyElse,
  DialogForSomebodyElse,
  DialogAfterSigningInAgain,
  ConfirmedForSomebodyElse,
  DialogOnAPageTakenOver,
  DiscardFailedAfterLeaving,
  ConfirmationRefusedAfterLeaving,
  FollowDialogOnAPageTakenOver,
  FollowedForSomebodyElse,
  FollowedAfterLeaving,
);
