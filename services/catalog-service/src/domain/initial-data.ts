import type { LocalizedText } from '@msrp/contracts';

interface InitialCategory {
  /** Also the code of its main department. */
  readonly code: string;
  readonly category: LocalizedText;
  readonly examples: LocalizedText;
  readonly department: LocalizedText;
}

const text = (uk: string, en: string): LocalizedText => ({ uk, en });

/** What every city starts with (REQUIREMENTS 7.3, A9), in the order of the list. */
export const INITIAL_CATEGORIES: readonly InitialCategory[] = [
  {
    code: 'public-amenities',
    category: text('Благоустрій', 'Public amenities'),
    examples: text('Зламаний паркан, сміття, дерева', 'Broken fence, litter, trees'),
    department: text('Служба благоустрою', 'Public amenities'),
  },
  {
    code: 'plumbing',
    category: text('Проблеми з водопостачанням і трубами', 'Plumbing problems'),
    examples: text('Немає гарячої води, протікання', 'No hot water, leak'),
    department: text('Сантехнічна служба', 'Plumbing service'),
  },
  {
    code: 'electrical',
    category: text('Проблеми з електрикою', 'Electrical problems'),
    examples: text(
      'Не працює вуличний ліхтар, немає світла в під’їзді',
      'Broken street light, no light in the stairwell',
    ),
    department: text('Електрослужба', 'Electrical service'),
  },
  {
    code: 'road',
    category: text('Дорожнє покриття', 'Road surfacing'),
    examples: text('Яма, проблема на проїжджій частині', 'Pothole, problem on the roadway'),
    department: text('Дорожня служба', 'Road service'),
  },
  {
    code: 'repair',
    category: text('Ремонтні роботи', 'Repair works'),
    examples: text('Не працює ліфт, пошкоджений фасад', 'Broken elevator, damaged facade'),
    department: text('Ремонтна служба', 'Repair service'),
  },
];

const MEBIBYTE = 1_048_576;

/** Initial values only. Later the stored ones count, and a missing one is an error (invariant 9). */
export const INITIAL_SETTINGS = {
  resolution_hours: 14 * 24,
  reopen_window_hours: 7 * 24,
  complaints_per_day: 10,
  max_photos: 5,
  max_photo_bytes: 10 * MEBIBYTE,
  max_videos: 1,
  max_video_bytes: 100 * MEBIBYTE,
} as const;

/** LIF-07. The codes are permanent. */
export const INITIAL_REASONS = [
  { code: 'SPAM', name: text('Спам', 'Spam') },
  {
    code: 'NOT_MUNICIPAL',
    name: text('Проблема не належить до міських служб', 'Not a municipal problem'),
  },
  { code: 'DUPLICATE', name: text('Дублікат', 'Duplicate') },
  {
    code: 'INSUFFICIENT_INFORMATION',
    name: text('Недостатньо інформації', 'Insufficient information'),
  },
] as const;
