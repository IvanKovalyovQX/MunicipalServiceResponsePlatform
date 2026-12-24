export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 128;

export type PasswordProblem = 'TOO_SHORT' | 'TOO_LONG' | 'COMMON_PASSWORD';

/** DF-01. Length is counted in characters as people see them, not in UTF-16 units. */
export function checkPassword(
  password: string,
  common: ReadonlySet<string>,
): PasswordProblem | null {
  const length = [...password].length;
  if (length < MIN_PASSWORD_LENGTH) return 'TOO_SHORT';
  if (length > MAX_PASSWORD_LENGTH) return 'TOO_LONG';
  return common.has(password.toLowerCase()) ? 'COMMON_PASSWORD' : null;
}
