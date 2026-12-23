// The actions on the sheet of a list shared by link, two at a time on one phone: the first is
// held on its way while the second is made, and then answers, fails or loses its answer.
// Whatever the order: a link is handed out only while it is the one that works, as far as this
// phone can know; what was not done is said; and no press does its work twice.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, screen } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import * as links from '@/lib/api/listLinks';
import * as lists from '@/lib/api/lists';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as regenerate from '@/lib/api/regenerateListLink';
import { setSessionUserId } from '@/lib/api/session';
import { i18n } from '@/lib/i18n';

import { freshApp, listId, openApp } from '../helpers/setupScreens';
import { reconnect, settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

const SEND = 'Share the link to “Birthday”';
// What the other phone calls: taken before anything here is held or counted.
const theyRenew = regenerate.regenerateListLink;
const theyShare = lists.updateListShare;
const id = () => listId('Birthday');
const list = () => mock.db.lists.find((l) => l.id === id())!;
const code = () => mock.db.list_links.find((row) => row.list_id === id())?.code;

// Every link handed to the phone, and whether it was the one that worked at that moment.
let handed: { how: 'copy' | 'share'; works: boolean }[] = [];
const hand = (how: 'copy' | 'share', url: string) =>
  handed.push({ how, works: url === `wishingwell://l/${code()}` });

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  handed = [];
  said = false;
  jest.mocked(Clipboard.setStringAsync).mockImplementation(async (url) => {
    hand('copy', url);
    return true;
  });
  jest.spyOn(Share, 'share').mockImplementation(async (content) => {
    hand('share', 'message' in content ? content.message! : '');
    return { action: 'sharedAction', activityType: undefined };
  });
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

// Whether anything has said that something was not done. Looked at after every step: a toast
// goes again after a while.
let said = false;
const SAID =
  /was not copied|was not shared|could not be confirmed|so no new one was made|could not be saved|has changed since you looked/;
const listen = () => {
  said ||= screen.queryAllByText(SAID).length > 0;
};

/**
 * Holds the next call of a function in src/lib/api/. `answer` lets the server do it now, and
 * `arrive` ends it: with that answer, or with no network, before or after the server did it.
 */
function hold(module: object, name: string) {
  const api = module as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const real = api[name];
  let holding = true;
  let serve: (() => Promise<unknown>) | undefined;
  let answered: Promise<unknown> | undefined;
  let deliver: (error?: Error, done?: boolean) => void = () => {};
  const spy = jest.spyOn(api, name).mockImplementation((...args) => {
    if (!holding) return real(...args);
    holding = false;
    serve = () => real(...args);
    return new Promise((resolve, reject) => {
      deliver = (error, done) => {
        if (done) answered ??= serve!();
        if (!error) return void answered!.then(resolve, reject);
        if (!answered) return reject(error);
        answered.then(
          () => reject(error),
          () => reject(error),
        );
      };
    });
  });
  return {
    calls: () => spy.mock.calls.length,
    started: () => serve !== undefined,
    answer: () => {
      answered ??= serve!();
      answered.catch(() => {});
    },
    arrive: (how: 'ok' | 'failed' | 'lost') =>
      deliver(how === 'ok' ? undefined : new ApiError('network'), how !== 'failed'),
  };
}

/** The next call does its work, and its answer is lost. */
function loseOnce(module: object, name: string) {
  const api = module as Record<string, (...args: unknown[]) => Promise<unknown>>;
  const next = api[name];
  jest.spyOn(api, name).mockImplementationOnce(async (...args) => {
    await next(...args);
    throw new ApiError('network');
  });
}

async function openShare() {
  await openApp(`/?category=${id()}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
  await settle();
}

/** Presses what can be pressed: a button that is off or gone takes no press. */
async function tryPress(name: string | RegExp, role: 'button' | 'radio' = 'button') {
  const found = screen.queryAllByRole(role, { name }).at(-1);
  if (!found || found.props.accessibilityState?.disabled) return false;
  await fireEvent.press(found);
  listen();
  await settle();
  listen();
  return true;
}

// The sheet's "Share" is the one with the longer label: the screen behind has one too.
const PRESS = {
  'Copy link': () => tryPress('Copy link'),
  Share: () => tryPress(SEND),
  'New link': async () => (await tryPress('New link')) && tryPress('New link'),
  '"Only me" and "Done"': async () => {
    if (!(await tryPress(/^Only me,/, 'radio'))) return false;
    await tryPress('Done');
    return tryPress('Stop the link');
  },
};
type Action = keyof typeof PRESS;

const SECONDS: Record<string, () => Promise<unknown>> = {
  ...PRESS,
  // Done, but its own answer never comes: the sheet stays open.
  '"Only me" and "Done", its answer lost': async () => {
    loseOnce(lists, 'updateListShare');
    await PRESS['"Only me" and "Done"']();
  },
  'New link, its answer lost': async () => {
    loseOnce(regenerate, 'regenerateListLink');
    await PRESS['New link']();
  },
  '"Only me" tapped': () => tryPress(/^Only me,/, 'radio'),
  '"Done"': () => tryPress('Done'),
  Close: () => tryPress('Close'),
  'a new read': reconnect,
  'a new link from another phone, and a new read': async () => {
    // There is none to replace when this phone has just ended it.
    if (list().share === 'link') await act(() => theyRenew(id()));
    await reconnect();
  },
  'the end of the link from another phone, and a new read': async () => {
    await act(() => theyShare(id(), 'private'));
    await reconnect();
  },
  'a log out and in again': async () => {
    setSessionUserId(null);
    setSessionUserId(PEOPLE.owner.id);
  },
};

// The call each first action waits on.
const HELD: Record<Action, [object, string]> = {
  'Copy link': [links, 'fetchListLink'],
  Share: [links, 'fetchListLink'],
  'New link': [regenerate, 'regenerateListLink'],
  '"Only me" and "Done"': [lists, 'updateListShare'],
};

const ANSWERS = [
  'answered before, arriving after',
  'answered after',
  'failing',
  'done, and the answer lost',
] as const;

jest.setTimeout(20_000);

describe.each(Object.keys(HELD) as Action[])('"%s" on its way, then', (first) => {
  it.each(Object.keys(SECONDS).flatMap((second) => ANSWERS.map((answer) => ({ second, answer }))))(
    '$second, the first $answer',
    async ({ second, answer }) => {
      await openShare();
      const call = hold(...HELD[first]);
      const before = code();
      expect(await PRESS[first]()).toBe(true);
      expect(call.started()).toBe(true);
      if (answer === 'answered before, arriving after') await act(async () => call.answer());

      await SECONDS[second]();
      listen();

      await act(async () =>
        call.arrive(
          answer === 'failing' ? 'failed' : answer === 'done, and the answer lost' ? 'lost' : 'ok',
        ),
      );
      listen();
      await settle();
      listen();

      // Handed out only while it works, and once.
      expect(handed.filter((h) => !h.works)).toEqual([]);
      expect(handed.filter((h) => h.how === 'copy').length).toBeLessThanOrEqual(1);
      expect(handed.filter((h) => h.how === 'share').length).toBeLessThanOrEqual(1);
      // What was not done is said, unless the session that asked is over.
      const done = {
        'Copy link': () => handed.some((h) => h.how === 'copy'),
        Share: () => handed.some((h) => h.how === 'share'),
        'New link': () => code() !== before,
        '"Only me" and "Done"': () => list().share === 'private',
      }[first]();
      if (!done && second !== 'a log out and in again') {
        expect(said).toBe(true);
      }
      // One write per press. The other phone's end of the link is a write of its own.
      if (first === 'New link') expect(call.calls()).toBe(1);
      if (first === '"Only me" and "Done"') expect(call.calls()).toBe(1);
    },
  );
});
