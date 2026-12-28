import type { AdminRejectionReason, Locale, LocalizedText } from '@msrp/contracts';
import { helpArticle } from '@msrp/ui/help';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, fn, mocked, spyOn, userEvent, waitFor, within } from 'storybook/test';
import { ReasonsPage } from './reasons.tsx';
import { api } from './session.ts';
import {
  admin,
  answerAs,
  cityA,
  duplicate,
  failsWith,
  fakeReasons,
  inPanel,
  never,
  person,
  ready,
  spam,
  texts,
  tooLittle,
  WholePanel,
  expectHelp,
  unreadable,
} from './story-kit.tsx';

const PAGE = `/cities/${cityA.id}/rejection-reasons`;
const meta: Meta<typeof ReasonsPage> = {
  title: 'Admin/Rejection reasons',
  component: ReasonsPage,
  decorators: [inPanel],
  parameters: { path: PAGE, help: 'rejection-reasons' },
  afterEach: expectHelp,
  args: { person, cityId: cityA.id, cities: ready([cityA]), api: fakeReasons() },
};
export default meta;
type Story = StoryObj<typeof ReasonsPage>;
type Context = Parameters<NonNullable<Story['play']>>[0];

const PRIVATE = { uk: 'Приватна територія', en: 'Private property' };
const ADVERTISING = { uk: 'Небажана реклама', en: 'Unsolicited advertising' };
const DOWN = failsWith(502, 'UPSTREAM_UNAVAILABLE');
const LAST = failsWith(409, 'CONFLICT', { errors: [{ field: 'enabled', reason: 'INVALID' }] });

/** The page as an admin meets it, in the language of the story. */
function open({ canvasElement, globals }: Pick<Context, 'canvasElement' | 'globals'>) {
  const t = texts(globals);
  const canvas = within(canvasElement);
  const locale: Locale = globals.locale === 'en' ? 'en' : 'uk';
  const button = (action: 'edit' | 'disable' | 'enable', { name }: AdminRejectionReason = spam) =>
    canvas.findByRole('button', { name: `${t(`admin.${action}`)}: ${name[locale]}` });
  const addButton = () => canvas.findByRole('button', { name: t('admin.reasons.add') });
  const inDialog = async () => within(await canvas.findByRole('dialog'));
  const field = async (language: keyof LocalizedText) =>
    (await inDialog()).getByRole('textbox', {
      name: t(language === 'uk' ? 'admin.nameUk' : 'admin.nameEn'),
    });
  const typeNames = async (name: LocalizedText) => {
    for (const language of ['uk', 'en'] as const) {
      await userEvent.clear(await field(language));
      if (name[language]) await userEvent.type(await field(language), name[language]);
    }
  };
  const press = async (key: 'admin.save' | 'admin.disable' | 'common.cancel') =>
    userEvent.click((await inDialog()).getByRole('button', { name: t(key) }));
  /** Announced, and the dialog is gone. */
  const finished = async (text: string) => {
    const message = await canvas.findByText(text);
    await expect(message.closest('[role=status]')).not.toBeNull();
    await waitFor(() => expect(canvasElement.querySelector('dialog')).toBeNull());
  };
  const heading = () => canvas.getByRole('heading', { level: 1 });
  const names = async () =>
    (await canvas.findAllByRole('article')).map(
      (card) => within(card).getByRole('heading').textContent,
    );
  const card = (name: LocalizedText) => canvas.findByRole('article', { name: name[locale] });
  return {
    ...{ t, canvas, locale, button, addButton, inDialog, field, typeNames, press, finished },
    ...{ heading, names, card },
  };
}

