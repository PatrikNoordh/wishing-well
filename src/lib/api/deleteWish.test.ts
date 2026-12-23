import { PEOPLE } from './mock/seed';
import { mock, resetMock } from './mock/server';
import { deletePhoto, fetchPhotoUrl, newPhotoPath, uploadPhoto } from './photos';
import { fetchMyReservations } from './reservations';
import { deleteWish } from './wishes';

const { owner, contact } = PEOPLE;

const as = (person: { id: string }) => {
  mock.userId = person.id;
};
const wish = (title: string) => mock.db.wishes.find((w) => w.title === title)!;
const rowsFor = (id: string) =>
  [mock.db.list_items, mock.db.wish_audience, mock.db.reservations]
    .flatMap((rows) => rows as { wish_id: string }[])
    .filter((row) => row.wish_id === id);

beforeEach(() => {
  resetMock();
  mock.delayMs = 0;
});

/** A file in the caller's own folder, as the app sends one. */
async function upload(uri: string) {
  const path = newPhotoPath(mock.userId!);
  await uploadPhoto(uri, path);
  return path;
}

describe('deleting a wish', () => {
  it.each(['Cookbook', 'Headphones'])(
    'takes its categories, chosen people and reservation with it: %s',
    async (title) => {
      const { id } = wish(title);
      expect(rowsFor(id)).not.toEqual([]);

      await deleteWish(id);

      expect(wish(title)).toBeUndefined();
      expect(rowsFor(id)).toEqual([]);
    },
  );

  it('leaves the reserver without it', async () => {
    await deleteWish(wish('Cookbook').id);
    as(contact);
    expect(await fetchMyReservations()).toEqual([]);
  });

  it('counts a wish that is already gone as deleted', async () => {
    const { id } = wish('Sofa');
    await deleteWish(id);
    await expect(deleteWish(id)).resolves.toBeUndefined();
  });

  it("leaves someone else's wish alone", async () => {
    const before = JSON.stringify(mock.db);
    as(contact);
    await deleteWish(wish('Reading lamp').id);
    expect(JSON.stringify(mock.db)).toBe(before);
  });
});

describe('sending a photo', () => {
  it("is refused into someone else's folder", async () => {
    const path = newPhotoPath(owner.id);
    as(contact);

    await expect(uploadPhoto('file:///small.jpg', path)).rejects.toMatchObject({
      code: 'not_allowed',
    });

    expect(mock.db.photos[path]).toBeUndefined();
  });
});

describe('deleting a photo', () => {
  it('removes the file, also when it is already gone', async () => {
    const path = await upload('file:///small.jpg');

    await deletePhoto(path);

    expect(await fetchPhotoUrl(path)).toBeNull();
    await expect(deletePhoto(path)).resolves.toBeUndefined();
  });

  it("refuses a file in someone else's folder", async () => {
    const path = await upload('file:///small.jpg');
    as(contact);

    await expect(deletePhoto(path)).rejects.toMatchObject({ code: 'not_allowed' });

    as(owner);
    expect(await fetchPhotoUrl(path)).toBe('file:///small.jpg');
  });
});
