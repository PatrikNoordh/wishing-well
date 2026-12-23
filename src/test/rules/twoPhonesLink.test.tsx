// Two phones, one owner, and the link: "New link" here replaces only the link the sheet showed,
// and "Copy link" and "Share" hand out the link as it is at the press. "Done" is in
// twoPhonesList.test.tsx.
//
// Not covered, as it takes a database function: both read the link and then act on it, so what
// another phone does between the two is not seen.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Share } from 'react-native';

import * as links from '@/lib/api/listLinks';
import * as listShares from '@/lib/api/listShares';
import * as lists from '@/lib/api/lists';
import { mock } from '@/lib/api/mock/server';
import { regenerateListLink } from '@/lib/api/regenerateListLink';
import { i18n } from '@/lib/i18n';

import { button } from '../helpers/screenQueries';
import { freshApp, listId, openApp, press } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';
import { reconnect, settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const copy = jest.mocked(Clipboard.setStringAsync);

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  copy.mockClear();
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

const id = () => listId('Birthday');
const share = () => mock.db.lists.find((l) => l.id === id())!.share;
const code = () => mock.db.list_links.find((row) => row.list_id === id())?.code;

// What the other phone does.
const THERE: Record<string, () => Promise<unknown>> = {
  'makes a new link': () => regenerateListLink(id()),
  'stops sharing by link': () => lists.updateListShare(id(), 'private'),
  'stops the link and makes another': async () => {
    await lists.updateListShare(id(), 'private');
    await lists.updateListShare(id(), 'link');
  },
};

async function openShare() {
  await openApp(`/?category=${id()}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
  await settle();
}

const confirm = async () => {
  await fireEvent.press(screen.getAllByRole('button', { name: 'New link' }).at(-1)!);
  await settle();
};

const told = () =>
  screen.queryByText(/so no new one was made|could not be confirmed|was not copied|not shared/);

jest.setTimeout(20_000);

const TIMINGS = [
  'before the press, unseen',
  'before the press, and read by the sheet',
  'while the question is open',
  'between the read and the write',
] as const;

describe('"New link"', () => {
  it.each(Object.keys(THERE).flatMap((there) => TIMINGS.map((timing) => ({ there, timing }))))(
    'here, the other phone $there $timing',
    async ({ there, timing }) => {
      await openShare();
      const shown = code()!;
      let theirs: string | undefined;
      const elsewhere = async () => {
        await act(THERE[there]);
        theirs = code();
      };
      const read = timing === TIMINGS[3] ? holdNextRead(links, 'fetchListLink') : undefined;

      if (timing === TIMINGS[0]) await elsewhere();
      if (timing === TIMINGS[1]) {
        await elsewhere();
        await reconnect();
        // Read again, so the press is about the new one, and there is none to press for when
        // the link is gone.
        if (share() !== 'link') {
          expect(screen.queryByRole('button', { name: 'New link' })).toBeNull();
          return;
        }
      }
      await press('button', 'New link');
      if (timing === TIMINGS[2]) await elsewhere();
      if (!screen.queryByText('Make a new link?')) return;
      await confirm();
      if (read) {
        await act(async () => read.answer());
        await elsewhere();
        await act(async () => read.arrive());
        await settle();
      }

      if (timing === TIMINGS[1]) {
        // Pressed for the link that is there: replaced, as asked.
        expect(code()).not.toBe(theirs);
      } else if (timing === TIMINGS[3] && share() === 'link') {
        // The window: the link made between the read and the write is replaced too. The sheet
        // shows the one that works.
        expect(code()).not.toBe(theirs);
      } else {
        expect(code()).toBe(theirs);
        expect(told()).not.toBeNull();
      }
      expect(code()).not.toBe(shown);
      expect(share()).toBe(there === 'stops sharing by link' ? 'private' : 'link');
      if (code()) expect(screen.getByText(`wishingwell://l/${code()}`)).toBeOnTheScreen();
    },
  );

  it('is pressed for once, also when the question is answered twice', async () => {
    const read = holdNextRead(links, 'fetchListLink');
    await openShare();
    await act(async () => read.arrive());
    await settle();
    await press('button', 'New link');
    const answer = screen.getAllByRole('button', { name: 'New link' }).at(-1)!;

    await fireEvent.press(answer);
    await fireEvent.press(answer);
    await settle();

    expect(read.calls()).toBeGreaterThan(0);
    expect(told()).toBeNull();
  });
});

describe.each([
  ['Copy link', () => copy.mock.calls],
  ['Share the link to “Birthday”', () => jest.mocked(Share.share).mock.calls],
])('"%s"', (name, calls) => {
  const sent = () => JSON.stringify(calls());

  it.each(
    Object.keys(THERE).flatMap((there) =>
      [TIMINGS[0], TIMINGS[1]].map((timing) => ({ there, timing })),
    ),
  )('here, the other phone $there $timing', async ({ there, timing }) => {
    await openShare();
    const shown = code()!;
    await act(THERE[there]);
    if (timing === TIMINGS[1]) await reconnect();

    if (screen.queryByRole('button', { name })) await press('button', name);
    await settle();

    expect(sent()).not.toContain(shown);
    if (code()) expect(sent()).toContain(code());
    else {
      expect(calls()).toHaveLength(0);
      if (timing === TIMINGS[0]) expect(told()).not.toBeNull();
    }
  });

  it('is off while the sheet reads, as it opens and on a new read', async () => {
    const first = holdNextRead(listShares, 'fetchMyListShares');
    await openShare();
    expect(screen.queryByRole('button', { name })?.props.accessibilityState.disabled).not.toBe(
      false,
    );
    await act(async () => first.arrive());
    // The link's part of the sheet appears with that read, and then makes its own.
    await settle();
    await settle();
    expect(button(name)).toBeEnabled();

    first.holdAgain();
    await reconnect();

    expect(button(name)).toBeDisabled();
    expect(button('New link')).toBeDisabled();
    await act(async () => first.arrive());
    await settle();
    expect(button(name)).toBeEnabled();
  });
});