/** AC-02: the notes, every reason in its order with its state in words, and what can be done. */
export const Shown: Story = {
  play: async (context) => {
    const { t, canvas, locale, heading, names, card } = open(context);
    const city = cityA.name[locale];
    await expect(heading()).toHaveTextContent(t('admin.reasons.title', { city }));
    await expect(canvas.getByText(t('admin.reasons.seen'))).toBeVisible();
    await expect(canvas.getByText(t('admin.reasons.solved'))).toBeVisible();
    await expect(await names()).toEqual([spam, duplicate, tooLittle].map((it) => it.name[locale]));
    for (const { name, enabled } of [spam, duplicate]) {
      await expect(await card(name)).toHaveTextContent(
        t(enabled ? 'admin.enabled' : 'admin.disabled'),
      );
      const buttons = within(await card(name)).getAllByRole('button');
      await expect(buttons.map(({ textContent }) => textContent)).toEqual([
        ...[t('admin.edit'), t(enabled ? 'admin.disable' : 'admin.enable')],
      ]);
      for (const it of buttons) await expect(it).toHaveAccessibleName(new RegExp(name[locale]));
    }
    const links = within(canvas.getByRole('main')).getAllByRole('link');
    await expect(links.map(({ textContent }) => textContent)).toEqual([
      t('help.link', { title: helpArticle(locale, 'rejection-reasons').title }),
      ...[t('admin.allCities'), t('admin.departments.categoriesLink')],
      ...[t('admin.departments.link'), t('admin.routes.link'), t('admin.settings.link')],
      t('admin.reasons.link'),
    ]);
    await expect(links.map((link) => link.getAttribute('aria-current'))).toEqual([
      ...[null, null, null, null, null, null, 'page'],
    ]);
  },
};
export const Loading: Story = { args: { api: fakeReasons([], { listReasons: never }) } };
export const CitiesLoading: Story = { args: { cities: { status: 'loading' } } };
export const CitiesFailed: Story = { args: { cities: unreadable } };
export const Empty: Story = {
  args: { api: fakeReasons([]) },
  play: async (context) => {
    const { t, canvas, addButton } = open(context);
    await expect(await canvas.findByText(t('admin.reasons.none'))).toBeVisible();
    await expect(await addButton()).toBeVisible();
  },
};
const down = { isDown: true };
export const Failed: Story = {
  args: {
    api: fakeReasons([], {
      listReasons: () => (down.isDown ? DOWN() : Promise.resolve([spam])),
    }),
  },
  beforeEach: () => {
    down.isDown = true;
  },
  play: async (context) => {
    const { t, canvas, locale, names } = open(context);
    const retry = await canvas.findByRole('button', { name: t('state.retry') });
    await expect(canvas.getByRole('alert')).toHaveTextContent(t('problem.temporary'));
    await expectHelp(context);
    down.isDown = false;
    await userEvent.click(retry);
    await expect(await names()).toEqual([spam.name[locale]]);
  },
};
const expectUnknown = async (context: Context) => {
  const { t, canvas, heading } = open(context);
  await waitFor(() => expect(heading()).toHaveTextContent(t('admin.unknownCity')));
  await expect(canvas.getByRole('link', { name: t('admin.allCities') })).toBeVisible();
};
export const UnknownCity: Story = {
  parameters: { help: 'header' },
  args: { cityId: '00000000-0000-4000-8000-000000000000' },
  play: expectUnknown,
};
/** The city was switched off after the page was opened. */
const switchedOff = { isOff: false };
export const UnpublishedOnSave: Story = {
  parameters: { help: 'header' },
  args: {
    api: fakeReasons([], {
      listReasons: () =>
        switchedOff.isOff ? failsWith(404, 'NOT_FOUND')() : Promise.resolve([spam]),
      changeReason: () => {
        switchedOff.isOff = true;
        return failsWith(404, 'NOT_FOUND')();
      },
    }),
  },
  beforeEach: () => {
    switchedOff.isOff = false;
  },
  play: async (context) => {
    const { button, press } = open(context);
    await userEvent.click(await button('edit'));
    await press('admin.save');
    await expectUnknown(context);
  },
};

/** AC-03: last in the list, and the message names it. "Cancel" before that changes nothing. */
export const Added: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const page = open(context);
    const { t, locale, addButton, inDialog, field, typeNames, press, finished, names } = page;
    await userEvent.click(await addButton());
    await press('common.cancel');
    await expect(await addButton()).toHaveFocus();
    await userEvent.click(await addButton());
    await expect((await inDialog()).getByRole('heading')).toHaveTextContent(
      t('admin.reasons.newTitle'),
    );
    await expect((await inDialog()).queryByText(t('admin.reasons.newName'))).toBeNull();
    await expect(await field('uk')).toHaveAttribute('lang', 'uk');
    await expect(await field('en')).toHaveAttribute('lang', 'en');
    await typeNames(PRIVATE);
    await press('admin.save');
    await finished(t('admin.reasons.added', { name: PRIVATE[locale] }));
    await expect((await names()).at(-1)).toBe(PRIVATE[locale]);
    await expect(await addButton()).toHaveFocus();
    await expect(context.args.api.addReason).toHaveBeenCalledTimes(1);
    await expect(context.args.api.addReason).toHaveBeenCalledWith(cityA.id, { name: PRIVATE });
  },
};

