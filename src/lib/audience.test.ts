import type { List, ListShareMode, Wish } from '@/lib/api/types';

import { listLine, listsAudience, othersSee, seesSomething, wishAudienceOf } from './audience';

const contacts = [
  { id: 'bo', name: 'Bo' },
  { id: 'cleo', name: 'Cleo' },
];

const list = (id: string, share: ListShareMode, isMain = false): List => ({
  id,
  owner_id: 'anna',
  is_main: isMain,
  title: isMain ? null : id,
  share,
  created_at: '',
  updated_at: '',
});

const wish = (audience: Wish['audience']): Wish => ({
  id: 'lamp',
  owner_id: 'anna',
  title: 'Lamp',
  note: null,
  url: null,
  price: null,
  currency: null,
  store_name: null,
  image_path: null,
  audience,
  created_at: '',
  updated_at: '',
});

function seenBy(
  audience: Wish['audience'],
  main: ListShareMode,
  category: ListShareMode,
  inCategory = true,
) {
  return wishAudienceOf(wish(audience), {
    lists: [list('main', main, true), list('xmas', category)],
    items: inCategory ? [{ list_id: 'xmas', wish_id: 'lamp', created_at: '' }] : [],
    shares: [
      { list_id: 'xmas', person_id: 'cleo' },
      { list_id: 'main', person_id: 'bo' },
    ],
    audiences: [{ wish_id: 'lamp', person_id: 'bo' }],
    contacts,
  });
}

describe('who sees a wish', () => {
  it('is only me while nothing it is in is shared', () => {
    expect(seenBy('lists', 'private', 'private')).toEqual({ kind: 'onlyMe' });
  });

  it('follows the main list and the categories it is in, the widest winning', () => {
    expect(seenBy('lists', 'contacts', 'private')).toEqual({ kind: 'contacts' });
    expect(seenBy('lists', 'private', 'contacts')).toEqual({ kind: 'contacts' });
    expect(seenBy('lists', 'public', 'private')).toEqual({ kind: 'link' });
  });

  // Every pair of ways two lists can be shared. A link reaches those who opened it, so it never
  // stands in for the contacts, who see the wish without it.
  it.each<[ListShareMode, ListShareMode, object]>([
    ['private', 'private', { kind: 'onlyMe' }],
    ['private', 'contacts', { kind: 'contacts' }],
    ['private', 'people', { kind: 'people', names: ['Cleo'] }],
    ['private', 'link', { kind: 'link' }],
    ['contacts', 'private', { kind: 'contacts' }],
    ['contacts', 'contacts', { kind: 'contacts' }],
    ['contacts', 'people', { kind: 'contacts' }],
    ['contacts', 'link', { kind: 'contactsAndLink' }],
    ['people', 'private', { kind: 'people', names: ['Bo'] }],
    ['people', 'contacts', { kind: 'contacts' }],
    ['people', 'people', { kind: 'people', names: ['Bo', 'Cleo'] }],
    ['people', 'link', { kind: 'peopleAndLink', names: ['Bo'] }],
    ['link', 'private', { kind: 'link' }],
    ['link', 'contacts', { kind: 'contactsAndLink' }],
    ['link', 'people', { kind: 'peopleAndLink', names: ['Cleo'] }],
    ['link', 'link', { kind: 'link' }],
  ])('says all who see a wish in a %s "All" and a %s category', (main, category, seen) => {
    expect(seenBy('lists', main, category)).toEqual(seen);
  });

  it('ignores a category it is not in', () => {
    expect(seenBy('lists', 'private', 'contacts', false)).toEqual({ kind: 'onlyMe' });
  });

  it('adds up the chosen people of its lists, by name', () => {
    expect(seenBy('lists', 'people', 'people')).toEqual({ kind: 'people', names: ['Bo', 'Cleo'] });
    expect(seenBy('lists', 'private', 'people')).toEqual({ kind: 'people', names: ['Cleo'] });
  });

  it('lets the choice on the wish win over its lists', () => {
    expect(seenBy('only_me', 'link', 'contacts')).toEqual({ kind: 'onlyMe' });
    expect(seenBy('people', 'contacts', 'link')).toEqual({ kind: 'people', names: ['Bo'] });
    expect(seenBy('only_me', 'contacts', 'link')).toEqual({ kind: 'onlyMe' });
  });

  it('is only me when a list is shared with chosen people and nobody is chosen', () => {
    expect(listsAudience([list('xmas', 'people')], [], contacts)).toEqual({ kind: 'onlyMe' });
  });
});

// A list shared with all contacts reaches those added later, also while there is none.
describe('a list shared with all contacts, by someone with no contact yet', () => {
  const list = (id: string, share: List['share'], is_main = false): List => ({
    id,
    owner_id: 'anna',
    is_main,
    title: is_main ? null : id,
    share,
    created_at: '',
    updated_at: '',
  });
  const main = list('All', 'private', true);
  const christmas = list('Christmas', 'contacts');
  const sofa: Wish = {
    id: 'sofa',
    owner_id: 'anna',
    title: 'Sofa',
    note: null,
    url: null,
    price: null,
    currency: null,
    store_name: null,
    image_path: null,
    audience: 'lists',
    created_at: '',
    updated_at: '',
  };
  const sharing = {
    lists: [main, christmas],
    items: [{ list_id: 'Christmas', wish_id: 'sofa', created_at: '' }],
    shares: [],
    audiences: [],
    contacts: [],
  };

  it('makes "All" not shared, not "Only you"', () => {
    expect(listLine(main, [sofa], sharing)).toEqual({ kind: 'notShared' });
    expect(othersSee(main, [sofa], sharing)).toBe(true);
  });

  it.each(['only_me', 'people'] as const)('says nothing of a wish with "%s"', (audience) => {
    expect(listLine(main, [{ ...sofa, audience }], sharing)).toEqual({ kind: 'onlyMe' });
  });

  it('says nothing of others for the list that is itself shared with them', () => {
    expect(othersSee(christmas, [sofa], sharing, { besidesAll: true })).toBe(false);
  });
});

describe('whether a contact sees anything of mine', () => {
  const sharing = {
    lists: [list('main', 'private', true), list('xmas', 'private')],
    items: [],
    shares: [],
    audiences: [],
    contacts,
  };
  const sees = (changes: Partial<typeof sharing>, wishes: Wish[] = [], opened = ['']) =>
    seesSomething(
      'bo',
      wishes,
      { ...sharing, ...changes },
      opened.map((user_id) => ({ user_id })),
    );

  it('not while everything is private', () => {
    expect(sees({})).toBe(false);
  });

  it.each([
    ['all contacts', { lists: [list('xmas', 'contacts')] }],
    [
      'chosen people with them among them',
      { lists: [list('xmas', 'people')], shares: [{ list_id: 'xmas', person_id: 'bo' }] },
    ],
  ])('through a list shared with %s', (_name, changes) => {
    expect(sees(changes as Partial<typeof sharing>)).toBe(true);
  });

  it('through a link they have opened', () => {
    expect(sees({ lists: [list('main', 'link', true)] }, [], ['bo'])).toBe(true);
    expect(sees({ lists: [list('main', 'link', true)] }, [], ['cleo'])).toBe(false);
  });

  it('through a wish they are chosen for, and only while it is for chosen people', () => {
    const chosen = { audiences: [{ wish_id: 'lamp', person_id: 'bo' }] } as Partial<typeof sharing>;

    expect(sees(chosen, [wish('people')])).toBe(true);
    expect(sees(chosen, [wish('only_me')])).toBe(false);
  });
});
