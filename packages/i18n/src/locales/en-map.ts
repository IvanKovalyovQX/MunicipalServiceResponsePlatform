import type { ukObject, ukSearch } from './uk-map.ts';

export const enObject: typeof ukObject = {
  untitled: 'Object on the map',
  loading: 'Loading the object…',
  notFound: 'There is no such object.',
  hidden: 'This object is no longer on the map.',
  type: 'Type',
  district: 'District',
  types: {
    BUILDING: 'Building',
    STREET_SEGMENT: 'Street section',
    AREA: 'Park, square or stop',
  },
  street: 'Street',
  sections: 'Street sections',
  sectionCount: 'Sections: {{number}}',
  nearby: 'Nearby',
  nearbyLoading: 'Looking for nearby objects…',
  nearbyNone: 'There are no other objects nearby.',
};

export const enSearch: typeof ukSearch = {
  label: 'Search by address or name',
  submit: 'Search',
  tooShort: 'Type at least 3 characters of the name or number.',
  tooLong: 'The query is too long: up to 150 characters and 20 words are allowed.',
  loading: 'Searching…',
  results: 'Search results',
  none: 'Nothing found. Try only a street name or a house number.',
  shown: 'Shown: {{number}}',
  shownMore: 'Shown: {{number}}, there are more',
  more: 'Show more',
};