const wrong = (
  uk: 'REQUIRED' | 'TOO_SHORT' | 'REUSED',
  en: 'INVALID' | 'TOO_LONG' | 'REUSED',
): Story => ({
  args: {
    api: fakeReasons(undefined, {
      addReason: failsWith(uk === 'REUSED' ? 409 : 400, 'VALIDATION_FAILED', {
        errors: [
          { field: 'name.uk', reason: uk },
          { field: 'name.en', reason: en },
        ],
      }),
    }),
  },
  play: async (context) => {
    const { t, addButton, field, typeNames, press } = open(context);
    const text = {
      ...{ REQUIRED: t('fieldError.REQUIRED'), INVALID: t('fieldError.INVALID') },
      ...{ TOO_SHORT: t('admin.nameShort'), TOO_LONG: t('admin.nameLong') },
      REUSED: t('admin.reasons.reused'),
    };
    await userEvent.click(await addButton());
    await typeNames(PRIVATE);
    await press('admin.save');
    await waitFor(async () => expect(await field('uk')).toHaveFocus());
    await expect(await field('uk')).toHaveAccessibleDescription(text[uk]);
    await expect(await field('en')).toHaveAccessibleDescription(text[en]);
    await expect(await field('uk')).toHaveValue(PRIVATE.uk);
    await expect(await field('en')).toHaveValue(PRIVATE.en);
  },
});
/** AC-04: what is wrong stands at its field, the first one has the focus and nothing is lost. */
export const FieldErrors = wrong('REQUIRED', 'TOO_LONG');
export const ShortAndInvalid = wrong('TOO_SHORT', 'INVALID');
export const UsedNames = wrong('REUSED', 'REUSED');
/** AC-04: 81 characters can be typed, so that the server can say what is wrong with them. */
export const ExactLimits: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { locale, addButton, typeNames, press, names } = open(context);
    const name = { uk: 'Ї'.repeat(81), en: 'ab' };
    await userEvent.click(await addButton());
    await typeNames(name);
    await press('admin.save');
    await waitFor(async () => expect((await names()).at(-1)).toBe(name[locale]));
    await expect(context.args.api.addReason).toHaveBeenCalledWith(cityA.id, { name });
  },
};

