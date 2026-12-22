import { fetchContacts } from '../connections';
import { fetchProfile, updateProfile } from '../profiles';
import { createWish, fetchWish, fetchWishes, updateWish } from '../wishes';
import { PEOPLE } from './seed';
import { mock, request, resetMock } from './server';

const { owner, stranger } = PEOPLE;

function setDevelopmentBuild(value: boolean) {
  Object.assign(globalThis, { __DEV__: value });
}

describe('the mock server', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => {
    setDevelopmentBuild(true);
    jest.useRealTimers();
  });

  it('refuses every request outside a development build', async () => {
    setDevelopmentBuild(false);
    await expect(request(() => 'data')).rejects.toThrow('only mock data');
  });

  it('hands out copies, so a caller cannot change the store', async () => {
    const [first] = await fetchWishes(owner.id);
    const { title } = first;
    first.title = 'changed';
    first.owner_id = stranger.id;
    await expect(fetchWish(first.id)).resolves.toMatchObject({ title, owner_id: owner.id });
  });

  it('can be made to fail or to be without network', async () => {
    mock.network = 'offline';
    await expect(fetchContacts()).rejects.toMatchObject({ code: 'network' });
    mock.network = 'failing';
    await expect(fetchContacts()).rejects.toMatchObject({ code: 'unknown' });
  });

  it('answers after the delay as the person who asked, not the one signed in by then', async () => {
    jest.useFakeTimers();
    mock.delayMs = 500;
    const asked = fetchWishes(owner.id);
    mock.userId = stranger.id;
    await jest.advanceTimersByTimeAsync(500);
    await expect(asked).resolves.toHaveLength(8);
  });

  // JSON drops `undefined`, so the backend never sees such a field.
  it('leaves a field passed as undefined as it was, or at its default', async () => {
    const [wish] = await fetchWishes(owner.id);
    await expect(updateWish(wish.id, { title: undefined, note: 'n' })).resolves.toMatchObject({
      title: wish.title,
      note: 'n',
    });
    await expect(updateProfile({ display_name: undefined })).resolves.toMatchObject({
      display_name: owner.name,
    });
    await expect(fetchProfile(owner.id)).resolves.toMatchObject({ display_name: owner.name });
    const made = await createWish({ title: 'Kite', note: undefined, audience: undefined });
    expect(made).toMatchObject({ note: null, audience: 'lists' });
  });

  it('checks a price after rounding it, as numeric(12, 2) does', async () => {
    const [wish] = await fetchWishes(owner.id);
    await expect(updateWish(wish.id, { price: 9999999999.999 })).rejects.toMatchObject({
      code: 'invalid_input',
    });
    await expect(updateWish(wish.id, { price: 1.239 })).resolves.toMatchObject({ price: 1.24 });
  });

  it('keeps database-set and checked fields out of a client write', async () => {
    const [wish] = await fetchWishes(owner.id);
    const sneaky = { title: 'New', owner_id: stranger.id };
    await expect(updateWish(wish.id, sneaky)).resolves.toMatchObject({ owner_id: owner.id });
    for (const bad of [
      { title: '   ' },
      { title: 'x'.repeat(121) },
      { note: 'x'.repeat(1001) },
      { url: 'ftp://example.com' },
      { price: -1 },
      { currency: 'kr' },
    ]) {
      await expect(updateWish(wish.id, bad)).rejects.toMatchObject({ code: 'invalid_input' });
    }
    // Characters, as Postgres counts them, not UTF-16 units.
    await expect(updateWish(wish.id, { title: '🎁'.repeat(120) })).resolves.toBeTruthy();
  });
});
