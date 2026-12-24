import type { BoundingBox } from '@msrp/contracts';
import { useMemo } from 'react';
import { districtStyle } from './style.ts';
import { useMap } from './use-map.ts';

export interface DistrictMapProps {
  readonly tilesUrl: string;
  readonly bbox: BoundingBox;
  readonly label: string;
  readonly onError: () => void;
}

/** Buildings, street segments and other areas of one district. */
export function DistrictMap({ tilesUrl, ...options }: DistrictMapProps) {
  const style = useMemo(() => districtStyle(tilesUrl), [tilesUrl]);
  return <div ref={useMap({ ...options, style })} style={{ height: '100%' }} />;
}
