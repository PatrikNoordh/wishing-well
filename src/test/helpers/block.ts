// What the block tests share: the words of the question, and what two people have between them.
import { screen } from 'expo-router/testing-library';
import { fireEvent } from '@testing-library/react-native';

import { mock } from '@/lib/api/mock/server';

import { press } from './setupScreens';

export const blockQuestion = (name: string) =>
  `You will no longer see or reach each other. Any contact between you, what you have chosen to share with each other and any reservations between you are removed. ${name} is not told.`;

export const notBlocked = (name: string) =>
  `It could not be confirmed that ${name} was blocked. No network. Check the connection and try again.`;

export const hasBlocked = (blocker: string, blocked: string) =>
  mock.db.blocks.some((row) => row.blocker_id === blocker && row.blocked_id === blocked);

/** "Options for …", "Block", and the question that follows. */
export async function askToBlock(name: string) {
  await press('button', `Options for ${name}`);
  await press('button', 'Block');
}

/** "Block" in the question, which lies over whatever opened it. */
export const confirmBlock = () =>
  fireEvent.press(screen.getAllByRole('button', { name: 'Block' }).at(-1)!);
