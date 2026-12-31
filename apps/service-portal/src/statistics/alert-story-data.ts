import type { AnalyticsAlert, AnalyticsBreakdown, AnalyticsSummary } from '@msrp/contracts';
import {
  alert,
  EAST,
  january,
  LIGHTING,
  NORTH,
  OLD_SNOW,
  PARKS,
  part,
  ROADS,
  SOUTH,
  ZEROS,
} from './story-data.ts';

/** Invented answers with units above their thresholds, from AC-07 and AC-08. */
const districts = [
  part(NORTH, ZEROS, [9, 22]),
  part(SOUTH, ZEROS, [4, 8]),
  part(EAST, ZEROS, [1, 1], false),
];
const departments = [
  part('none'),
  part(ROADS, ZEROS, [5, 12]),
  part(LIGHTING, ZEROS, [6, 13]),
  part(PARKS, ZEROS, [2, 3]),
  part(OLD_SNOW, ZEROS, [1, 3], false),
];
const withAlerts = (alerts: AnalyticsAlert[]): AnalyticsSummary => ({
  ...{ ...january, overdueNow: { active: 31, overdue: 14 } },
  breakdown: { districts, departments, alerts },
});
/** In no order at all. */
const SEVEN = [
  ...[alert(OLD_SNOW, NORTH, [1, 3]), alert(PARKS, NORTH, [1, 2]), alert(ROADS, SOUTH, [1, 4])],
  ...[alert(LIGHTING, SOUTH, [3, 4]), alert(PARKS, EAST, [1, 1]), alert(ROADS, NORTH, [4, 8])],
  alert(LIGHTING, NORTH, [3, 9]),
];
export const seven = withAlerts(SEVEN);
/** One more complaint of Roads in North has become overdue. */
export const sevenLater = withAlerts(
  SEVEN.map((it) => (it.overdue === 4 ? { ...it, overdue: 5 } : it)),
);
export const five = withAlerts(SEVEN.slice(2));
/** Above 20%, although the share is shown as 20.0%. */
export const rounded = withAlerts([alert(ROADS, NORTH, [2001, 10_000])]);

/** Names of 80 characters, each of them different. */
const longName = (index: number) => ({
  uk: `${index} Відділ утримання вулично-дорожньої мережі та протизсувних споруд району`.padEnd(
    ...([80, ' міста'] as const),
  ),
  en: `${index} Division for the maintenance of streets, roads and landslide protection`.padEnd(
    ...([80, ' of city'] as const),
  ),
});
const lengthened = (breakdown: AnalyticsBreakdown): AnalyticsBreakdown => {
  const named = (parts: AnalyticsBreakdown['districts'], from: number) =>
    parts.map((it, index) => (it.name ? { ...it, name: longName(from + index) } : it));
  return {
    ...breakdown,
    ...{ districts: named(districts, 1), departments: named(departments, 4) },
  };
};
export const longBreakdown = lengthened({ districts, departments, alerts: SEVEN });
export const long: AnalyticsSummary = { ...seven, breakdown: longBreakdown };
