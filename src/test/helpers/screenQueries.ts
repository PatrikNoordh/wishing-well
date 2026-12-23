// Opening the app as one of the made-up people, and finding things on what it shows.
import { screen } from 'expo-router/testing-library';

import { mock } from '@/lib/api/mock/server';

import { openApp } from './setupScreens';

/** Everything a person reads or hears on the screen. */
export const words = () =>
  screen.container
    .queryAll(() => true)
    .flatMap((node) => [
      node.props.accessibilityLabel,
      ...node.children.filter((c) => typeof c === 'string'),
    ])
    .filter(Boolean)
    .join('\n');

export const openAs = (person: { id: string }, url: string) => {
  mock.userId = person.id;
  return openApp(url);
};

export const button = (name: string | RegExp) => screen.getByRole('button', { name });
export const reserveButton = (title: string) => button(`I'll buy it: ${title}`);
