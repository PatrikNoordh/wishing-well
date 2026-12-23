// What a link or a screen put in the address. Anything that is not an id counts as not there.
import { z } from 'zod';

const id = z.uuid().optional().catch(undefined);

export const categoryParams = z.object({ category: id });
export const wishParams = z.object({ id });
