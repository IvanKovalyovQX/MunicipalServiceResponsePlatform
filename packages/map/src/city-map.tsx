import type { BoundingBox } from '@msrp/contracts';
import type { MapLibreMap } from 'maplibre-gl';
import { useEffect, useMemo, useState } from 'react';
import { cityStyle, districtName } from './style.ts';
import { useMap, type MapLabels } from './use-map.ts';

export interface CityMapProps {
  readonly tilesUrl: string;
  readonly bbox: BoundingBox;
  readonly locale: 'uk' | 'en';
  readonly labels: MapLabels;
  /** Width of the column on the left that the page covers. The city is shown beside it. */
  readonly coveredLeft?: () => number;
  readonly onDistrictSelect: (districtId: string) => void;
  readonly onError: () => void;
}

/** The city divided into districts. Keyboard users need a list of the same districts beside it. */
export function CityMap({ tilesUrl, locale, onDistrictSelect, ...options }: CityMapProps) {
  // Another language changes the names only: a new style would lose the view of the person.
  const [firstLocale] = useState(locale);
  const style = useMemo(() => cityStyle(tilesUrl, firstLocale), [tilesUrl, firstLocale]);

  const onCreate = (map: MapLibreMap) => {
    let hovered: string | number | undefined;
    const setHovered = (id: string | number | undefined) => {
      if (id === hovered) return;
      const target = { source: 'city', sourceLayer: 'districts' };
      if (hovered !== undefined) map.setFeatureState({ ...target, id: hovered }, { hover: false });
      if (id !== undefined) map.setFeatureState({ ...target, id }, { hover: true });
      hovered = id;
      map.getCanvas().style.cursor = id === undefined ? '' : 'pointer';
    };
    map.on('mousemove', 'districts', (event) => setHovered(event.features?.[0]?.id));
    map.on('mouseleave', 'districts', () => setHovered(undefined));
    map.on('click', 'districts', (event) => {
      const id: unknown = event.features?.[0]?.properties.id;
      if (typeof id === 'string') onDistrictSelect(id);
    });
  };

  const { container, map } = useMap({ ...options, style, onCreate });
  useEffect(() => {
    map?.setLayoutProperty('district-labels', 'text-field', districtName(locale));
  }, [map, locale]);

  return <div ref={container} style={{ height: '100%' }} />;
}
