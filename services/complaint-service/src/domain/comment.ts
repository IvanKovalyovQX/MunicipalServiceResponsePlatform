/** Fixed by the specification (D-10), like the length of a description. */
export const MAX_COMMENT = 1000;

/** Empty is not a problem here: some comments are optional. Characters are code points. */
export function commentProblem(value: string): 'INVALID' | 'TOO_LONG' | null {
  if (value.includes('\0') || !value.isWellFormed()) return 'INVALID';
  return [...value.trim()].length > MAX_COMMENT ? 'TOO_LONG' : null;
}
