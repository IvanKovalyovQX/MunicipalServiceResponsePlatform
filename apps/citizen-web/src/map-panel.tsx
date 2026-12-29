import type { City, District } from '@msrp/contracts';
import type { ReactNode } from 'react';
import {
  Cities,
  CityHint,
  CityPanel,
  DistrictLegend,
  DistrictLinks,
  DistrictPanel,
} from './panels.tsx';

export interface MapPanelProps {
  readonly cities?: readonly City[];
  /** The city in the address, whether it exists or not. */
  readonly cityId: string;
  /** What the map shows: a district, or else the city with links to its districts. */
  readonly district?: District;
  readonly city?: City;
  readonly districts?: readonly District[];
  /** The sections of the chosen street. */
  readonly sections?: ReactNode;
  readonly search?: ReactNode;
}

/** The parts of the panel beside the map in their order. What is not known yet is left out. */
export function MapPanel(props: MapPanelProps) {
  const { cities, cityId, district, city, districts, sections, search } = props;
  return (
    <>
      {district && <DistrictPanel district={district} />}
      {city && !district && <CityPanel city={city} />}
      {sections}
      {search}
      {city && !district && <CityHint />}
      {city && !district && districts && <DistrictLinks city={city} districts={districts} />}
      {district && <DistrictLegend />}
      {cities && <Cities cities={cities} currentId={cityId} />}
    </>
  );
}
