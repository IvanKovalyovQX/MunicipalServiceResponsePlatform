import type { AdminRejectionReason, Locale, LocalizedText } from '@msrp/contracts';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { rowOf, spam, texts } from './story-kit.tsx';

interface Shown {
  readonly canvasElement: HTMLElement;
  readonly globals: Record<string, unknown>;
}

/** The page as an admin meets it, in the language of the story. */
export function open({ canvasElement, globals }: Shown) {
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
    (await canvas.findAllByRole('rowheader')).map(({ textContent }) => textContent);
  const card = (name: LocalizedText) => rowOf(canvasElement, name[locale]);
  return {
    ...{ t, canvas, locale, button, addButton, inDialog, field, typeNames, press, finished },
    ...{ heading, names, card },
  };
}
