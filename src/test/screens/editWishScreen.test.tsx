import { act } from '@testing-library/react-native';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor } from 'expo-router/testing-library';

import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { i18n } from '@/lib/i18n';

import { freshApp, openApp, press, seededId } from '../helpers/setupScreens';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));

const HIDDEN = { includeHiddenElements: true };
const stored = (id: string) => mock.db.wishes.find((w) => w.id === id);
const type = (label: string, value: string) =>
  fireEvent.changeText(screen.getByLabelText(label), value);
const question = () => screen.queryByRole('header', { name: 'Discard your changes?' });

/** From the wish to its form, as a person gets there. */
async function openForm(title: string) {
  const id = seededId(title);
  await openApp(`/wish/${id}`);
  await screen.findByRole('header', { name: title });
  await press('button', 'Edit');
  await screen.findByRole('header', { name: 'Edit wish' });
  return id;
}

describe('editing a wish of mine', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);

  it('starts with what the wish has', async () => {
    await openForm('Ceramic vase');

    expect(screen.getByLabelText('Title').props.value).toBe('Ceramic vase');
    expect(screen.getByLabelText('Price').props.value).toBe('329,50');
    expect(screen.getByLabelText('Currency').props.value).toBe('SEK');
    expect(screen.getByLabelText('Link').props.value).toBe('');
  });

  it('saves every field and shows the wish with them, seen by the same people', async () => {
    const id = await openForm('Headphones');

    await type('Title', ' Earbuds ');
    await type('Link', 'example.com/earbuds');
    await type('Price', '1 299,50');
    await type('Currency', 'eur');
    await type('Shop', 'Example Sound');
    await type('Note', 'The small ones.');
    await press('button', 'Save');

    expect(await screen.findByRole('header', { name: 'Earbuds' })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/wish/${id}`);
    expect(stored(id)).toMatchObject({
      title: 'Earbuds',
      url: 'https://example.com/earbuds',
      price: 1299.5,
      currency: 'EUR',
      store_name: 'Example Sound',
      note: 'The small ones.',
      audience: 'people',
    });
    expect(screen.getByText('Example Sound')).toBeOnTheScreen();
    expect(await screen.findByLabelText('Who can see this: Bo')).toBeOnTheScreen();
    expect(question()).toBeNull();
  });

  it('clears what is emptied', async () => {
    const id = await openForm('Reading lamp');

    await type('Link', '');
    await type('Price', '');
    await type('Shop', '');
    await press('button', 'Save');

    await screen.findByRole('header', { name: 'Reading lamp' });
    expect(stored(id)).toMatchObject({
      url: null,
      price: null,
      currency: null,
      store_name: null,
    });
  });

  it('says what to put right, and writes nothing until it is', async () => {
    const id = await openForm('Sofa');

    await type('Title', ' ');
    await type('Link', 'just words');
    await type('Price', 'cheap');
    await type('Currency', 'kr');
    await press('button', 'Save');

    expect(screen.getByText('Write a title.')).toBeOnTheScreen();
    expect(screen.getByText('Write a web address, such as example.com/lamp.')).toBeOnTheScreen();
    expect(screen.getByText('Write the price in figures, such as 1 299,50.')).toBeOnTheScreen();
    expect(screen.getByText('Write three letters, such as SEK.')).toBeOnTheScreen();
    expect(stored(id)).toMatchObject({ title: 'Sofa', url: null });

    await type('Price', '10');
    expect(screen.queryByText('Write the price in figures, such as 1 299,50.')).toBeNull();
    expect(screen.getByText('Write a title.')).toBeOnTheScreen();
  });

  it('asks before unsaved changes are lost, and stays on "Cancel"', async () => {
    const id = await openForm('Sofa');
    await type('Title', 'Armchair');

    await press('button', 'Back');
    expect(question()).toBeOnTheScreen();
    await press('button', 'Cancel');

    expect(question()).toBeNull();
    expect(screen.getByLabelText('Title').props.value).toBe('Armchair');
    await press('button', 'Back');
    await press('button', 'Discard');
    expect(screen).toHavePathname(`/wish/${id}`);
    expect(stored(id)?.title).toBe('Sofa');
  });

  it('leaves at once when nothing is changed', async () => {
    const id = await openForm('Sofa');
    await type('Title', ' Sofa ');

    await press('button', 'Back');

    expect(screen).toHavePathname(`/wish/${id}`);
    expect(question()).toBeNull();
  });

  it('keeps what is typed when saving fails, and saves on the next try', async () => {
    const id = await openForm('Sofa');
    await type('Title', 'Armchair');
    mock.network = 'offline';

    await press('button', 'Save');
    expect(await screen.findByText(/No network/)).toBeOnTheScreen();
    expect(screen.getByLabelText('Title').props.value).toBe('Armchair');
    await press('button', 'Back');
    expect(question()).toBeOnTheScreen();
    await press('button', 'Cancel');

    mock.network = 'online';
    await press('button', 'Save');

    expect(await screen.findByRole('header', { name: 'Armchair' })).toBeOnTheScreen();
    expect(stored(id)?.title).toBe('Armchair');
  });

  it.each([
    ['my own list link', { pathname: '/l/[code]', params: { code: SEED_CODES.birthdayLink } }],
    ['my own page', { pathname: '/person/[id]', params: { id: PEOPLE.owner.id } }],
  ] as const)('can go back to the form after "Cancel" when %s opens over it', async (_n, href) => {
    // With the app open, the tabs lie below: only then does the link take the form away.
    const id = seededId('Sofa');
    await openApp('/');
    await act(() => router.push({ pathname: '/wish/[id]', params: { id } }));
    await screen.findByRole('header', { name: 'Sofa' });
    await press('button', 'Edit');
    await type('Title', 'Armchair');

    await act(() => router.push(href));
    // The form asks from under the screen that opened, which hides it from the queries.
    const cancel = await screen.findByRole('button', { ...HIDDEN, name: 'Cancel' });
    await fireEvent.press(cancel);
    await press('button', 'Back');

    expect(screen).toHavePathname(`/edit/${id}`);
    expect(screen.getByLabelText('Title').props.value).toBe('Armchair');
  });

  it('never carries what was typed for one wish over to another', async () => {
    const other = seededId('Cookbook');
    await openApp(`/wish/${other}`);
    await screen.findByRole('header', { name: 'Cookbook' });
    await act(() => router.replace({ pathname: '/wish/[id]', params: { id: seededId('Sofa') } }));
    await screen.findByRole('header', { name: 'Sofa' });
    await press('button', 'Edit');
    await type('Title', 'Armchair');

    await act(() => router.setParams({ id: other }));

    await waitFor(() => expect(screen.getByLabelText('Title').props.value).toBe('Cookbook'));
  });

  it('does not ask while the changes are on their way', async () => {
    const id = await openForm('Sofa');
    await type('Title', 'Armchair');
    mock.delayMs = 50;

    await press('button', 'Save');
    await press('button', 'Back');

    expect(question()).toBeNull();
    expect(screen).toHavePathname(`/wish/${id}`);
    await waitFor(() => expect(stored(id)?.title).toBe('Armchair'));
    expect(await screen.findByRole('header', { name: 'Armchair' })).toBeOnTheScreen();
  });

  it('does not undo a save that was on its way when the form opened', async () => {
    const id = await openForm('Sofa');
    await type('Title', 'Armchair');
    mock.delayMs = 200;
    await press('button', 'Save');
    await press('button', 'Back');
    await press('button', 'Edit');
    expect(screen.getByLabelText('Title').props.value).toBe('Sofa');

    await type('Note', 'Green.');
    await press('button', 'Save');

    await waitFor(() => expect(stored(id)?.note).toBe('Green.'));
    expect(stored(id)?.title).toBe('Armchair');
  });

  it('keeps what was changed elsewhere in the fields left alone', async () => {
    const id = await openForm('Ceramic vase');
    Object.assign(stored(id)!, { price: 10, currency: 'EUR', title: 'Jug' });

    await type('Note', 'Blue.');
    await press('button', 'Save');

    await waitFor(() => expect(stored(id)?.note).toBe('Blue.'));
    expect(stored(id)).toMatchObject({ title: 'Jug', price: 10, currency: 'EUR' });
  });

  it('writes nothing and leaves when nothing is changed', async () => {
    const id = await openForm('Sofa');
    const before = { ...stored(id) };
    await type('Currency', 'EUR');

    await press('button', 'Save');

    await waitFor(() => expect(screen).toHavePathname(`/wish/${id}`));
    expect(question()).toBeNull();
    expect(stored(id)).toEqual(before);
  });

  it('says the wish is gone when it is removed while its form is open', async () => {
    const id = await openForm('Sofa');
    mock.db.wishes = mock.db.wishes.filter((w) => w.id !== id);

    await type('Title', 'Armchair');
    await press('button', 'Save');

    expect(await screen.findByRole('header', { name: 'This wish is gone' })).toBeOnTheScreen();
  });

  it("does not open someone else's wish", async () => {
    mock.db.lists.forEach((list) => (list.share = 'contacts'));
    await openApp(`/edit/${seededId('Running shoes')}`);

    expect(await screen.findByRole('header', { name: 'This wish is gone' })).toBeOnTheScreen();
    expect(screen.queryByLabelText('Title', HIDDEN)).toBeNull();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Save' })).toBeNull());
  });
});

describe('"Save" with a field that cannot be read', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(freshApp);

  // The field may be far above "Save", out of sight.
  it('names what to check beside "Save", and stops when it is put right', async () => {
    await openForm('Ceramic vase');
    await type('Title', ' ');
    await type('Link', 'not an address');
    await type('Price', '1 299 kr');
    await type('Currency', 'kronor');

    await press('button', 'Save');

    const notice = 'Not saved. Check these above: Title, Link, Price, Currency.';
    expect(screen.getByText(notice)).toBeOnTheScreen();
    await type('Title', 'Vase');
    await type('Link', '');
    await type('Currency', 'SEK');
    expect(screen.getByText('Not saved. Check these above: Price.')).toBeOnTheScreen();
    await type('Price', '1299');
    expect(screen.queryByText(/^Not saved\./)).toBeNull();
  });
});
