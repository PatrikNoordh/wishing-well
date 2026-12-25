// What is said about "I'll buy it" and "Undo": also after the screen is left, once, never to the
// next person, never "Someone got there first" about oneself, and a lost answer ends in the truth.
import { act, fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as reservations from '@/lib/api/reservations';
import { i18n } from '@/lib/i18n';

import { pull, toBack, toFront } from '../helpers/appState';
import { button, openAs, reserveButton, words } from '../helpers/screenQueries';
import { freshApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead, holdReads } from '../helpers/slowReads';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact } = PEOPLE;
const DELAY_MS = 200;

const FIRST = 'Someone got there first';
const NO_NETWORK = 'No network. Check the connection and try again.';
const NOT_RESERVED = '“Reading lamp” was not reserved.';
const NOT_CONFIRMED = 'It could not be confirmed that you are buying “Reading lamp”.';
const UNDO_NOT_CONFIRMED = 'It could not be confirmed that you are no longer buying “Cookbook”.';
const BUYING = "You're buying “Reading lamp”";
const NOT_BUYING = "You're no longer buying “Cookbook”";

const announce = () => jest.mocked(AccessibilityInfo.announceForAccessibility);
const announced = (text: string) => announce().mock.calls.filter(([said]) => said === text).length;
const reservedBy = (title: string) =>
  mock.db.reservations.find((row) => row.wish_id === seededId(title))?.reserved_by;
const takenBy = (person: { id: string }, title: string) =>
  mock.db.reservations.push({
    wish_id: seededId(title),
    reserved_by: person.id,
    created_at: '',
  });
const later = () => act(() => jest.advanceTimersByTimeAsync(DELAY_MS * 4));

/** The server does it, and the answer is lost. */
function loseAnswer(name: 'reserveWish' | 'unreserveWish') {
  const { reserveWish, unreserveWish } = reservations;
  const real = { reserveWish, unreserveWish }[name];
  return jest.spyOn(reservations, name).mockImplementation(async (id) => {
    await real(id);
    throw new ApiError('network');
  });
}

/** Presses twice before anything is drawn again. */
async function pressTwice(name: string) {
  const pressed = button(name);
  await act(async () => {
    pressed.props.onClick({});
    pressed.props.onClick({});
  });
}

const PLACES = [
  ['the card', `/person/${owner.id}`],
  ['the wish’s own screen', 'wish'],
] as const;

async function open(url: string, title = 'Reading lamp') {
  await openAs(contact, url === 'wish' ? `/person-wish/${seededId(title)}` : url);
  await settle();
  await settle();
}

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  announce().mockClear();
});
afterEach(() => jest.restoreAllMocks());

describe.each(PLACES)('on %s', (_place, url) => {
  it('announces what changed once, and keeps the button that was pressed', async () => {
    await open(url);
    const pressed = button("I'll buy it: Reading lamp");

    await fireEvent.press(pressed);
    await settle();

    // The same control, now "Undo": a screen reader stays on it.
    expect(button('Undo: Reading lamp')).toBe(pressed);
    expect(announced(BUYING)).toBe(1);
    await press('button', 'Undo: Reading lamp');
    await settle();
    expect(reserveButton('Reading lamp')).toBe(pressed);
    expect(announced("You're no longer buying “Reading lamp”")).toBe(1);
    expect(announced(BUYING)).toBe(1);
  });

  it('writes once when pressed twice before it is drawn again', async () => {
    const write = jest.spyOn(reservations, 'reserveWish');
    await open(url);

    await pressTwice("I'll buy it: Reading lamp");
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(FIRST)).toBeNull();
    expect(button('Undo: Reading lamp')).toBeEnabled();
    expect(announced(BUYING)).toBe(1);
  });

  it('says nothing of another when I reserved it on my other phone', async () => {
    await open(url);
    takenBy(contact, 'Reading lamp');

    await press('button', "I'll buy it: Reading lamp");
    await settle();

    expect(screen.queryByText(FIRST)).toBeNull();
    expect(announced(FIRST)).toBe(0);
    expect(button('Undo: Reading lamp')).toBeEnabled();
    expect(announced(BUYING)).toBe(1);
  });

  it.each([
    ['a lost answer', () => {}],
    ['a lost answer to a reservation already mine', () => void takenBy(contact, 'Reading lamp')],
  ])('ends in the truth after %s', async (_cause, arrange) => {
    const write = loseAnswer('reserveWish');
    await open(url);
    arrange();

    await press('button', "I'll buy it: Reading lamp");
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
    expect(button('Undo: Reading lamp')).toBeEnabled();
    expect(words()).not.toContain(NO_NETWORK);
    expect(announced(BUYING)).toBe(1);
  });

  it('is told of a press that did not go through', async () => {
    await open(url);
    mock.network = 'offline';

    await press('button', "I'll buy it: Reading lamp");
    await settle();

    expect(screen.getAllByText(NO_NETWORK).length).toBeGreaterThan(0);
    expect(screen.queryByText(new RegExp(NOT_CONFIRMED))).toBeNull();
    expect(announced(BUYING)).toBe(0);
    expect(reservedBy('Reading lamp')).toBeUndefined();
  });

  it.each([
    ['taken by another', () => takenBy(otherContact, 'Reading lamp'), `${NOT_RESERVED} ${FIRST}`],
    ['without network', () => (mock.network = 'offline'), `${NOT_CONFIRMED} ${NO_NETWORK}`],
  ])('is told once after the screen is left: %s', async (_cause, arrange, line) => {
    await open(url);
    arrange();
    mock.delayMs = DELAY_MS;

    await press('button', "I'll buy it: Reading lamp");
    await press('button', 'Back');
    await later();

    expect(screen.getAllByText(line)).toHaveLength(1);
    expect(announced(line)).toBe(1);
    expect(announced(FIRST)).toBe(0);
  });

  it('says nothing after the screen is left when it went through', async () => {
    await open(url);
    mock.delayMs = DELAY_MS;

    await press('button', "I'll buy it: Reading lamp");
    await press('button', 'Back');
    await later();

    expect(reservedBy('Reading lamp')).toBe(contact.id);
    expect(words()).not.toMatch(/could not|was not reserved|got there first/);
    expect(announced(BUYING)).toBe(0);
  });
});

