// What someone pasted from a chat: untrusted text. Only this app's own invite and list links
// are taken, alone or inside the message they came with.
import type { Href } from 'expo-router';
import { z } from 'zod';

import { parseLink } from '@/lib/afterSignIn';
import { APP_LINK_SCHEME, PASTED_TEXT_MAX_LENGTH } from '@/lib/constants';

const pasted = z.string().max(PASTED_TEXT_MAX_LENGTH);
// The punctuation a sentence puts after a link.
const AFTER_A_LINK = /[.,;:!?)\]}>"'”’»]+$/;

export function parsePastedLink(text: string): Href | null {
  const read = pasted.safeParse(text);
  if (!read.success) return null;
  const word = read.data
    .split(/\s+/)
    .map((part) => part.slice(Math.max(part.toLowerCase().indexOf(APP_LINK_SCHEME), 0)))
    .find((part) => part.toLowerCase().startsWith(APP_LINK_SCHEME));
  return word ? parseLink(word.replace(AFTER_A_LINK, '')) : null;
}
