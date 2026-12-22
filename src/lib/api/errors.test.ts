import en from '@/locales/en.json';
import sv from '@/locales/sv.json';

import { ApiError, ERROR_CODES, errorKey } from './errors';

describe('error codes', () => {
  it('each has a text in both languages', () => {
    expect(Object.keys(en.errors).sort()).toEqual([...ERROR_CODES].sort());
    expect(Object.keys(sv.errors).sort()).toEqual([...ERROR_CODES].sort());
  });

  it('maps anything it does not know to the general text', () => {
    expect(errorKey(new ApiError('network'))).toBe('errors.network');
    expect(errorKey(new Error('boom'))).toBe('errors.unknown');
  });
});