/** AC-05, AC-NFR-01: the note, the version that was seen, and the focus back on the button. */
export const Renamed: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, locale, button, inDialog, typeNames, press, finished, card } = open(context);
    await userEvent.click(await button('edit'));
    const dialog = await inDialog();
    await expect(dialog.getByRole('heading')).toHaveTextContent(t('admin.reasons.editTitle'));
    await expect(dialog.getByText(t('admin.reasons.newName'))).toBeVisible();
    await typeNames(ADVERTISING);
    await press('admin.save');
    await finished(t('admin.saved', { name: ADVERTISING[locale] }));
    await expect(await card(ADVERTISING)).toHaveTextContent(t('admin.enabled'));
    await expect(await button('edit', { ...spam, name: ADVERTISING })).toHaveFocus();
    await expect(context.args.api.changeReason).toHaveBeenCalledWith(spam.id, {
      ...{ version: 1, name: ADVERTISING, enabled: true },
    });
  },
};
/** AC-08: a disabled reason keeps its state when it is saved without a change. */
export const SavedUnchanged: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, locale, button, press, finished, card } = open(context);
    await userEvent.click(await button('edit', duplicate));
    await press('admin.save');
    await finished(t('admin.saved', { name: duplicate.name[locale] }));
    await expect(await card(duplicate.name)).toHaveTextContent(t('admin.disabled'));
    await expect(context.args.api.changeReason).toHaveBeenCalledWith(duplicate.id, {
      ...{ version: 1, name: duplicate.name, enabled: false },
    });
  },
};
export const DisableCancelled: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, canvas, locale, button, inDialog, press } = open(context);
    await userEvent.click(await button('disable'));
    const dialog = await inDialog();
    await expect(dialog.getByRole('heading')).toHaveTextContent(t('admin.reasons.disableTitle'));
    await expect(
      dialog.getByText(t('admin.reasons.disableText', { name: spam.name[locale] })),
    ).toBeVisible();
    await press('common.cancel');
    await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
    await expect(await button('disable')).toHaveFocus();
    await expect(context.args.api.changeReason).not.toHaveBeenCalled();
  },
};
/** AC-06, AC-NFR-01: with the keyboard. The button that was used is gone afterwards. */
export const Disabled: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, locale, button, inDialog, finished, heading } = open(context);
    (await button('disable')).focus();
    await userEvent.keyboard('{Enter}');
    await expect((await inDialog()).getByRole('heading')).toHaveFocus();
    await userEvent.tab();
    await userEvent.tab();
    await userEvent.keyboard('{Enter}');
    await finished(t('admin.reasons.wasDisabled', { name: spam.name[locale] }));
    await button('enable');
    await waitFor(() => expect(heading()).toHaveFocus());
    await expect(context.args.api.changeReason).toHaveBeenCalledWith(spam.id, {
      ...{ version: 1, name: spam.name, enabled: false },
    });
  },
};
/** AC-07: the server refuses, the dialog says why, and the list behind it is read again. */
export const LastEnabled: Story = {
  args: { api: fakeReasons(undefined, { changeReason: fn(LAST) }) },
  play: async (context) => {
    const { t, button, inDialog, press } = open(context);
    const { listReasons } = context.args.api;
    await userEvent.click(await button('disable'));
    const reads = mocked(listReasons).mock.calls.length;
    await press('admin.disable');
    const alert = await (await inDialog()).findByRole('alert');
    await expect(alert).toHaveTextContent(t('admin.reasons.lastEnabled'));
    await waitFor(() => expect(alert).toHaveFocus());
    await waitFor(() => expect(listReasons).toHaveBeenCalledTimes(reads + 1));
    await press('common.cancel');
    await expect(await button('disable')).toHaveFocus();
  },
};
/** AC-06: without a confirmation, and in its old place. */
export const Enabled: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, canvas, locale, button, finished, heading, names } = open(context);
    await userEvent.click(await button('enable', duplicate));
    await expect(canvas.queryByRole('dialog')).toBeNull();
    await finished(t('admin.reasons.wasEnabled', { name: duplicate.name[locale] }));
    await button('disable', duplicate);
    await expect((await names())[1]).toBe(duplicate.name[locale]);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};
export const EnableFailed: Story = {
  args: { api: fakeReasons(undefined, { changeReason: DOWN }) },
  play: async (context) => {
    const { t, button, finished } = open(context);
    await userEvent.click(await button('enable', duplicate));
    await finished(t('problem.temporary'));
    await expect(await button('enable', duplicate)).toHaveFocus();
  },
};

/** AC-04, CR M-1: an enabling that ends closes no dialog that was opened meanwhile. */
const held: (() => void)[] = [];
const slow = fakeReasons();
export const EnabledUnderDialog: Story = {
  args: {
    api: {
      ...slow,
      changeReason: async (id, change) => {
        await new Promise<void>((resolve) => held.push(resolve));
        return slow.changeReason(id, change);
      },
    },
  },
  beforeEach: () => {
    held.length = 0;
    slow.store(duplicate.id, { enabled: false });
  },
  play: async (context) => {
    const { t, canvas, locale, button, addButton, field, typeNames } = open(context);
    await userEvent.click(await button('enable', duplicate));
    await waitFor(() => expect(held).toHaveLength(1));
    await userEvent.click(await addButton());
    await typeNames(PRIVATE);
    held[0]?.();
    const name = duplicate.name[locale];
    await canvas.findByText(t('admin.reasons.wasEnabled', { name }));
    await expect(await field('uk')).toHaveValue(PRIVATE.uk);
    await expect(await field('en')).toHaveValue(PRIVATE.en);
    await expect(await field('en')).toHaveFocus();
  },
};

