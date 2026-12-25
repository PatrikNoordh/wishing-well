// The owner never learns that a wish is reserved. Every screen they can reach, and deleting,
// editing and sharing from there, shows, announces and asks the server exactly the same with
// none, some or all of their wishes reserved.
import { act } from '@testing-library/react-native';
import { router, type Href } from 'expo-router';
import { fireEvent, screen } from 'expo-router/testing-library';
import { AccessibilityInfo } from 'react-native';

import * as acceptInvite from '@/lib/api/acceptInvite';
import * as auth from '@/lib/api/auth';
import * as blocks from '@/lib/api/blocks';
import * as connections from '@/lib/api/connections';
import * as invites from '@/lib/api/invites';
import * as listItems from '@/lib/api/listItems';
import * as listLinkAccess from '@/lib/api/listLinkAccess';
import * as listLinks from '@/lib/api/listLinks';
import * as listOpeners from '@/lib/api/listOpeners';
import * as lists from '@/lib/api/lists';
import * as listShares from '@/lib/api/listShares';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import * as openListLink from '@/lib/api/openListLink';
import * as photos from '@/lib/api/photos';
import * as previewInvite from '@/lib/api/previewInvite';
import * as profiles from '@/lib/api/profiles';
import * as regenerateListLink from '@/lib/api/regenerateListLink';
import * as reservations from '@/lib/api/reservations';
import * as wishAudience from '@/lib/api/wishAudience';
import * as wishes from '@/lib/api/wishes';
import { i18n } from '@/lib/i18n';

import { words } from '../helpers/screenQueries';
import { freshApp, openApp, seededId } from '../helpers/setupScreens';
import { settle } from '../helpers/twoPhones';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const { owner, contact, otherContact, stranger } = PEOPLE;

// Every module of src/lib/api/ that asks the server something.
const API = {
  acceptInvite,
  auth,
  blocks,
  connections,
  invites,
  listItems,
  listLinkAccess,
  listLinks,
  listOpeners,
  lists,
  listShares,
  openListLink,
  photos,
  previewInvite,
  profiles,
  regenerateListLink,
  reservations,
  wishAudience,
  wishes,
};

// Ids and times differ between two seeds, so they are blanked.
const blank = (text: string) =>
  text.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, 'time');

beforeAll(() => i18n.changeLanguage('en'));
afterEach(() => jest.restoreAllMocks());

/** Which of the owner's wishes are taken, by someone they know or not. */
const RESERVED = {
  none: () => false,
  some: (index: number) => index % 2 === 0,
  all: () => true,
};

/** Everything the owner reads or hears on the way, and everything the app asks. */
async function walk(reserved: (index: number) => boolean) {
  freshApp();
  // Someone blocked, and someone who has opened the link.
  mock.db.connections = mock.db.connections.filter((c) => c.user_b !== otherContact.id);
  mock.db.blocks.push({ blocker_id: owner.id, blocked_id: otherContact.id, created_at: '' });
  const birthday = mock.db.lists.find((l) => l.title === 'Birthday')!.id;
  mock.db.list_link_access.push({ list_id: birthday, user_id: stranger.id, created_at: '' });
  // What the owner is buying stays; what others are buying of theirs varies.
  mock.db.reservations = mock.db.reservations.filter((r) => r.reserved_by === owner.id);
  mock.db.wishes
    .filter((w) => w.owner_id === owner.id)
    .forEach((wish, index) => {
      if (!reserved(index)) return;
      const reservedBy = wish.title === 'Coffee grinder' ? stranger.id : contact.id;
      mock.db.reservations.push({ wish_id: wish.id, reserved_by: reservedBy, created_at: '' });
    });

  const asked: string[] = [];
  Object.entries(API).forEach(([file, module]) => {
    const api = module as Record<string, (...args: unknown[]) => unknown>;
    Object.entries(api).forEach(([name, real]) => {
      if (typeof real !== 'function') return;
      jest.spyOn(api, name).mockImplementation((...args) => {
        asked.push(blank(`${file}.${name} ${JSON.stringify(args)}`));
        return real(...args);
      });
    });
  });
  const announced: string[] = [];
  jest
    .spyOn(AccessibilityInfo, 'announceForAccessibility')
    .mockImplementation((said) => void announced.push(said));

  const app = await openApp('/');
  const seen: string[] = [];
  const look = async (where: string) => {
    await settle();
    await settle();
    seen.push(`${where}\n${blank(words())}`);
  };
  const go = async (href: Href) => {
    await act(async () => router.navigate(href));
    await look(String(href).replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, 'id'));
  };
  // The one pressed last is the one on top.
  const tap = async (name: string | RegExp, role: 'button' | 'radio' = 'button') => {
    await fireEvent.press(screen.getAllByRole(role, { name }).at(-1)!);
    await look(String(name));
  };

  await go('/');
  await tap(/^Share “All”/);
  await tap('Close');
  await tap('Birthday');
  await tap(/^Share “Birthday”/);
  expect(screen.getByText('Opened by')).toBeOnTheScreen();
  await tap('Close');
  await tap('Christmas');
  await tap('Options for Christmas');
  await tap('Delete category');
  await tap('Cancel');
  await tap(/^Share “Christmas”/);
  await tap(/^Only me,/, 'radio');
  await tap('Done');

  const cookbook = seededId('Cookbook');
  const sofa = seededId('Sofa');
  await go(`/wish/${cookbook}`);
  await tap('Categories');
  await tap('Close');
  await tap('Delete wish');
  await tap('Cancel');
  await tap('Who can see this?');
  await tap(/^Only me,/, 'radio');
  await tap('Done');
  await tap('Edit');
  await fireEvent.changeText(screen.getByLabelText('Title'), 'Recipes');
  await tap('Save');
  expect(mock.db.wishes.find((w) => w.id === cookbook)!.title).toBe('Recipes');

  const elsewhere: Href[] = [
    `/edit/${sofa}`,
    '/add',
    `/person/${owner.id}`,
    `/person-wish/${cookbook}`,
    `/l/${SEED_CODES.birthdayLink}`,
    `/person/${contact.id}`,
    '/people',
    '/reserved',
    '/me',
    '/blocked',
    '/profile',
    '/welcome',
    '/onboarding',
    '/sign-in',
    `/invite/${SEED_CODES.inviteFromOwner}`,
    '/developer',
  ];
  for (const href of elsewhere) await go(href);

  await go(`/wish/${cookbook}`);
  await tap('Delete wish');
  await tap('Delete');
  expect(mock.db.wishes.some((w) => w.id === cookbook)).toBe(false);
  await go('/');

  await app.unmount();
  jest.restoreAllMocks();
  return { seen, announced, asked };
}

it('shows, announces and asks the same however many wishes are reserved', async () => {
  const none = await walk(RESERVED.none);
  const some = await walk(RESERVED.some);
  const all = await walk(RESERVED.all);

  expect(none.asked).toEqual(expect.arrayContaining(['wishes.deleteWish ["id"]']));
  expect(some).toEqual(none);
  expect(all).toEqual(none);
}, 30_000);
