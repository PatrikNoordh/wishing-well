import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';

import { mock, resetMock } from '@/lib/api/mock/server';

import { appRoutes } from './appRoutes';

export function freshApp() {
  resetMock();
  mock.delayMs = 0;
}

export const openApp = (initialUrl = '/') => renderRouter(appRoutes, { initialUrl });

export const seededId = (title: string) => mock.db.wishes.find((w) => w.title === title)!.id;

export const listId = (title: string) => mock.db.lists.find((l) => l.title === title)!.id;

export const press = (role: 'button' | 'tab', name: string | RegExp) =>
  fireEvent.press(screen.getByRole(role, { name }));

/** "Save" on a new wish is held until the form knows who will see it. */
export async function pressSave() {
  await waitFor(() => expect(screen.getByRole('button', { name: 'Save' })).toBeEnabled());
  await press('button', 'Save');
}
