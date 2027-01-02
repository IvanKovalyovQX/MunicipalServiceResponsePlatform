import { expect, test } from 'vitest';
import type { KeptBorder } from './domain/city.ts';
import { cityLayers } from './overpass.ts';

const city = { osmRelationId: 1, districtAdminLevel: 7 };
async function askedFor(keptBorders?: readonly KeptBorder[]) {
  const asked: [string, string][] = [];
  const elements = await cityLayers(
    { ...city, ...(keptBorders && { keptBorders }) },
    (name, query) => {
      asked.push([name, query]);
      return Promise.resolve(
        name === 'districts' ? [{ type: 'relation', id: 5, members: [] } as const] : [],
      );
    },
  );
  return { asked, elements };
}
/** As they were before there were kept districts. */
const TODAY = [
  [
    'districts',
    'area(3600000001)->.k;rel(area.k)[boundary=administrative][admin_level=7];out body geom;',
  ],
  ['streets', expect.stringMatching(/^area\(3600000001\)->\.k;way\(area\.k\)\[highway~/)],
  ['areas', expect.stringMatching(/^area\(3600000001\)->\.k;\(wr\(area\.k\)\[leisure~/)],
  [
    'buildings-5',
    'area(3600000005)->.k;(way(area.k)[building];rel(area.k)[building][type=multipolygon];);out body geom;',
  ],
];

test('stage3-edited-borders AC-NFR-01 AC-01 (the requests only) ADM-02 O-1: the buildings inside each kept border are asked for besides, within the boundary of the city', async () => {
  for (const none of [undefined, []]) expect((await askedFor(none)).asked).toEqual(TODAY);

  const name = { uk: 'Район', en: 'District' };
  const ring = (lon: number) =>
    [
      ...[[lon, 50.1] as const, [lon + 1, 50.1] as const, [lon, 50.2] as const],
      [lon, 50.1] as const,
    ] as const;
  const { asked } = await askedFor([
    { districtId: 'east', name, rings: [ring(30), ring(40)] },
    { districtId: 'west', name, rings: [ring(20)] },
  ]);
  expect(asked.slice(0, 4)).toEqual(TODAY);
  const inside = (lon: number) => {
    const poly = `(poly:"50.1 ${lon} 50.1 ${lon + 1} 50.2 ${lon} 50.1 ${lon}")`;
    return `way(area.k)[building]${poly};rel(area.k)[building][type=multipolygon]${poly};`;
  };
  expect(asked.slice(4)).toEqual([
    ['kept-east', `area(3600000001)->.k;(${inside(30)}${inside(40)});out body geom;`],
    ['kept-west', `area(3600000001)->.k;(${inside(20)});out body geom;`],
  ]);
});
