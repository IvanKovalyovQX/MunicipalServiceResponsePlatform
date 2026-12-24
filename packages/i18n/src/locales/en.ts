import type { uk } from './uk.ts';

export const en: typeof uk = {
  app: { name: 'City complaints', language: 'Language' },
  city: {
    heading: 'City districts',
    hint: 'Choose a district on the map or in the list.',
    map: 'Map of city districts',
    districts: 'Districts',
  },
  district: { back: 'Back to the city map', map: 'District map', legend: 'Map legend' },
  objects: { building: 'Buildings', street: 'Streets', area: 'Parks, courtyards and stops' },
  state: {
    loading: 'Loading the map…',
    error: 'Could not load the data. Check your connection and try again.',
    mapError: 'Could not load the map. Try refreshing the page.',
    empty: 'This city has no published map yet.',
    notFound: 'This page does not exist.',
    retry: 'Try again',
  },
};
