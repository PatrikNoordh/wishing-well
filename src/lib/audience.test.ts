import type { List, ListShareMode, Wish } from '@/lib/api/types';

import { listsAudience, wishAudienceOf } from './audience';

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
