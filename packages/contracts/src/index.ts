import type { components } from './generated/api.ts';

type Schemas = components['schemas'];

export type LocalizedText = Schemas['LocalizedText'];
export type BoundingBox = Schemas['BoundingBox'];
export type City = Schemas['City'];
export type CityPage = Schemas['CityPage'];
export type District = Schemas['District'];
export type DistrictPage = Schemas['DistrictPage'];
export type Problem = Schemas['Problem'];
export type ProblemCode = Schemas['ProblemCode'];
