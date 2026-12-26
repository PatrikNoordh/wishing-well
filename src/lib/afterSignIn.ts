// Where to go once someone is signed in and set up: to the link that was opened before that,
// or after a first sign-in to the welcome. Kept in memory only, and dropped on sign-out, so it
// is never acted on by the next person.
import type { Href } from 'expo-router';

// wishingwell://invite/<code> and wishingwell://l/<code>, with or without the scheme.
const LINK = /^(?:[a-z][a-z0-9+.-]*:)?\/*(invite|l)\/([0-9a-f]{32})\/?(?:[?#].*)?$/i;

let afterSignIn: Href | null = null;

type AppLink = { pathname: '/l/[code]' | '/invite/[code]'; params: { code: string } };

/** The link in an address from outside the app, if it is one of the two kinds. */
export function parseLink(path: string): AppLink | null {
  const [, kind, code] = LINK.exec(path) ?? [];
  if (!code) return null;
  return {
    pathname: kind.toLowerCase() === 'l' ? '/l/[code]' : '/invite/[code]',
    params: { code },
  };
}

export function keepAfterSignIn(href: Href) {
  afterSignIn = href;
}

export const hasAfterSignIn = () => afterSignIn !== null;

/** Hands it over once. */
export function takeAfterSignIn(): Href | null {
  const next = afterSignIn;
  afterSignIn = null;
  return next;
}
