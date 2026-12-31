import type { Locale } from './template-texts.ts';

interface ThresholdText {
  /** The name of the unit follows. */
  readonly subject: string;
  readonly intro: string;
  readonly lines: Readonly<Record<'unit' | 'share' | 'threshold', string>>;
  readonly link: string;
  readonly closing: readonly string[];
}

export const thresholdTexts: Record<Locale, ThresholdText> = {
  uk: {
    subject: 'Перевищено поріг прострочення',
    intro: 'Частка прострочених звернень підрозділу перевищила його поріг.',
    lines: { unit: 'Підрозділ', share: 'Прострочено серед активних', threshold: 'Поріг' },
    link: 'Відкрити статистику',
    closing: [
      'На сторінці показано поточний стан, тому цифри можуть відрізнятися. Щоб її побачити, увійдіть до порталу.',
      'Новий лист про цей підрозділ може надійти лише після того, як частка перестане перевищувати поріг.',
      'Ви отримали цей лист, бо маєте роль контролера в цьому місті.',
    ],
  },
  en: {
    subject: 'Overdue threshold exceeded',
    intro: 'The share of overdue complaints of a unit went above its threshold.',
    lines: { unit: 'Unit', share: 'Overdue among active', threshold: 'Threshold' },
    link: 'Open the statistics',
    closing: [
      'The page shows the present state, so the figures can differ. Sign in to the portal to see it.',
      'Another email about this unit can come only after its share is no longer above the threshold.',
      'You receive this because you are a controller of this city.',
    ],
  },
};
