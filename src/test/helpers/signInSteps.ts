// The steps from a signed-out app to "All", shared by the tests that sign someone in.
import { fireEvent, screen } from 'expo-router/testing-library';

import { mock } from '@/lib/api/mock/server';
import { takeAfterSignIn } from '@/lib/afterSignIn';

import { freshApp, press } from './setupScreens';

export const NEW_ADDRESS = 'eve@example.com';

export function freshSignedOutApp() {
  freshApp();
  mock.userId = null;
  takeAfterSignIn();
  jest.clearAllMocks();
}

export const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);

export async function askForCode(address: string) {
  await type('Email', address);
  await press('button', 'Send code');
  await screen.findByLabelText('Code');
}

export async function signIn(address: string) {
  await askForCode(address);
  await type('Code', '123456');
}

export const myWishes = () => screen.findByRole('header', { name: 'All' });
export const onboarding = () => screen.findByRole('header', { name: "What's your name?" });

export async function finishOnboarding(name = 'Eve') {
  await onboarding();
  await type('Name', name);
  await press('button', 'Continue');
}
