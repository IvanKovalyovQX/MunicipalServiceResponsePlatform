import { CityMap, DistrictMap } from '@msrp/map';
import { createContext } from 'react';

/** The drawn maps. Stories give stand-ins: without tiles the real ones would report an error. */
export const MapParts = createContext({ CityMap, DistrictMap });
