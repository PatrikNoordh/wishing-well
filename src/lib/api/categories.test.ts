// Making, renaming and deleting a category, and taking a wish out of one.
import { addListItem, removeListItem } from './listItems';
import { createList, deleteList, fetchLists, renameList } from './lists';
import { PEOPLE } from './mock/seed';
import { mock, resetMock } from './mock/server';
import { fetchWish } from './wishes';

const { owner, contact, otherContact, stranger } = PEOPLE;

const as = (person: { id: string }) => {
  mock.userId = person.id;
};
const list = (title: string) => mock.db.lists.find((l) => l.title === title)!;
const main = () => mock.db.lists.find((l) => l.owner_id === owner.id && l.is_main)!;
const wish = (title: string) => mock.db.wishes.find((w) => w.title === title)!;
const rowsOf = (listId: string) =>
  [mock.db.list_items, mock.db.list_shares, mock.db.list_links, mock.db.list_link_access]
    .flatMap((rows) => rows as { list_id: string }[])
    .filter((row) => row.list_id === listId);
const titles = async () => (await fetchLists(owner.id)).map((l) => l.title);

beforeEach(() => {
  resetMock();
  mock.delayMs = 0;
});

describe('a new category', () => {
  it('is mine and only mine', async () => {
    const made = await createList('Kitchen');

    expect(made).toMatchObject({ owner_id: owner.id, is_main: false, share: 'private' });
    expect(await titles()).toContain('Kitchen');
    as(contact);
    expect(await titles()).not.toContain('Kitchen');
  });

  it.each(['', '   ', 'a'.repeat(61)])('refuses the name %j', async (title) => {
    await expect(createList(title)).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('takes the longest name, counted in characters', async () => {
    await expect(createList('🎁'.repeat(60))).resolves.toBeDefined();
  });
});

describe('renaming a category', () => {
  it('changes the name and nothing else', async () => {
    const { id, share } = list('Home decor');

    await renameList(id, 'Living room');

    expect(mock.db.lists.find((l) => l.id === id)).toMatchObject({ title: 'Living room', share });
    expect(rowsOf(id)).toHaveLength(3);
  });

  it.each(['', '   ', 'a'.repeat(61)])('refuses the name %j', async (title) => {
    const { id } = list('Christmas');

    await expect(renameList(id, title)).rejects.toMatchObject({ code: 'invalid_input' });
    expect(list('Christmas')).toBeDefined();
  });

  it('is the owner only', async () => {
    const { id } = list('Christmas');
    as(contact);

    await expect(renameList(id, 'Mine now')).rejects.toMatchObject({ code: 'not_allowed' });
    expect(list('Christmas')).toBeDefined();
  });

  it('gives "All" no name', async () => {
    await expect(renameList(main().id, 'Everything')).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });
});

describe('deleting a category', () => {
  it.each(['Home decor', 'Birthday'])('keeps its wishes: %s', async (title) => {
    const { id } = list(title);
    const wishes = mock.db.wishes.length;
    expect(rowsOf(id)).not.toEqual([]);
    mock.db.list_link_access.push({ list_id: id, user_id: contact.id, created_at: '' });

    await deleteList(id);

    expect(mock.db.lists.some((l) => l.id === id)).toBe(false);
    expect(rowsOf(id)).toEqual([]);
    expect(mock.db.wishes).toHaveLength(wishes);
  });

  it('leaves another person’s alone, without a word', async () => {
    const { id } = list('Christmas');
    as(contact);

    await deleteList(id);

    expect(list('Christmas')).toBeDefined();
    expect(rowsOf(id)).not.toEqual([]);
  });

  it('never takes "All"', async () => {
    await expect(deleteList(main().id)).rejects.toMatchObject({ code: 'main_list_protected' });
    expect(main()).toBeDefined();
  });
});

describe('taking a wish out of a category', () => {
  const lamp = () => ({ list_id: list('Christmas').id, wish_id: wish('Reading lamp').id });
  const filed = () =>
    mock.db.list_items.some((i) => i.list_id === lamp().list_id && i.wish_id === lamp().wish_id);

  it('takes it out of that one only, also when sent twice', async () => {
    const before = mock.db.list_items.length;

    await removeListItem(lamp());
    await removeListItem(lamp());

    expect(filed()).toBe(false);
    expect(mock.db.list_items).toHaveLength(before - 1);
  });

  it('is the owner only', async () => {
    as(contact);

    await removeListItem(lamp());
    await expect(addListItem(lamp())).rejects.toMatchObject({ code: 'not_allowed' });

    expect(filed()).toBe(true);
  });
});

describe('who sees a wish of mine after its categories change', () => {
  const sofa = () => ({ list_id: list('Christmas').id, wish_id: wish('Sofa').id });
  const seenBy = async () => {
    const seen = [];
    for (const person of [contact, otherContact, stranger]) {
      as(person);
      if (await fetchWish(wish('Sofa').id)) seen.push(person.name);
    }
    as(owner);
    return seen;
  };

  it('is those of a shared category, from when it is put in until it is taken out', async () => {
    expect(await seenBy()).toEqual([]);
    await addListItem(sofa());
    expect(await seenBy()).toEqual(['Bo', 'Cleo']);
    await removeListItem(sofa());
    expect(await seenBy()).toEqual([]);
  });

  it('is nobody through a category that is deleted, or one that is blocked away', async () => {
    mock.db.blocks.push({ blocker_id: owner.id, blocked_id: contact.id, created_at: '' });
    await addListItem(sofa());
    expect(await seenBy()).toEqual(['Cleo']);

    await deleteList(sofa().list_id);

    expect(await seenBy()).toEqual([]);
  });
});