describe.each(PLACES)('"Undo" on %s', (_place, url) => {
  it('is told after the screen is left that it did not go through', async () => {
    await open(url, 'Cookbook');
    mock.network = 'offline';
    mock.delayMs = DELAY_MS;

    await press('button', 'Undo: Cookbook');
    await press('button', 'Back');
    await later();

    expect(screen.getAllByText(`${UNDO_NOT_CONFIRMED} ${NO_NETWORK}`)).toHaveLength(1);
    expect(reservedBy('Cookbook')).toBe(contact.id);
  });

  it('writes once when pressed twice before it is drawn again', async () => {
    const write = jest.spyOn(reservations, 'unreserveWish');
    await open(url, 'Cookbook');

    await pressTwice('Undo: Cookbook');
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
    expect(announced(NOT_BUYING)).toBe(1);
  });

  it('ends in the truth after a lost answer', async () => {
    const write = loseAnswer('unreserveWish');
    await open(url, 'Cookbook');

    await press('button', 'Undo: Cookbook');
    await settle();

    expect(write).toHaveBeenCalledTimes(1);

    expect(reserveButton('Cookbook')).toBeEnabled();
    expect(words()).not.toContain(NO_NETWORK);
    expect(announced(NOT_BUYING)).toBe(1);
  });

  it('is nothing to tell when it was already undone on my other phone', async () => {
    await open(url, 'Cookbook');
    mock.db.reservations = [];

    await press('button', 'Undo: Cookbook');
    await settle();

    expect(reserveButton('Cookbook')).toBeEnabled();
    expect(announced(NOT_BUYING)).toBe(1);
  });
});

describe('from a card to the wish’s own screen', () => {
  it('is told there that the press on the card was refused', async () => {
    await open(`/person/${owner.id}`);
    takenBy(otherContact, 'Reading lamp');
    mock.delayMs = DELAY_MS;

    await press('button', "I'll buy it: Reading lamp");
    await press('button', /^Reading lamp/);
    await later();

    expect(screen.getAllByText(`${NOT_RESERVED} ${FIRST}`)).toHaveLength(1);
    expect(screen.getByText('Reserved')).toBeOnTheScreen();
  });
});

describe('a read while the write is on its way', () => {
  it.each(PLACES)('does not put an older answer over it, on %s', async (_place, url) => {
    const write = holdNextRead(reservations, 'reserveWish');
    await open(url);
    await press('button', "I'll buy it: Reading lamp");
    const reads = holdReads(reservations, 'fetchReservations');
    // Asked for before the write is done: it says "free".
    await pull();
    await act(async () => write.arrive());
    await settle();
    await act(async () => reads.arrive(1));
    await settle();
    await act(async () => reads.arrive(0));
    await settle();

    expect(button('Undo: Reading lamp')).toBeEnabled();
  });
});

