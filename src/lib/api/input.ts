import { z } from 'zod';

import { ApiError } from './errors';

// Text as Postgres measures it: char_length counts characters, not UTF-16 units.
export const text = (max: number) => z.string().refine((value) => [...value].length <= max);

/** A name or title: `char_length(btrim(value)) between 1 and max`, where btrim() trims spaces only. */
export const requiredText = (max: number) =>
  z.string().refine((value) => {
    const length = [...value.replace(/^ +| +$/g, '')].length;
    return length >= 1 && length <= max;
  });

// JSON drops `undefined`, so a request never carries such a field. Neither does the mock, or a
// write would erase the column.
function withoutUndefined<T>(value: T): T {
  if (typeof value !== 'object' || value === null) return value;
  const entries = Object.entries(value).filter(([, field]) => field !== undefined);
  return Object.fromEntries(entries) as T;
}

/** Input that would break a check in the database fails here with the same code. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError('invalid_input');
  return withoutUndefined(result.data);
}