/** AC-08: a reading in the background replaces neither what is typed nor the version seen. */
const shared = fakeReasons();
export const ReadAgainUnderDialog: Story = {
  args: { api: shared },
  play: async (context) => {
    const { t, locale, button, field, typeNames, press, finished, names } = open(context);
    const known = (await shared.listReasons(cityA.id))[0] ?? spam;
    await userEvent.click(await button('edit', known));
    await typeNames({ uk: 'Мотлох', en: 'Junk' });
    shared.store(spam.id, { name: ADVERTISING });
    const reads = mocked(shared.listReasons).mock.calls.length;
    window.dispatchEvent(new Event('offline'));
    window.dispatchEvent(new Event('online'));
    await waitFor(() =>
      expect(mocked(shared.listReasons).mock.calls.length).toBeGreaterThan(reads),
    );
    await waitFor(async () => expect((await names())[0]).toBe(ADVERTISING[locale]));
    await expect(await field('en')).toHaveValue('Junk');
    await press('admin.save');
    await finished(t('admin.reasons.changed'));
    await expect(shared.changeReason).toHaveBeenLastCalledWith(spam.id, {
      ...{ version: known.version, name: { uk: 'Мотлох', en: 'Junk' }, enabled: true },
    });
    await expect((await names())[0]).toBe(ADVERTISING[locale]);
    // So that the story can be shown again.
    shared.store(spam.id, { name: spam.name });
  },
};
const overtaken = (error: () => Promise<never>, outcome: 'changed' | 'gone'): Story => ({
  args: { api: fakeReasons(undefined, { changeReason: error }) },
  play: async (context) => {
    const { t, button, press, finished } = open(context);
    const { listReasons } = context.args.api;
    await userEvent.click(await button('disable'));
    const reads = mocked(listReasons).mock.calls.length;
    await press('admin.disable');
    await finished(t(`admin.reasons.${outcome}`));
    await expect(listReasons).toHaveBeenCalledTimes(reads + 1);
  },
});
export const ChangedMeanwhile = overtaken(failsWith(409, 'VERSION_CONFLICT'), 'changed');
export const AlreadyGone = overtaken(failsWith(404, 'NOT_FOUND'), 'gone');

/** Spec 4.2: the dialog stays with what was typed, and a repeat says what has happened. */
const answers = { isLost: true };
const lossy = fakeReasons();
export const LostAnswer: Story = {
  args: {
    api: {
      ...lossy,
      addReason: () =>
        answers.isLost
          ? DOWN()
          : failsWith(409, 'CONFLICT', { errors: [{ field: 'name.uk', reason: 'REUSED' }] })(),
    },
  },
  beforeEach: () => {
    answers.isLost = true;
  },
  play: async (context) => {
    const { t, addButton, inDialog, field, typeNames, press } = open(context);
    await userEvent.click(await addButton());
    await typeNames(PRIVATE);
    await press('admin.save');
    await expect(await (await inDialog()).findByRole('alert')).toHaveTextContent(
      t('problem.temporary'),
    );
    await expect(await field('uk')).toHaveValue(PRIVATE.uk);
    answers.isLost = false;
    await press('admin.save');
    await waitFor(async () =>
      expect(await field('uk')).toHaveAccessibleDescription(t('admin.reasons.reused')),
    );
  },
};
/** AC-08: also when the next attempt fails in its dialog. */
const once = { isUsed: false };
const working = fakeReasons();
export const MessageGoesOnNextAttempt: Story = {
  args: {
    api: {
      ...working,
      changeReason: (id, change) => {
        if (once.isUsed) return DOWN();
        once.isUsed = true;
        return working.changeReason(id, change);
      },
    },
  },
  beforeEach: () => {
    once.isUsed = false;
  },
  play: async (context) => {
    const { t, canvas, locale, button, inDialog, press, finished } = open(context);
    const saved = t('admin.saved', { name: spam.name[locale] });
    await userEvent.click(await button('edit'));
    await press('admin.save');
    await finished(saved);
    await userEvent.click(await button('edit'));
    await expect(canvas.getByText(saved)).toBeVisible();
    await press('admin.save');
    await expect(await (await inDialog()).findByRole('alert')).toHaveTextContent(
      t('problem.temporary'),
    );
    await expect(canvas.queryByText(saved)).toBeNull();
  },
};
/** Escape and "Cancel" wait for the answer, and a second press sends nothing. */
export const Saving: Story = {
  args: { api: fakeReasons(undefined, { changeReason: fn(never) }) },
  play: async (context) => {
    const { button, inDialog, press } = open(context);
    await userEvent.click(await button('edit'));
    await press('admin.save');
    await press('admin.save');
    await press('common.cancel');
    await inDialog();
    await expect(context.args.api.changeReason).toHaveBeenCalledTimes(1);
  },
};

