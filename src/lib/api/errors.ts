// The codes of docs/error-codes.md that the data functions can fail with. Each has a text
// under `errors.` in the locale files (errors.test.ts).
export const ERROR_CODES = [
  'not_signed_in',
  'code_wrong',
  'code_expired',
  'invite_not_found',
  'invite_used',
  'invite_expired',
  'invite_own',
  'already_connected',
  'main_list_protected',
  'main_list_has_no_items',
  'owner_mismatch',
  'image_path_not_owned',
  'link_not_found',
  'list_not_shared_by_link',
  'not_allowed',
  'already_reserved',
  'invalid_input',
  'network',
  'unknown',
] as const;

export type ErrorCode = (typeof ERROR_CODES)[number];

export class ApiError extends Error {
  constructor(readonly code: ErrorCode) {
    super(code);
    this.name = 'ApiError';
  }
}

/** The translation key of what went wrong: `t(errorKey(error))`. */
export function errorKey(error: unknown): `errors.${ErrorCode}` {
  return `errors.${error instanceof ApiError ? error.code : 'unknown'}`;
}
