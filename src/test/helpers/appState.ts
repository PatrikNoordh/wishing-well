// The phone taking the app to the back and bringing it to the front again, as the camera, the
// share sheet and another app do.
import { act } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { settle } from './twoPhones';

// Those that listen still: a screen that is gone has taken its listener back.
function listeners() {
  const { calls, results } = jest.mocked(AppState.addEventListener).mock;
  return calls.flatMap(([type, listener], index) => {
    const { remove } = results[index].value;
    return type === 'change' && jest.mocked(remove).mock.calls.length === 0 ? [listener] : [];
  });
}

const tell = (state: AppStateStatus) =>
  act(async () => listeners().forEach((listener) => listener(state)));

export const toBack = () => tell('background');

export async function toFront() {
  await tell('active');
  await settle();
}

/** `meanwhile` happens while the app is at the back. */
export async function comeBack(meanwhile?: () => unknown) {
  await toBack();
  await act(async () => void (await meanwhile?.()));
  await toFront();
}

/** The finger pulls the screen in front down. */
export async function pull() {
  const { fireEvent, screen } = jest.requireActual<typeof import('expo-router/testing-library')>(
    'expo-router/testing-library',
  );
  await fireEvent(screen.getByTestId('pull-to-refresh'), 'refresh');
  await settle();
}
