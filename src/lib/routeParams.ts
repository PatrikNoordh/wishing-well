// What a link or a screen put in the address. Anything that is not an id counts as not there.
import { z } from 'zod';

const id = z.uuid().optional().catch(undefined);

export const categoryParams = z.object({ category: id });
export const wishParams = z.object({ id });
// `list`: the one list of the person that is shown, as for a list opened by link.
export const personParams = z.object({ id, list: id });
// A code from an invite or a list link. A broken one finds nothing, like an unknown one.
export const codeParams = z.object({
  code: z
    .string()
    .regex(/^[0-9a-f]{32}$/)
    .catch(''),
});
