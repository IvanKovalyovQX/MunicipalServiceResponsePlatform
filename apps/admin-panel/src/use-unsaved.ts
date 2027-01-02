import { useSyncExternalStore } from 'react';
import { boundaryWorks } from './session.ts';

/** ADM-11: the cities whose boundaries have changes that are not saved. */
export const useUnsaved = () =>
  useSyncExternalStore(boundaryWorks.subscribe, boundaryWorks.unsaved);
