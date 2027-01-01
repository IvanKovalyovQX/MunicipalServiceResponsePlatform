import { expect, test } from 'vitest';
import { readCityChange, readNewCity } from './city-requests.ts';

const body = {
  ...{ version: 1, name: { uk: 'Місто', en: 'City' }, timezone: 'Europe/Kyiv', enabled: true },
};
const refusal = (value: unknown): unknown => {
  try {
    readCityChange(value);
  } catch (error) {
    return error;
  }
  return 'accepted';
};
const refused = (...errors: [string, string][]) => ({
  ...{ status: 400, code: 'VALIDATION_FAILED' },
  errors: errors.map(([field, reason]) => ({ field, reason })),
});

test('stage3-cities AC-03 (reading only) ADM-01 spec 5.2: the names are cleaned and all errors are named at once', () => {
  expect(readCityChange({ ...body, name: { uk: '  Нове   місто ', en: 'New Town' } })).toEqual({
    ...{ ...body, name: { uk: 'Нове місто', en: 'New Town' } },
  });
  expect(refusal({})).toMatchObject(
    refused(
      ...([
        ['version', 'REQUIRED'],
        ['name.uk', 'REQUIRED'],
        ['name.en', 'REQUIRED'],
        ['timezone', 'REQUIRED'],
        ['enabled', 'REQUIRED'],
      ] as [string, string][]),
    ),
  );
  expect(refusal({ ...body, name: { uk: 'М', en: 'x'.repeat(81) } })).toMatchObject(
    refused(['name.uk', 'TOO_SHORT'], ['name.en', 'TOO_LONG']),
  );
});

const wrong: [string, object][] = [
  ...[0, -1, 1.5, 2_147_483_647, '1', null].map((version): [string, object] => [
    'version',
    { version },
  ]),
  ...['', null, 3, ['Europe/Kyiv']].map((timezone): [string, object] => ['timezone', { timezone }]),
  ...['true', 1, null].map((enabled): [string, object] => ['enabled', { enabled }]),
  ['name.uk', { name: { uk: 5, en: 'City' } }],
  ['name.uk', { name: { uk: 'Мі\u0007сто', en: 'City' } }],
  ['name', { name: { uk: 'Місто', en: 'City', de: 'Stadt' } }],
];
test.each(wrong)(
  'stage3-cities AC-03 AC-04 (reading only) spec 5.2: %s is wrong in %j',
  (field, over) => {
    expect(refusal({ ...body, ...over })).toMatchObject(refused([field, 'INVALID']));
  },
);

test('stage3-cities AC-03 (reading only) spec 5.2: no other shape and no other field', () => {
  for (const shape of [undefined, null, 'text', [], { ...body, id: 'a' }, { ...body, status: 1 }]) {
    expect(refusal(shape), JSON.stringify(shape)).toMatchObject({
      ...{ status: 400, code: 'VALIDATION_FAILED' },
    });
  }
  expect(refusal({ ...body, name: 'City' })).toMatchObject(
    refused(['name.uk', 'INVALID'], ['name.en', 'INVALID']),
  );
});

test('stage3-city-language AC-07 (reading only) ADM-01: the language is uk, en or absent', () => {
  for (const defaultLanguage of ['uk', 'en']) {
    expect(readCityChange({ ...body, defaultLanguage })).toEqual({ ...body, defaultLanguage });
  }
  // Not `uk`: what is stored stays.
  expect(readCityChange(body)).not.toHaveProperty('defaultLanguage');
  for (const defaultLanguage of ['de', 'UK', '', null, 5, ['en']]) {
    expect(refusal({ ...body, defaultLanguage }), JSON.stringify(defaultLanguage)).toMatchObject(
      refused(['defaultLanguage', 'INVALID']),
    );
  }
  expect(refusal({ ...body, timezone: '', defaultLanguage: 'de' })).toMatchObject(
    refused(['timezone', 'INVALID'], ['defaultLanguage', 'INVALID']),
  );
});

test('stage3-new-city AC-03 (reading only) ADM-01 D-03: every wrong field of a new city is named at once', () => {
  const wanted = {
    ...{ name: body.name, timezone: 'Europe/Kyiv', defaultLanguage: 'uk' },
    source: { boundary: ' https://www.openstreetmap.org/relation/5#map=1 ', districtLevel: 10 },
  };
  const wrongIn = (value: unknown): unknown => {
    try {
      readNewCity(value);
    } catch (error) {
      return error;
    }
    return 'accepted';
  };
  // Nothing of the typed text but the number goes on.
  const source = { relationId: 5, districtLevel: 10 };
  expect(readNewCity(wanted)).toEqual({ ...wanted, source });
  expect(wrongIn({})).toMatchObject(
    refused(
      ...[
        ...['name.uk', 'name.en', 'timezone', 'defaultLanguage'],
        ...['source.boundary', 'source.districtLevel'],
      ].map((field): [string, string] => [field, 'REQUIRED']),
    ),
  );
  const several = {
    ...{ name: { uk: 'М', en: 'x'.repeat(81) }, timezone: 'Mars/Base', defaultLanguage: 'de' },
    source: { boundary: 'https://evil.example/relation/5', districtLevel: '10' },
  };
  expect(wrongIn(several)).toMatchObject(
    refused(
      ...([
        ['name.uk', 'TOO_SHORT'],
        ['name.en', 'TOO_LONG'],
      ] as [string, string][]),
      ...['timezone', 'defaultLanguage', 'source.boundary', 'source.districtLevel'].map(
        (field): [string, string] => [field, 'INVALID'],
      ),
    ),
  );
  const both: [string, string][] = [
    ['source.boundary', 'INVALID'],
    ['source.districtLevel', 'INVALID'],
  ];
  for (const source of [null, 'x', 5, []]) {
    expect(wrongIn({ ...wanted, source })).toMatchObject(refused(...both));
  }
  expect(wrongIn({ ...wanted, source: { ...wanted.source, boundary: 5 } })).toMatchObject(
    refused(['source.boundary', 'INVALID']),
  );
  expect(wrongIn({ ...wanted, source: { ...wanted.source, boundary: ' ' } })).toMatchObject(
    refused(['source.boundary', 'REQUIRED']),
  );
  expect(wrongIn({ ...wanted, source: { ...wanted.source, url: 'x' } })).toMatchObject(
    refused(['source', 'INVALID']),
  );
  for (const over of [{ enabled: true }, { version: 1 }, { id: 'a' }]) {
    expect(wrongIn({ ...wanted, ...over })).toMatchObject({ status: 400 });
  }

  // In a change it may be absent, but not in part.
  expect(readCityChange(body)).not.toHaveProperty('source');
  expect(readCityChange({ ...body, source: wanted.source })).toEqual({ ...body, source });
  expect(refusal({ ...body, source: { boundary: '5' } })).toMatchObject(
    refused(['source.districtLevel', 'REQUIRED']),
  );
  expect(refusal({ ...body, source: null })).toMatchObject(refused(...both));
});