/** AC-NFR-01: the reason is not in the list that is read afterwards, and neither is its button. */
const removed = { isGone: false };
export const FocusWhenButtonGone: Story = {
  args: {
    api: fakeReasons([], {
      listReasons: () => Promise.resolve(removed.isGone ? [tooLittle] : [duplicate, tooLittle]),
      changeReason: () => {
        removed.isGone = true;
        return failsWith(404, 'NOT_FOUND')();
      },
    }),
  },
  beforeEach: () => {
    removed.isGone = false;
  },
  play: async (context) => {
    const { t, locale, button, finished, names, heading } = open(context);
    (await button('enable', duplicate)).focus();
    await userEvent.keyboard('{Enter}');
    await finished(t('admin.reasons.gone'));
    await expect(await names()).toEqual([tooLittle.name[locale]]);
    await waitFor(() => expect(heading()).toHaveFocus());
  },
};
/** AC-NFR-01: the list cannot be read any more, so the button that opened the dialog is gone. */
const leftWithoutList = (whenRead: 'under the dialog' | 'after it'): Story => {
  let answer: PromiseWithResolvers<void>;
  return {
    args: {
      api: fakeReasons([], {
        listReasons: async () => {
          if (down.isDown) {
            await answer.promise;
            return DOWN();
          }
          return [spam];
        },
      }),
    },
    beforeEach: () => {
      down.isDown = false;
      answer = Promise.withResolvers();
    },
    play: async (context) => {
      const { t, canvas, button, inDialog, heading } = open(context);
      const edit = await button('edit');
      edit.focus();
      down.isDown = true;
      await userEvent.keyboard('{Enter}');
      await inDialog();
      const failed = () => canvas.findByRole('button', { name: t('state.retry'), hidden: true });
      if (whenRead === 'under the dialog') {
        answer.resolve();
        await failed();
      }
      await userEvent.click((await inDialog()).getByRole('button', { name: t('common.cancel') }));
      await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
      if (whenRead === 'after it') {
        await expect(edit).toHaveFocus();
        answer.resolve();
        await failed();
      }
      await waitFor(() => expect(heading()).toHaveFocus());
    },
  };
};
export const ListFailsUnderDialog = leftWithoutList('under the dialog');
export const ListFailsAfterDialog = leftWithoutList('after it');
/** AC-NFR-01: a reason is added, renamed and its dialog left without a pointer. */
export const KeyboardOnly: Story = {
  args: { api: fakeReasons() },
  play: async (context) => {
    const { t, canvas, locale, button, addButton, inDialog, field, finished, names } =
      open(context);
    const { keyboard, tab } = userEvent;
    (await addButton()).focus();
    await keyboard('{Enter}');
    await expect((await inDialog()).getByRole('heading')).toHaveFocus();
    await tab();
    await expect(await field('uk')).toHaveFocus();
    await keyboard(PRIVATE.uk);
    await tab();
    await expect(await field('en')).toHaveFocus();
    await keyboard(`${PRIVATE.en}{Enter}`);
    await finished(t('admin.reasons.added', { name: PRIVATE[locale] }));
    await expect((await names()).at(-1)).toBe(PRIVATE[locale]);
    await expect(await addButton()).toHaveFocus();
    await tab();
    await expect(await button('edit')).toHaveFocus();
    await keyboard('{Enter}');
    const cancel = (await inDialog()).getByRole('button', { name: t('common.cancel') });
    for (let step = 0; step < 3; step++) await tab();
    await expect(cancel).toHaveFocus();
    await keyboard('{Enter}');
    await waitFor(() => expect(canvas.queryByRole('dialog')).toBeNull());
    await expect(await button('edit')).toHaveFocus();
    await tab();
    await expect(await button('disable')).toHaveFocus();
  },
};

