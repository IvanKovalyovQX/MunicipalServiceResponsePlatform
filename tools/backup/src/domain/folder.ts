import type { Command } from './settings.ts';

/** What is known about the backup folder before anything is read or written. */
export interface FolderFacts {
  readonly isDefault: boolean;
  readonly exists: boolean;
  readonly isDirectory: boolean;
  readonly isInsideRepository: boolean;
  readonly containsRepository: boolean;
  readonly isWritable: boolean;
  /** Permission bits. */
  readonly mode: number;
  readonly isEmpty: boolean;
  readonly hasMarker: boolean;
}

export type FolderDecision =
  | { readonly action: 'USE' | 'MAKE' | 'MARK' }
  | { readonly action: 'REFUSE'; readonly reason: string };

const refused = (reason: string): FolderDecision => ({ action: 'REFUSE', reason });

export function decideFolder(facts: FolderFacts, command: Command): FolderDecision {
  if (facts.isInsideRepository) return refused('it is inside the repository');
  if (facts.containsRepository) return refused('it contains the repository');
  if (!facts.exists) {
    if (facts.isDefault && command === 'create') return { action: 'MAKE' };
    return refused('it does not exist. Is its disk connected?');
  }
  if (!facts.isDirectory) return refused('it is not a folder');
  if (!facts.isWritable) return refused('it cannot be written to');
  if ((facts.mode & 0o022) !== 0) return refused('its group or others can write to it');
  if (facts.hasMarker) return { action: 'USE' };
  if (!facts.isEmpty) return refused('it holds files that are not backups of this tool');
  return { action: 'MARK' };
}
