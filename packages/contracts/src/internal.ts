import type { components } from './generated/internal.ts';

type Schemas = components['schemas'];

export type CityUnit = Schemas['CityUnit'];
export type CityUnits = Schemas['CityUnits'];
export type CityStructure = Schemas['CityStructure'];
export type AccountType = Schemas['AccountType'];
export type IntrospectRequest = Schemas['IntrospectRequest'];
export type IntrospectResult = Schemas['IntrospectResult'];
export type EmailTemplate = Schemas['EmailTemplate'];
export type Notice = Schemas['Notice'];
export type FileLimits = Schemas['FileLimits'];
export type MediaPurpose = Schemas['MediaPurpose'];
export type AttachRequest = Schemas['AttachRequest'];
export type ReleaseRequest = Schemas['ReleaseRequest'];
export type MediaQuery = Schemas['MediaQuery'];
export type MediaLinksRequest = Schemas['MediaLinksRequest'];
export type MediaFacts = Schemas['MediaFacts'];
export type MediaFactsList = Schemas['MediaFactsList'];
export type MediaLinks = Schemas['MediaLinks'];
export type MediaLinksList = Schemas['MediaLinksList'];
export type ComplaintEventPage = Schemas['ComplaintEventPage'];
export type CategoryUse = Schemas['CategoryUse'];
export type SubmissionRules = Schemas['SubmissionRules'];
export type StaffNamesRequest = Schemas['StaffNamesRequest'];
export type StaffNames = Schemas['StaffNames'];
export type ResidentContact = Schemas['ResidentContact'];
export type CityControllers = Schemas['CityControllers'];
export type StaffContact = Schemas['StaffContact'];
export type ComplaintResult = Schemas['ComplaintResult'];
export type ComplaintRecipients = Schemas['ComplaintRecipients'];
export type ComplaintEmail = Schemas['ComplaintEmail'];

/** Known to notification-service only, unlike `EmailTemplate`, which identity-service names. */
export type ComplaintTemplate =
  | 'complaint-received'
  | 'complaint-closed-author'
  | 'complaint-closed-subscriber'
  | 'complaint-rejected-author'
  | 'complaint-rejected-subscriber';

/** The scanner of media-service reads no more than this, so no city can allow larger files. */
export const FILE_CEILING_BYTES = 256 * 1024 * 1024;
