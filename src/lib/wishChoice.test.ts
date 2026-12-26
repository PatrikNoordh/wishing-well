import type { List, Wish } from '@/lib/api/types';

import { contactsSeeing, outcomeOf, viaLists, wishWrites, type WishFacts } from './wishChoice';

const list = (id: string, share: List['share'], is_main = false): List => ({
  id,
  owner_id: 'anna',
  is_main,
  title: is_main ? null : id,
  share,
  created_at: '',
  updated_at: '',
});
const wish: Wish = {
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
const facts: WishFacts = {
  lists: [list('All', 'private', true), list('Christmas', 'people'), list('Birthday', 'link')],
  items: ['Christmas', 'Birthday'].map((list_id) => ({ list_id, wish_id: 'sofa', created_at: '' })),
  shares: [{ list_id: 'Christmas', person_id: 'bo' }],
  audiences: [{ wish_id: 'sofa', person_id: 'eve' }],
  openers: [
    { list_id: 'Birthday', user_id: 'cleo', created_at: '' },
    { list_id: 'Birthday', user_id: 'dan', created_at: '' },
  ],
  contacts: ['bo', 'cleo', 'eve'].map((id) => ({ id, name: id })),
};

describe('contactsSeeing', () => {
  it('counts the lists and a contact who opened a link, never a stranger', () => {
    expect(contactsSeeing(wish, facts)).toEqual(['bo', 'cleo']);
  });

  it('counts an opened link only while the list is shared by link', () => {
    const lists = [list('All', 'private', true), list('Birthday', 'private')];
    expect(contactsSeeing(wish, { ...facts, lists })).toEqual([]);
  });

  it('counts every contact when a list of the wish is public', () => {
    const lists = [list('All', 'public', true)];
    expect(contactsSeeing(wish, { ...facts, lists })).toEqual(['bo', 'cleo', 'eve']);
  });

  it('is the chosen people, or nobody, when the wish has its own choice', () => {
    expect(contactsSeeing({ ...wish, audience: 'people' }, facts)).toEqual(['eve']);
    expect(contactsSeeing({ ...wish, audience: 'only_me' }, facts)).toEqual([]);
  });
});

describe('viaLists', () => {
  it('says which of its lists shows it to whom, and leaves out the unshared', () => {
    expect(viaLists({ ...wish, audience: 'only_me' }, facts)).toEqual([
      { id: 'Christmas', title: 'Christmas', audience: { kind: 'people', names: ['bo'] } },
      { id: 'Birthday', title: 'Birthday', audience: { kind: 'link' } },
    ]);
  });
});

describe('outcomeOf', () => {
  const none = new Map<string, boolean>();

  it('changes with who would see it, and not with the order', () => {
    const before = outcomeOf(wish, 'lists', none, facts);
    const more = [...facts.shares, { list_id: 'Christmas', person_id: 'eve' }];
    expect(outcomeOf(wish, 'lists', none, { ...facts, shares: more })).not.toBe(before);
    expect(outcomeOf(wish, 'people', new Map([['eve', true]]), facts)).toBe(
      outcomeOf(
        { ...wish, audience: 'people' },
        'people',
        new Map([
          ['bo', true],
          ['cleo', true],
        ]),
        facts,
      ),
    );
  });
});

describe('wishWrites', () => {
  it('takes out, then adds, then switches', () => {
    expect(wishWrites({ audience: 'lists', chosen: ['eve'] }, 'people', ['bo'])).toEqual([
      { kind: 'remove', personId: 'eve' },
      { kind: 'add', personId: 'bo' },
      { kind: 'audience', audience: 'people' },
    ]);
  });

  it('writes only the choice for the other two, and nothing that is so already but "Only me"', () => {
    expect(wishWrites({ audience: 'only_me', chosen: [] }, 'only_me', [])).toEqual([
      { kind: 'audience', audience: 'only_me' },
    ]);
    expect(wishWrites({ audience: 'people', chosen: ['bo'] }, 'only_me', [])).toEqual([
      { kind: 'audience', audience: 'only_me' },
    ]);
    expect(wishWrites({ audience: 'lists', chosen: ['bo'] }, 'lists', [])).toEqual([]);
    expect(wishWrites({ audience: 'people', chosen: ['bo'] }, 'people', ['bo'])).toEqual([]);
  });

  it('writes the choice after the people, also when it is so already', () => {
    expect(wishWrites({ audience: 'people', chosen: ['bo'] }, 'people', ['eve'])).toEqual([
      { kind: 'remove', personId: 'bo' },
      { kind: 'add', personId: 'eve' },
      { kind: 'audience', audience: 'people' },
    ]);
  });
});

describe('outcomeOf and a list opened to all contacts', () => {
  it('changes also when the same contacts see it, as those added later now would', () => {
    const chosen = {
      ...facts,
      lists: [list('All', 'private', true), list('Christmas', 'people')],
      shares: facts.contacts.map(({ id }) => ({ list_id: 'Christmas', person_id: id })),
    };
    const widened = {
      ...chosen,
      lists: [list('All', 'private', true), list('Christmas', 'contacts')],
    };

    expect(outcomeOf(wish, 'lists', new Map(), widened)).not.toBe(
      outcomeOf(wish, 'lists', new Map(), chosen),
    );
  });
});
