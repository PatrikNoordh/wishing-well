import { act, renderHook } from '@testing-library/react-native';
import { AppState, type AppStateStatus } from 'react-native';

import { useToday } from './useToday';

// Showing the screen again is calling what was handed to useFocusEffect.
let mockShow = () => {};
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    mockShow = effect;
    jest.requireActual<typeof import('react')>('react').useEffect(effect, [effect]);
  },
}));

const jan = (day: number, hour: number, minute = 0) => new Date(2027, 0, day, hour, minute);
const pass = (minutes: number) => act(() => jest.advanceTimersByTimeAsync(minutes * 60_000));
// A sleeping phone, or a changed clock: the time moves and the timers do not.
const setClock = (to: Date) => jest.setSystemTime(to);
const showAgain = () => act(async () => mockShow());

// The hook under test is the only one listening.
const tell = (state: AppStateStatus) =>
  act(async () => jest.mocked(AppState.addEventListener).mock.lastCall![1](state));
const comeBack = async () => {
  await tell('background');
  await tell('active');
};

const WAYS = [
  ['the app comes back to the front', comeBack],
  ['the screen is shown again', showAgain],
] as const;

beforeEach(() => jest.useFakeTimers());

async function openAt(time: Date) {
  setClock(time);
  const hook = await renderHook(() => useToday());
  return { ...hook, day: () => hook.result.current.getDate() };
}

it('moves on at midnight', async () => {
  const { day } = await openAt(jan(2, 23, 59));

  await pass(2);

  expect(day()).toBe(3);
});

describe.each(WAYS)('when %s', (_name, again) => {
  it('moves on at midnight, though the timer stood still before', async () => {
    const { day } = await openAt(jan(2, 21));
    setClock(jan(2, 23, 59));
    await again();

    await pass(2);

    expect(day()).toBe(3);
  });

  it('follows a clock set back a day, and the midnight after it', async () => {
    const { day } = await openAt(jan(3, 12));
    setClock(jan(2, 23, 59));
    await again();
    expect(day()).toBe(2);

    await pass(2);

    expect(day()).toBe(3);
  });
});

it('still moves on at midnight after the clock was set back under it', async () => {
  const { day } = await openAt(jan(2, 23));
  setClock(jan(2, 21));
  // The timer set at 23:00 goes off an hour later, which is now 22:00.
  await pass(61);
  expect(day()).toBe(2);

  await pass(120);

  expect(day()).toBe(3);
});

it('has one timer however often it is looked at, and leaves nothing behind when it is gone', async () => {
  const { unmount } = await openAt(jan(2, 12));
  for (let i = 0; i < 3; i += 1) {
    await comeBack();
    await showAgain();
  }

  // What React has queued for itself runs first.
  await pass(1);
  expect(jest.getTimerCount()).toBe(1);
  await unmount();
  await pass(1);
  expect(jest.getTimerCount()).toBe(0);
  expect(
    jest.mocked(AppState.addEventListener).mock.results.at(-1)!.value.remove,
  ).toHaveBeenCalled();
});
