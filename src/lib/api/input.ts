import { z } from 'zod';

import { ApiError } from './errors';

// Text as Postgres measures it: char_length counts characters, not UTF-16 units.
export const text = (max: number) => z.string().refine((value) => [...value].length <= max);

/** Input that would break a check in the database fails here with the same code. */
export function parseInput<T>(schema: z.ZodType<T>, input: unknown): T {
  const result = schema.safeParse(input);
  if (!result.success) throw new ApiError('invalid_input');
  return result.data;
}