const LONG = { uk: 'Щ'.repeat(80), en: 'W'.repeat(80) };
/** AC-NFR-01: nothing is wider than the window, in the list, a dialog and a message. */
export const LongNames: Story = {
  args: {
    api: fakeReasons([
      { ...spam, name: LONG },
      { ...duplicate, name: LONG },
    ]),
  },
  parameters: { windowSize: { width: 360, height: 640 } },
  play: async (context) => {
    await expect(window.innerWidth).toBe(360);
    const { t, canvas, locale, press, finished, inDialog } = open(context);
    const expectFits = async () => {
      const { scrollWidth, clientWidth } = document.documentElement;
      await expect(scrollWidth).toBeLessThanOrEqual(clientWidth);
    };
    const name = `${t('admin.disable')}: ${LONG[locale]}`;
    await userEvent.click(await canvas.findByRole('button', { name }));
    await inDialog();
    const dialog = canvas.getByRole('dialog');
    await expect(dialog.scrollWidth).toBeLessThanOrEqual(dialog.clientWidth);
    await press('admin.disable');
    await finished(t('admin.reasons.wasDisabled', { name: LONG[locale] }));
    await expectFits();
  },
};

/**
 * AC-01, AC-02: the real addresses. Each of the five pages shows the same links. It ends on the
 * categories.
 */
export const Links: Story = {
  parameters: { path: `/cities/${cityA.id}`, help: 'categories' },
  render: () => <WholePanel />,
  beforeEach: () => answerAs(admin),
  play: async (context) => {
    const { t, canvas, locale } = open(context);
    const city = cityA.name[locale];
    const links = [
      t('admin.departments.categoriesLink'),
      ...[t('admin.departments.link'), t('admin.routes.link'), t('admin.settings.link')],
      t('admin.reasons.link'),
    ];
    const titles = [
      ...[t('admin.title', { city }), t('admin.departments.title', { city })],
      ...[t('admin.routes.title', { city }), t('admin.settings.title', { city })],
      t('admin.reasons.title', { city }),
    ];
    await canvas.findByRole('heading', { level: 1, name: titles[0] });
    for (const [index, name] of [...links.entries()].toReversed()) {
      await userEvent.click(await canvas.findByRole('link', { name }));
      const heading = await canvas.findByRole('heading', { level: 1, name: titles[index] });
      await waitFor(() => expect(heading).toHaveFocus());
      const list = within(canvas.getByRole('navigation', { name: city }));
      const shown = list.getAllByRole('link');
      await expect(shown.map(({ textContent }) => textContent)).toEqual(links);
      const current = shown.filter((link) => link.getAttribute('aria-current') === 'page');
      await expect(current.map(({ textContent }) => textContent)).toEqual([name]);
    }
  },
};
/** AC-01: staff who are not platform admins. */
export const NoAccess: Story = {
  parameters: { help: 'none', path: PAGE },
  render: () => <WholePanel />,
  beforeEach: () => answerAs({ ...admin, role: 'PORTAL_ADMIN' }),
  play: async (context) => {
    const { t, canvas } = open(context);
    await canvas.findByRole('heading', { level: 1, name: t('admin.noAccessTitle') });
    await expect(canvas.queryByRole('article')).toBeNull();
  },
};
/** AC-01: from the address that was asked for through both steps. */
export const AfterSignIn: Story = {
  parameters: { path: PAGE },
  render: () => <WholePanel />,
  beforeEach: () => {
    const restore = answerAs(null);
    const signIn = spyOn(api, 'signIn').mockResolvedValue({ next: 'VERIFY' });
    return () => {
      signIn.mockRestore();
      restore();
    };
  },
  play: async (context) => {
    const { t, canvas, locale, names } = open(context);
    await userEvent.type(await canvas.findByLabelText(t('field.email')), 'pl@example.test');
    await userEvent.type(canvas.getByLabelText(t('field.password')), 'some password{Enter}');
    await userEvent.type(await canvas.findByLabelText(t('portal.setup.code')), '123456{Enter}');
    const title = t('admin.reasons.title', { city: cityA.name[locale] });
    await canvas.findByRole('heading', { level: 1, name: title });
    await expect(await names()).toHaveLength(3);
  },
};
