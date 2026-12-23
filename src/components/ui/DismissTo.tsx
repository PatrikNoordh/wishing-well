import { useFocusEffect, useRouter, type Href } from 'expo-router';
import { useCallback } from 'react';

import { useGoBack } from '@/hooks/useGoBack';

import { Screen } from './Screen';

// Like Redirect, but to a screen that may already lie below: what is above it is taken away,
// where Redirect would put a second copy on top. With nothing below, it takes this one's place.
// A form below may hold the dismissal back and ask first: after "Cancel" this screen stays, so
// it has a way back.
export function DismissTo({ href }: { href: Href }) {
  const router = useRouter();
  const goBack = useGoBack();
  useFocusEffect(useCallback(() => router.dismissTo(href), [router, href]));
  return <Screen onBack={goBack} />;
}
