import { expect, test } from 'vitest';
import { createI18n } from './index.ts';

const TEXTS = {
  en: {
    downloadCsv: 'Download CSV',
    downloadXlsx: 'Download XLSX',
    downloadPdf: 'Download PDF',
    preparingPdf: 'The PDF is being made.',
    page: 'Page {{page}} of {{pages}}',
    failed: 'The file could not be made. Try again.',
    createdAt: 'File created {{time}}',
    nameUnavailable: 'Name unavailable',
    refreshFailed: 'The latest refresh failed. These figures were read before it.',
    section: 'Section',
    name: 'Name',
    rejected: 'Rejected',
    averageHours: 'Average resolution time, hours',
    onTime: 'Resolved on time',
    reopened: 'Reopened',
    activeNow: 'Active now',
    overdueShare: 'Overdue now, %',
  },
  uk: {
    downloadCsv: 'Завантажити CSV',
    downloadXlsx: 'Завантажити XLSX',
    downloadPdf: 'Завантажити PDF',
    preparingPdf: 'PDF-файл створюється.',
    page: 'Сторінка {{page}} з {{pages}}',
    failed: 'Не вдалося створити файл. Спробуйте ще раз.',
    createdAt: 'Файл створено {{time}}',
    nameUnavailable: 'Назва недоступна',
    refreshFailed: 'Останнє оновлення не вдалося. Ці показники прочитано раніше.',
    section: 'Розділ',
    name: 'Назва',
    rejected: 'Відхилено',
    averageHours: 'Середній час вирішення, год',
    onTime: 'Вирішено вчасно',
    reopened: 'Повторно відкрито',
    activeNow: 'Активні зараз',
    overdueShare: 'Прострочені зараз, %',
  },
};

test.each(['en', 'uk'] as const)(
  'stage2-report-export AC-01 AC-04 AC-09 AC-10 NFR-01: the texts of the export in %s',
  (locale) => {
    const texts: unknown = createI18n(locale).getResource(
      locale,
      'translation',
      'statistics.export',
    );
    expect(texts).toEqual(TEXTS[locale]);
  },
);
