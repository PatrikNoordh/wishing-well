// What someone pasted from a chat: untrusted text. Only this app's own invite and list links
// are taken, alone or inside the message they came with.
import type { Href } from 'expo-router';
import { z } from 'zod';

import { parseLink } from '@/lib/afterSignIn';
import { APP_LINK_SCHEME, PASTED_TEXT_MAX_LENGTH } from '@/lib/constants';
import { codeParams } from '@/lib/routeParams';

const pasted = z.string().max(PASTED_TEXT_MAX_LENGTH);
// What a sentence or a chat puts after a link: punctuation, the marks for bold, italic, struck
// and code text, and characters that are not seen.
const AFTER_A_LINK = /[.,;:!?…)\]}>"'”’»*_~`\u00AD\u200B-\u200F\u2060\uFEFF]+$/;

export function parsePastedLink(text: string): Href | null {
  const read = pasted.safeParse(text);
  if (!read.success) return null;
  for (const part of read.data.split(/\s+/)) {
    const start = part.toLowerCase().indexOf(APP_LINK_SCHEME);
    if (start < 0) continue;
    const link = parseLink(part.slice(start).replace(AFTER_A_LINK, ''));
    // Codes are made and compared in lower case, so what the screen would not take is no link.
    if (link && codeParams.parse(link.params).code) return link;
  }
  return null;
}
