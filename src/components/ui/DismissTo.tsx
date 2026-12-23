import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

// Like Redirect, but to a screen that may already lie below: what is above it is taken away,
// where Redirect would put a second copy on top. With nothing below, it takes this one's place.
export function DismissTo({ href }: { href: Href }) {
  const router = useRouter();
  useFocusEffect(useCallback(() => router.dismissTo(href), [router, href]));
  return null;
}