// One press, what the server makes of it, what happens meanwhile, and what is then said.
type Press = {
  press: string;
  write: 'reserveWish' | 'unreserveWish';
  title: string;
};
const RESERVE: Press = {
  press: "I'll buy it: Reading lamp",
  write: 'reserveWish',
  title: 'Reading lamp',
};
const UNDO: Press = { press: 'Undo: Cookbook', write: 'unreserveWish', title: 'Cookbook' };

const lamp = () => mock.db.wishes.find((w) => w.title === 'Reading lamp')!;
const EVENTS = {
  nothing: () => {},
  'the wish is taken back': () => (lamp().audience = 'only_me'),
  'the owner blocks me': () => {
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' });
    mock.db.reservations = mock.db.reservations.filter((r) => r.reserved_by !== contact.id);
  },
  'the contact ends': () => {
    mock.db.connections = mock.db.connections.filter((c) => c.user_b !== contact.id);
    mock.db.reservations = mock.db.reservations.filter((r) => r.reserved_by !== contact.id);
  },
  'another takes it': () => {
    if (!reservedBy('Reading lamp')) takenBy(otherContact, 'Reading lamp');
  },
  'I take it on my other phone': () => {
    if (!reservedBy('Reading lamp')) takenBy(contact, 'Reading lamp');
  },
};

// 'refused' and 'failed' never reach the server's books; 'lost' does, and no answer comes.
const ANSWERS = ['as the server says', 'failed', 'lost'] as const;

const EVERY = [RESERVE, UNDO].flatMap((made) =>
  Object.keys(EVENTS).flatMap((event) =>
    ANSWERS.flatMap((answer) =>
      (['before', 'after'] as const).flatMap((when) =>
        [false, true].map(
          (left) => [made.write, event, answer, when, left ? 'left' : 'in front', made] as const,
        ),
      ),
    ),
  ),
);

describe.each(PLACES)('every answer in every order, on %s', (_place, url) => {
  it.each(EVERY)(
    '%s, %s, answered %s, %s the server does it, %s',
    async (name, event, answer, when, where, made) => {
      const { reserveWish, unreserveWish } = reservations;
      const real = { reserveWish, unreserveWish }[made.write];
      let arrive = () => {};
      const happen = EVENTS[event as keyof typeof EVENTS];
      let served: Promise<void> | undefined;
      const serve = (id: string) => {
        served = answer === 'failed' ? Promise.resolve() : real(id);
        served.catch(() => {});
      };
      jest.spyOn(reservations, made.write).mockImplementation((id: string) => {
        if (when === 'after') serve(id);
        return new Promise<void>((resolve, reject) => {
          arrive = () => {
            if (when === 'before') serve(id);
            void served!.then(
              () => (answer === 'as the server says' ? resolve() : reject(new ApiError('network'))),
              reject,
            );
          };
        });
      });
      await open(url, made.title);
      await press('button', made.press);
      await settle();
      if (where === 'left') await press('button', 'Back');
      await act(async () => void happen());
      announce().mockClear();
      await act(async () => arrive());
      await settle();

      // What the books say now is what may be claimed.
      const holder = reservedBy(made.title);
      const done = made === RESERVE ? holder === contact.id : holder !== contact.id;
      const messages = announce().mock.calls.flat();
      // Never two messages for one press.
      expect(messages.length).toBeLessThanOrEqual(1);
      const [message = ''] = messages;
      if (holder === contact.id) expect(message).not.toContain(FIRST);
      const claims = /^You're (no longer )?buying/.test(message);
      const fails = /got there first|can no longer|No network|not reserved|could not/.test(message);
      // A success is only said of what is so, or was when it was answered.
      if (claims && when === 'before') expect(done).toBe(true);
      // In front, something is always said. Elsewhere, only what did not go through.
      if (where === 'in front') expect(messages).toHaveLength(1);
      else {
        expect(claims).toBe(false);
        // A write the server did, undone by a block or an ended contact before its answer is here,
        // was still answered with a yes.
        if (!done && !(when === 'after' && answer === 'as the server says')) {
          expect(fails).toBe(true);
        }
      }
      // A failure is not said of what this very press did.
      if (fails && made === RESERVE && answer === 'as the server says' && when === 'before') {
        expect(done).toBe(false);
      }
    },
  );
});

describe('the app at the back while a write is on its way', () => {
  it.each(PLACES)('ends in the truth and says it once, on %s', async (_place, url) => {
    const write = holdNextRead(reservations, 'reserveWish');
    await open(url);
    await press('button', "I'll buy it: Reading lamp");
    await toBack();
    await act(async () => write.arrive());
    await toFront();
    await settle();

    expect(button('Undo: Reading lamp')).toBeEnabled();
    expect(announced(BUYING)).toBe(1);
  });
});
