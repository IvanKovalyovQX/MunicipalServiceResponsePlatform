import { defineConfig } from '@playwright/test';
import { url } from './stack/env.ts';
import { services } from './stack/services.ts';

process.loadEnvFile(new URL('../../.env', import.meta.url));
/** They add a city, change its catalog or limits or take a route away, so they run when nothing else reads the catalog. */
const CHANGE_CATALOG = [
  'admin-categories.spec.ts',
  'admin-cities.spec.ts',
  'admin-departments.spec.ts',
  'admin-reasons.spec.ts',
  'admin-routes.spec.ts',
  'admin-settings.spec.ts',
  'admin-thresholds.spec.ts',
  'analytics-facts.spec.ts',
  'boundary-changes-complaints.spec.ts',
  'boundary-changes-import.spec.ts',
  'boundary-changes.spec.ts',
  'boundary-drafts.spec.ts',
  'boundary-problems.spec.ts',
  'catalog-sync.spec.ts',
  'disabled-city.spec.ts',
  'map-update.spec.ts',
  'new-city.spec.ts',
  'staff-unrouted.spec.ts',
];
const isCi = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'src',
  outputDir: 'test-results/output',
  fullyParallel: true,
  forbidOnly: isCi,
  retries: isCi ? 1 : 0,
  reporter: isCi ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: url('gateway') },
  projects: [
    { name: 'setup', testMatch: 'root.setup.ts' },
    {
      name: 'api',
      dependencies: ['setup'],
      testIgnore: [
        ...CHANGE_CATALOG,
        'analytics-alerts.spec.ts',
        'analytics-breakdown.spec.ts',
        'analytics-outage.spec.ts',
        'analytics-statistics.spec.ts',
        'analytics-thresholds.spec.ts',
        'boundary-publish-jobs.spec.ts',
        'boundary-publish.spec.ts',
        'district-follow-ends.spec.ts',
        'district-follow-import.spec.ts',
        'district-follow.spec.ts',
        'kept-districts.spec.ts',
        'kept-renewal.spec.ts',
        'log-scan.spec.ts',
        'map-publish.spec.ts',
        'new-city-catalog.spec.ts',
        'new-city-map.spec.ts',
        'new-city-staff.spec.ts',
        'new-city-versions.spec.ts',
        'root.setup.ts',
        'threshold-emails.spec.ts',
      ],
    },
    {
      name: 'catalog-sync',
      dependencies: ['api'],
      testMatch: CHANGE_CATALOG,
      // Each file makes its city once. Split over groups, a worker would make it twice.
      fullyParallel: false,
    },
    // Before anything moves the clock of analytics-service: late figures are not judged.
    {
      name: 'analytics-thresholds',
      dependencies: ['api'],
      testMatch: ['analytics-thresholds.spec.ts', 'threshold-emails.spec.ts'],
      fullyParallel: false,
    },
    // They move the clock of analytics-service. The last leaves its figures incomplete.
    {
      name: 'analytics-breakdown',
      dependencies: ['catalog-sync', 'analytics-thresholds'],
      testMatch: 'analytics-breakdown.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'analytics-alerts',
      dependencies: ['analytics-breakdown'],
      testMatch: 'analytics-alerts.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'analytics-statistics',
      dependencies: ['analytics-alerts'],
      testMatch: 'analytics-statistics.spec.ts',
      fullyParallel: false,
    },
    // It stops analytics-service, so nothing else may wait for facts meanwhile.
    {
      name: 'analytics-outage',
      dependencies: ['analytics-statistics'],
      testMatch: 'analytics-outage.spec.ts',
      fullyParallel: false,
    },
    // One map update runs at a time on the platform, and while one is held here nobody can publish.
    {
      name: 'map-publish',
      dependencies: ['catalog-sync', 'analytics-outage'],
      testMatch: 'map-publish.spec.ts',
      fullyParallel: false,
    },
    // For the same reason after it: new cities get their first map here.
    {
      name: 'new-city',
      dependencies: ['map-publish'],
      testMatch: 'new-city-map.spec.ts',
      fullyParallel: false,
    },
    // A project of its own: two files of one project can run at once.
    {
      name: 'new-city-catalog',
      dependencies: ['new-city'],
      testMatch: 'new-city-catalog.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'new-city-staff',
      dependencies: ['new-city-catalog'],
      testMatch: 'new-city-staff.spec.ts',
      fullyParallel: false,
    },
    // Its command renews every outdated city of the panel, whoever made it.
    {
      name: 'new-city-versions',
      dependencies: ['new-city-staff'],
      testMatch: 'new-city-versions.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'kept-districts',
      dependencies: ['new-city-versions'],
      testMatch: 'kept-districts.spec.ts',
      fullyParallel: false,
    },
    // Its command renews every outdated city too.
    {
      name: 'kept-renewal',
      dependencies: ['kept-districts'],
      testMatch: 'kept-renewal.spec.ts',
      fullyParallel: false,
    },
    // A publication of borders is a map job too, and a held one keeps everybody from publishing.
    {
      name: 'boundary-publish',
      dependencies: ['kept-renewal'],
      testMatch: 'boundary-publish.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'boundary-publish-jobs',
      dependencies: ['boundary-publish'],
      testMatch: 'boundary-publish-jobs.spec.ts',
      fullyParallel: false,
    },
    // It cannot be asked that a district follows OpenStreetMap while any map job runs.
    {
      name: 'district-follow',
      dependencies: ['boundary-publish-jobs'],
      testMatch: 'district-follow.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'district-follow-import',
      dependencies: ['district-follow'],
      testMatch: 'district-follow-import.spec.ts',
      fullyParallel: false,
    },
    {
      name: 'district-follow-ends',
      dependencies: ['district-follow-import'],
      testMatch: 'district-follow-ends.spec.ts',
      fullyParallel: false,
    },
    { name: 'log-scan', dependencies: ['district-follow-ends'], testMatch: 'log-scan.spec.ts' },
  ],
  webServer: services(),
});
