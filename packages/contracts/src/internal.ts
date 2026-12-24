import type { components } from './generated/internal.ts';

type Schemas = components['schemas'];

export type CityUnit = Schemas['CityUnit'];
export type CityUnits = Schemas['CityUnits'];
export type AccountType = Schemas['AccountType'];
export type IntrospectRequest = Schemas['IntrospectRequest'];
export type IntrospectResult = Schemas['IntrospectResult'];
export type EmailTemplate = Schemas['EmailTemplate'];
export type Notice = Schemas['Notice'];
