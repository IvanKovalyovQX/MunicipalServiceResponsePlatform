import type { ComplaintTemplate } from '@msrp/contracts/internal';
import type { Locale } from './template-texts.ts';

export type DetailLine =
  'number' | 'category' | 'object' | 'submitted' | 'resolved' | 'rejected' | 'reason';

interface ComplaintText {
  /** `{number}` is replaced. */
  readonly subject: string;
  readonly intro: string;
  readonly link: string;
  readonly closing: readonly string[];
}

interface ComplaintDictionary {
  readonly dates: string;
  readonly lines: Record<DetailLine, string>;
  readonly templates: Record<ComplaintTemplate, ComplaintText>;
}

/** The lines of each email in their order (spec 4.5). The same in both languages. */
export const detailLines: Record<ComplaintTemplate, readonly DetailLine[]> = {
  'complaint-received': ['number', 'category', 'object', 'submitted'],
  'complaint-closed-author': ['number', 'category', 'object', 'submitted', 'resolved'],
  'complaint-closed-subscriber': ['category', 'object', 'submitted', 'resolved'],
  'complaint-rejected-author': ['number', 'category', 'object', 'submitted', 'rejected', 'reason'],
  'complaint-rejected-subscriber': ['category', 'submitted', 'rejected', 'reason'],
};

const following = {
  uk: 'Ви отримали цей лист, бо стежите за цим зверненням. Припинити це можна на сторінці звернення.',
  en: 'You receive this because you follow this complaint. You can stop on its page.',
};

export const complaintTexts: Record<Locale, ComplaintDictionary> = {
  uk: {
    dates: 'uk-UA',
    lines: {
      number: 'Номер звернення',
      category: 'Категорія',
      object: 'Об’єкт',
      submitted: 'Подано',
      resolved: 'Вирішено',
      rejected: 'Відхилено',
      reason: 'Причина',
    },
    templates: {
      'complaint-received': {
        subject: 'Ваше звернення № {number} отримано',
        intro: 'Ми отримали ваше звернення.',
        link: 'Відкрити ваше звернення',
        closing: ['Ми повідомимо вам про результат листом.'],
      },
      'complaint-closed-author': {
        subject: 'Ваше звернення № {number} вирішено',
        intro: 'Ваше звернення вирішено.',
        link: 'Переглянути результат і докази виконання',
        closing: ['Повна відповідь є на сторінці звернення.'],
      },
      'complaint-closed-subscriber': {
        subject: 'Звернення, за яким ви стежите, вирішено',
        intro: 'Звернення, за яким ви стежите, вирішено.',
        link: 'Переглянути результат і докази виконання',
        closing: [following.uk],
      },
      'complaint-rejected-author': {
        subject: 'Ваше звернення № {number} відхилено',
        intro: 'Ваше звернення відхилено.',
        link: 'Відкрити ваше звернення',
        closing: ['Повна відповідь є на сторінці звернення.'],
      },
      'complaint-rejected-subscriber': {
        subject: 'Звернення, за яким ви стежите, відхилено',
        intro: 'Звернення, за яким ви стежите, відхилено.',
        link: 'Відкрити сторінку звернення',
        closing: ['Щоб побачити сторінку, увійдіть.', following.uk],
      },
    },
  },
  en: {
    dates: 'en-GB',
    lines: {
      number: 'Complaint number',
      category: 'Category',
      object: 'Object',
      submitted: 'Submitted',
      resolved: 'Resolved',
      rejected: 'Rejected',
      reason: 'Reason',
    },
    templates: {
      'complaint-received': {
        subject: 'Your complaint No. {number} was received',
        intro: 'We have received your complaint.',
        link: 'Open your complaint',
        closing: ['We will email you about the outcome.'],
      },
      'complaint-closed-author': {
        subject: 'Your complaint No. {number} was resolved',
        intro: 'Your complaint has been resolved.',
        link: 'View the result and the evidence',
        closing: ['The full answer is on the complaint page.'],
      },
      'complaint-closed-subscriber': {
        subject: 'A complaint you follow was resolved',
        intro: 'A complaint you follow has been resolved.',
        link: 'View the result and the evidence',
        closing: [following.en],
      },
      'complaint-rejected-author': {
        subject: 'Your complaint No. {number} was rejected',
        intro: 'Your complaint has been rejected.',
        link: 'Open your complaint',
        closing: ['The full answer is on the complaint page.'],
      },
      'complaint-rejected-subscriber': {
        subject: 'A complaint you follow was rejected',
        intro: 'A complaint you follow has been rejected.',
        link: 'Open the complaint page',
        closing: ['Sign in to see the page.', following.en],
      },
    },
  },
};
