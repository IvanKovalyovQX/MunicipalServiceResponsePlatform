import type { EmailTemplate, Notice } from '@msrp/contracts/internal';

export type Locale = Notice['locale'];

export interface EmailText {
  readonly subject: string;
  readonly intro: readonly string[];
  /** Text of the main link. The email cannot be sent without that link. */
  readonly primary?: string;
  readonly secondary?: string;
  /** The main link works once and for a limited time, which the email must state. */
  readonly oneTime?: true;
  readonly closing?: string;
}

interface Dictionary {
  readonly appName: string;
  readonly reason: string;
  readonly validity: (hours: number) => string;
  readonly templates: Record<EmailTemplate, EmailText>;
}

const ukHours = new Intl.PluralRules('uk');
const enHours = new Intl.PluralRules('en');

/** A missing language or template is a type error. */
export const texts: Record<Locale, Dictionary> = {
  uk: {
    appName: 'Міські звернення',
    reason: 'Причина',
    validity: (hours) =>
      `Посилання діє протягом ${hours} ${ukHours.select(hours) === 'one' ? 'години' : 'годин'} і спрацює лише один раз.`,
    templates: {
      'email-confirmation': {
        subject: 'Підтвердьте адресу електронної пошти',
        intro: [
          'Вітаємо! Цю адресу вказали під час реєстрації.',
          'Щоб завершити реєстрацію, підтвердьте адресу.',
        ],
        primary: 'Підтвердити адресу',
        oneTime: true,
        closing: 'Якщо ви не реєструвалися, просто проігноруйте цей лист.',
      },
      'account-exists': {
        subject: 'У вас уже є обліковий запис',
        intro: [
          'Хтось спробував зареєструватися з цією адресою, але для неї вже є обліковий запис.',
          'Якщо це були ви, увійдіть або відновіть пароль.',
        ],
        primary: 'Увійти',
        secondary: 'Відновити пароль',
        closing: 'Якщо це були не ви, нічого робити не потрібно: обліковий запис не змінено.',
      },
      'password-reset': {
        subject: 'Відновлення пароля',
        intro: ['Ми отримали запит на відновлення пароля до вашого облікового запису.'],
        primary: 'Встановити новий пароль',
        oneTime: true,
        closing: 'Якщо ви не надсилали запит, проігноруйте цей лист: пароль не зміниться.',
      },
      'staff-access-approved': {
        subject: 'Ваш запит на доступ схвалено',
        intro: [
          'Ваш запит на доступ до службового порталу схвалено.',
          'Щоб почати роботу, встановіть пароль.',
        ],
        primary: 'Встановити пароль',
        oneTime: true,
        closing: 'Якщо строк дії посилання мине, скористайтеся відновленням пароля на порталі.',
      },
      'staff-access-rejected': {
        subject: 'Ваш запит на доступ відхилено',
        intro: ['Ваш запит на доступ до службового порталу відхилено.'],
        primary: 'Подати новий запит',
      },
      'staff-account-exists': {
        subject: 'У вас уже є службовий обліковий запис',
        intro: [
          'Ми отримали запит на доступ до службового порталу з цією адресою, але для неї вже є обліковий запис.',
        ],
        primary: 'Увійти до порталу',
        closing:
          'Якщо запит надіслали не ви, нічого робити не потрібно: обліковий запис не змінено.',
      },
      'staff-request-pending': {
        subject: 'Ваш запит на доступ уже розглядається',
        intro: [
          'Ми отримали ще один запит на доступ до службового порталу з цією адресою. Попередній запит досі розглядається, тому новий не створено.',
          'Ми повідомимо про рішення листом.',
        ],
        closing: 'Якщо запит надіслали не ви, просто проігноруйте цей лист.',
      },
      'staff-password-reset': {
        subject: 'Відновлення пароля до службового порталу',
        intro: ['Ми отримали запит на відновлення пароля до службового порталу.'],
        primary: 'Встановити новий пароль',
        oneTime: true,
        closing: 'Якщо ви не надсилали запит, проігноруйте цей лист: пароль не зміниться.',
      },
    },
  },
  en: {
    appName: 'City complaints',
    reason: 'Reason',
    validity: (hours) =>
      `The link is valid for ${hours} ${enHours.select(hours) === 'one' ? 'hour' : 'hours'} and works only once.`,
    templates: {
      'email-confirmation': {
        subject: 'Confirm your email address',
        intro: [
          'Welcome! This address was entered during registration.',
          'To finish registering, confirm the address.',
        ],
        primary: 'Confirm the address',
        oneTime: true,
        closing: 'If you did not register, you can ignore this email.',
      },
      'account-exists': {
        subject: 'You already have an account',
        intro: [
          'Someone tried to register with this address, but it already has an account.',
          'If it was you, sign in or reset your password.',
        ],
        primary: 'Sign in',
        secondary: 'Reset the password',
        closing: 'If it was not you, there is nothing to do: the account has not changed.',
      },
      'password-reset': {
        subject: 'Password reset',
        intro: ['We received a request to reset the password of your account.'],
        primary: 'Set a new password',
        oneTime: true,
        closing: 'If you did not ask for this, ignore this email: the password will not change.',
      },
      'staff-access-approved': {
        subject: 'Your access request was approved',
        intro: [
          'Your request for access to the service portal was approved.',
          'To start working, set a password.',
        ],
        primary: 'Set a password',
        oneTime: true,
        closing: 'If the link expires, use password recovery on the portal.',
      },
      'staff-access-rejected': {
        subject: 'Your access request was rejected',
        intro: ['Your request for access to the service portal was rejected.'],
        primary: 'Submit a new request',
      },
      'staff-account-exists': {
        subject: 'You already have a staff account',
        intro: [
          'We received a request for access to the service portal with this address, but it already has an account.',
        ],
        primary: 'Sign in to the portal',
        closing: 'If it was not you, there is nothing to do: the account has not changed.',
      },
      'staff-request-pending': {
        subject: 'Your access request is already being reviewed',
        intro: [
          'We received another request for access to the service portal with this address. The earlier request is still being reviewed, so a new one was not created.',
          'We will email you the decision.',
        ],
        closing: 'If it was not you, you can ignore this email.',
      },
      'staff-password-reset': {
        subject: 'Password reset for the service portal',
        intro: ['We received a request to reset your password for the service portal.'],
        primary: 'Set a new password',
        oneTime: true,
        closing: 'If you did not ask for this, ignore this email: the password will not change.',
      },
    },
  },
};
