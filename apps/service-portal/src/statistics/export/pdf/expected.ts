/** The report of January as a reader finds it (AC-01), typed by hand. For tests only. */
const EN = {
  head: [
    'Statistics',
    'City: Kyiv',
    'Selected period: January 2026 (1 January 2026 – 31 January 2026)',
    'Period before: December 2025 (1 December 2025 – 31 December 2025)',
    'District: All districts',
    'Department: All departments',
    'Data as of 30 March 2026 at 15:00',
    'File created 30 March 2026 at 15:05',
  ],
  figures: [
    'Figures',
    'Metric|Selected period|Period before|Difference',
    'Submitted / Complaints submitted in the period, including those rejected later.|3|3|0',
    'Resolved / Each resolution in the period; a complaint resolved again counts again.|3|3|0',
    'Rejected, % / Rejections out of all resolutions and rejections in the period.|25.0% (1 of 4)|25.0% (1 of 4)|0.0 pp',
    'Average resolution time / Average time from the start of the deadline to resolution.|25 d 16 h|5 d 12 h|+20 d 4 h',
    'Resolved on time, % / Share of resolutions made before the deadline.|33.3% (1 of 3)|100.0% (3 of 3)|−66.7 pp',
    'Reopened, % / Resolutions of the period reopened at any later time; this figure can still grow.|0.0% (0 of 3)|66.7% (2 of 3)|−66.7 pp',
  ],
  overdue: [
    'Overdue now',
    '30.0% (3 of 10)',
    'Active complaints past their deadline now; it does not depend on the period.',
  ],
  note: 'A transferred complaint counts as submitted where it first arrived, as resolved or rejected where that was done, and as overdue where it is now.',
  districts: [
    'By district',
    'District|Submitted|Resolved|Rejected, %|Average resolution time|Resolved on time, %|Reopened, %|Overdue now',
    'North|2|1|0.0% (0 of 1)|14 d|0.0% (0 of 1)|0.0% (0 of 1)|50.0% (2 of 4)',
    'South|1|2|33.3% (1 of 3)|31 d 12 h|50.0% (1 of 2)|0.0% (0 of 2)|16.7% (1 of 6)',
  ],
  departments: [
    'By department',
    'Department|Submitted|Resolved|Rejected, %|Average resolution time|Resolved on time, %|Reopened, %|Overdue now',
    'Lighting|1|1|0.0% (0 of 1)|56 d|0.0% (0 of 1)|0.0% (0 of 1)|25.0% (1 of 4)',
    'Parks|0|0|—|—|—|—|—',
    'Roads|2|2|33.3% (1 of 3)|10 d 12 h|50.0% (1 of 2)|0.0% (0 of 2)|20.0% (1 of 5)',
    'No department|0|0|—|—|—|—|100.0% (1 of 1)',
  ],
};
const UK: typeof EN = {
  head: [
    'Статистика',
    'Місто: Київ',
    'Вибраний період: січень 2026 р. (1 січня 2026 р. – 31 січня 2026 р.)',
    'Попередній період: грудень 2025 р. (1 грудня 2025 р. – 31 грудня 2025 р.)',
    'Район: Усі райони',
    'Служба: Усі служби',
    'Дані станом на 30 березня 2026 р. о 15:00',
    'Файл створено 30 березня 2026 р. о 15:05',
  ],
  figures: [
    'Показники',
    'Показник|Вибраний період|Попередній період|Різниця',
    'Подано / Звернення, подані за період, разом із відхиленими пізніше.|3|3|0',
    'Вирішено / Кожне вирішення за період; повторно вирішене звернення рахується знову.|3|3|0',
    'Відхилено, % / Відхилення серед усіх вирішень і відхилень за період.|25,0% (1 з 4)|25,0% (1 з 4)|0,0 в. п.',
    'Середній час вирішення / Середній час від початку відліку строку до вирішення.|25 дн 16 год|5 дн 12 год|+20 дн 4 год',
    'Вирішено вчасно, % / Частка вирішень, зроблених до настання строку.|33,3% (1 з 3)|100,0% (3 з 3)|−66,7 в. п.',
    'Повторно відкрито, % / Вирішення за період, повторно відкриті будь-коли пізніше; показник ще може зрости.|0,0% (0 з 3)|66,7% (2 з 3)|−66,7 в. п.',
  ],
  overdue: [
    'Прострочені зараз',
    '30,0% (3 з 10)',
    'Активні звернення, строк яких минув; не залежить від періоду.',
  ],
  note: 'Передане звернення рахується як подане там, куди надійшло спочатку, як вирішене чи відхилене там, де це зроблено, і як прострочене там, де воно зараз.',
  districts: [
    'За районами',
    'Район|Подано|Вирішено|Відхилено, %|Середній час вирішення|Вирішено вчасно, %|Повторно відкрито, %|Прострочені зараз',
    'Південний|1|2|33,3% (1 з 3)|31 дн 12 год|50,0% (1 з 2)|0,0% (0 з 2)|16,7% (1 з 6)',
    'Північний|2|1|0,0% (0 з 1)|14 дн|0,0% (0 з 1)|0,0% (0 з 1)|50,0% (2 з 4)',
  ],
  departments: [
    'За службами',
    'Служба|Подано|Вирішено|Відхилено, %|Середній час вирішення|Вирішено вчасно, %|Повторно відкрито, %|Прострочені зараз',
    'Дороги|2|2|33,3% (1 з 3)|10 дн 12 год|50,0% (1 з 2)|0,0% (0 з 2)|20,0% (1 з 5)',
    'Освітлення|1|1|0,0% (0 з 1)|56 дн|0,0% (0 з 1)|0,0% (0 з 1)|25,0% (1 з 4)',
    'Парки|0|0|—|—|—|—|—',
    'Без служби|0|0|—|—|—|—|100,0% (1 з 1)',
  ],
};
export const EXPECTED = { en: EN, uk: UK };
export const inOrderOf = (locale: 'en' | 'uk'): string[] => {
  const { head, figures, overdue, note, districts, departments } = EXPECTED[locale];
  return [...head, ...figures, ...overdue, note, ...districts, ...departments];
};
