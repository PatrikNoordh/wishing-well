// "Done" on a sheet here with the other phone's save at a chosen moment, and what may then be.
import { act } from '@testing-library/react-native';
import { screen } from 'expo-router/testing-library';

import { ApiError } from '@/lib/api/errors';

import { button } from './screenQueries';
import { press } from './setupScreens';
import { holdNextRead } from './slowReads';
import { settle, reconnect } from './twoPhones';

// When the other phone saves, seen from "Done" here.
export const TIMINGS = [
  'before "Done", unseen',
  'before "Done", and read by the sheet after the tap',
  'between the read and the writes',
  'just before the last write',
  'after the last write',
  'after a "Done" here that failed at its last write',
] as const;
export type Timing = (typeof TIMINGS)[number];

/** The moments there are: there is none in a read, or a write, that is not made. */
export const moments = (saves: boolean, writes: boolean) =>
  writes ? TIMINGS : TIMINGS.slice(0, saves ? 3 : 2);

export const midSave = (timing: Timing) => timing === TIMINGS[2] || timing === TIMINGS[3];

/** What is there is what the sheet showed, or what "Done" asks for, and nothing is lost. */
export const unhurt = (
  timing: Timing,
  there: string,
  shown: string,
  asked: string,
  writes: boolean,
) => (midSave(timing) ? !writes && there === shown : there === shown || there === asked);

/**
 * By the press the sheet has read what was saved there, in all it was not tapped about. A tap on
 * "Chosen people" holds no names: after a new read the boxes are those saved there.
 */
export const showsThere = (timing: Timing, tap: string, there: string) =>
  timing === TIMINGS[1] ||
  (timing === TIMINGS[5] &&
    (tap === 'nothing' || (there.startsWith('people:') && /chosen|Chosen|box/.test(tap))));

/** Runs "Done" with the other phone's save at `timing`. `held` are the calls it is timed by. */
export async function doneWith(
  timing: Timing,
  elsewhere: () => Promise<void>,
  held: { read: [object, string]; last: [object, string] },
  // Started on a link: leaving it is asked about, and answered.
  { endsLink = false } = {},
) {
  const pressDone = async () => {
    await press('button', 'Done');
    if (endsLink && screen.queryByRole('button', { name: 'Stop the link' })) {
      await press('button', 'Stop the link');
    }
  };
  if (timing === 'before "Done", unseen' || timing === TIMINGS[1]) {
    await act(elsewhere);
    if (timing === TIMINGS[1]) await reconnect();
    if (button('Done').props.accessibilityState?.disabled) return false;
    await pressDone();
    await settle();
    return true;
  }
  if (timing === TIMINGS[5]) {
    const [module, name] = held.last;
    jest
      .spyOn(module as Record<string, () => Promise<unknown>>, name)
      .mockRejectedValueOnce(new ApiError('network'));
    await pressDone();
    await settle();
    await act(elsewhere);
    await reconnect();
    if (button('Done').props.accessibilityState?.disabled) return false;
    await pressDone();
    await settle();
    return true;
  }
  const [module, name] = timing === 'between the read and the writes' ? held.read : held.last;
  const call = holdNextRead(module, name);
  await pressDone();
  await settle();
  // The call it is timed by is made: held on, the other phone's save would be held in its place.
  expect(call.started()).toBe(true);
  if (timing === 'after the last write') await act(async () => call.answer());
  await act(elsewhere);
  await act(async () => call.arrive());
  await settle();
  return true;
}
