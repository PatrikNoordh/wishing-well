import { changedFields, emptyWishForm, parseWishForm, wishFormOf } from './wishForm';
import type { Wish } from './api/types';

const form = (values: Partial<typeof emptyWishForm>) =>
  parseWishForm({ ...emptyWishForm, title: 'Kite', ...values });
const fields = (values: Partial<typeof emptyWishForm>) => {
  const result = form(values);
  if (!result.ok) throw new Error(JSON.stringify(result.errors));
  return result.fields;
};
const errors = (values: Partial<typeof emptyWishForm>) => {
  const result = form(values);
  return result.ok ? {} : result.errors;
};

describe('the wish form', () => {
  it('writes empty fields as nothing', () => {
    expect(fields({ title: '  Kite  ', note: ' ', url: ' ', store: ' ' })).toEqual({
      title: 'Kite',
      note: null,
      url: null,
      price: null,
      currency: null,
      store_name: null,
    });
  });

  it('asks for a title', () => {
    expect(errors({ title: '   ' })).toEqual({ title: true });
  });

  it.each([
    ['1 299,50', 1299.5],
    ['1\u00a0299,50', 1299.5],
    ['1\u202f299', 1299],
    ['1299.5', 1299.5],
    [' 249 ', 249],
    ['0', 0],
    ['9999999999,99', 9999999999.99],
  ])('reads the price %j', (price, amount) => {
    expect(fields({ price }).price).toBe(amount);
  });

  it.each(['-1', 'free', '1.299,50', '1,299.50', '12,345', '10000000000', '1e3', ','])(
    'refuses the price %j',
    (price) => {
      expect(errors({ price })).toEqual({ price: true });
    },
  );

  it('writes a currency only with a price, in capitals, SEK unless changed', () => {
    expect(fields({ price: '5' }).currency).toBe('SEK');
    expect(fields({ price: '5', currency: ' eur ' }).currency).toBe('EUR');
    expect(fields({ price: '5', currency: '' }).currency).toBe('SEK');
    expect(fields({ currency: 'EUR' }).currency).toBeNull();
  });

  it.each(['kr', 'EURO', 'S3K'])('refuses the currency %j', (currency) => {
    expect(errors({ currency })).toEqual({ currency: true });
  });

  it.each([
    ['example.com/lamp', 'https://example.com/lamp'],
    [' www.example.com ', 'https://www.example.com'],
    ['http://example.com', 'http://example.com'],
    ['HTTPS://Example.com/A', 'https://Example.com/A'],
    ['example.com/go?to=https://other.example', 'https://example.com/go?to=https://other.example'],
    ['example.com:8080/a', 'https://example.com:8080/a'],
    ['example.com./a', 'https://example.com./a'],
    ['sk\u00e5ne.example/a,b;c(1)', 'https://sk\u00e5ne.example/a,b;c(1)'],
  ])('writes the link %j as %j', (url, written) => {
    expect(fields({ url }).url).toBe(written);
  });

  it.each([
    'ftp://example.com',
    'javascript:alert(1)',
    'mailto:bo@example.com',
    'just words',
    'https:example.com',
    'https://example.com@other.example',
    'http:/example.com',
    'https//example.com',
    'javascript:alert(1.5)',
    'example.com:abc',
    'www,example.com',
    'example..com',
    'https://',
    'Look at https://example.com',
    `example.com/${'a'.repeat(2040)}`,
  ])('refuses the link %j', (url) => {
    expect(errors({ url })).toEqual({ url: true });
  });

  it('shows a wish as it can be typed back', () => {
    const wish: Wish = {
      id: '1',
      owner_id: '2',
      image_path: null,
      audience: 'lists',
      created_at: '',
      updated_at: '',
      title: 'Vase',
      note: null,
      url: 'https://example.com',
      price: 329.5,
      currency: null,
      store_name: 'Shop',
    };

    expect(wishFormOf(wish)).toEqual({
      title: 'Vase',
      note: '',
      url: 'https://example.com',
      price: '329,50',
      currency: 'SEK',
      store: 'Shop',
    });
    expect(wishFormOf({ ...wish, price: 1299, currency: 'EUR' })).toMatchObject({
      price: '1299',
      currency: 'EUR',
    });
  });

  it.each([
    [{}, {}],
    [{ title: ' Kite ' }, {}],
    [{ title: 'Ball' }, { title: 'Ball' }],
    [{ url: 'example.com' }, { url: 'https://example.com' }],
    [{ store: 'Shop' }, { store_name: 'Shop' }],
    [{ note: 'Red.' }, { note: 'Red.' }],
    [{ price: '5' }, { price: 5, currency: 'SEK' }],
    [{ price: '' }, { price: null, currency: null }],
    [{ currency: 'EUR' }, { price: 10, currency: 'EUR' }],
  ])('writes only what was changed: %j', (typed, written) => {
    const start = { ...emptyWishForm, title: 'Kite', price: '10' };
    const now = { ...start, ...typed };
    const result = parseWishForm(now);

    expect(result.ok && changedFields(start, now, result.fields)).toEqual(written);
  });

  it('empties no price for a currency typed where there is none', () => {
    const start = { ...emptyWishForm, title: 'Kite' };
    const now = { ...start, currency: 'EUR' };
    const result = parseWishForm(now);

    expect(result.ok && changedFields(start, now, result.fields)).toEqual({});
  });
});
