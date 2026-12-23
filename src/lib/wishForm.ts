// What is typed in a wish's form, and what is written from it. The lengths of the title, the
// note and the shop are checked where the wish is written (src/lib/api/wishes.ts), and the
// fields stop the typing there.
import { z } from 'zod';

import type { Wish } from './api/types';
import { DEFAULT_CURRENCY, WISH_PRICE_LIMIT, WISH_URL_MAX_LENGTH } from './constants';

export type WishForm = {
  title: string;
  url: string;
  price: string;
  currency: string;
  store: string;
  note: string;
};

export const emptyWishForm: WishForm = {
  title: '',
  url: '',
  price: '',
  currency: DEFAULT_CURRENCY,
  store: '',
  note: '',
};

const SCHEME = /^([a-z][a-z0-9+.-]*):\/\//i;
// A host with a dot and no "name@" in front, then anything without spaces.
const WEB_ADDRESS = /^https?:\/\/[^\s/?#@:,.]+(\.[^\s/?#@:,.]+)+\.?(:\d+)?([/?#]\S*)?$/;

/** "example.com" gets "https://" in front, and the database wants the scheme in small letters. */
function withScheme(typed: string) {
  if (!typed) return null;
  if (!SCHEME.test(typed)) return `https://${typed}`;
  return typed.replace(SCHEME, (scheme) => scheme.toLowerCase());
}

/** "1 299,50" as it is written in Sweden, or with a point. Anything unclear is refused. */
function toAmount(typed: string) {
  const digits = typed.replace(/\s/g, '');
  if (!digits) return null;
  return /^\d+([.,]\d{1,2})?$/.test(digits) ? Number(digits.replace(',', '.')) : NaN;
}

const wishForm = z.object({
  title: z.string().trim().min(1),
  url: z
    .string()
    .trim()
    .transform(withScheme)
    .pipe(
      z
        .string()
        .regex(WEB_ADDRESS)
        .refine((url) => [...url].length <= WISH_URL_MAX_LENGTH)
        .nullable(),
    ),
  price: z.string().transform(toAmount).pipe(z.number().lt(WISH_PRICE_LIMIT).nullable()),
  currency: z
    .string()
    .trim()
    .transform((typed) => typed.toUpperCase() || DEFAULT_CURRENCY)
    .pipe(z.string().regex(/^[A-Z]{3}$/)),
  store: z.string().trim(),
  note: z.string().trim(),
});

export type WishFormErrors = Partial<Record<keyof WishForm, true>>;

export function parseWishForm(form: WishForm) {
  const result = wishForm.safeParse(form);
  if (!result.success) {
    const errors: WishFormErrors = Object.fromEntries(
      result.error.issues.map((issue) => [issue.path[0], true]),
    );
    return { ok: false as const, errors };
  }
  const { title, url, price, currency, store, note } = result.data;
  return {
    ok: true as const,
    fields: {
      title,
      url,
      price,
      // A currency says nothing without a price.
      currency: price === null ? null : currency,
      store_name: store || null,
      note: note || null,
    },
  };
}

type WishFields = Extract<ReturnType<typeof parseWishForm>, { ok: true }>['fields'];

/**
 * The fields to write after an edit: those typed differently from what the form opened with. A
 * price and its currency go together.
 */
export function changedFields(start: WishForm, form: WishForm, fields: WishFields) {
  const changed = (key: keyof WishForm) => form[key].trim() !== start[key].trim();
  const { title, url, price, currency, store_name, note } = fields;
  // Without a price a new currency says nothing, and writing the pair would empty a price.
  const priced = changed('price') || (changed('currency') && price !== null);

  return {
    ...(changed('title') && { title }),
    ...(changed('url') && { url }),
    ...(priced && { price, currency }),
    ...(changed('store') && { store_name }),
    ...(changed('note') && { note }),
  };
}

export function wishFormOf(wish: Wish): WishForm {
  const { price } = wish;
  return {
    title: wish.title,
    url: wish.url ?? '',
    price:
      price === null
        ? ''
        : Number.isInteger(price)
          ? String(price)
          : price.toFixed(2).replace('.', ','),
    currency: wish.currency ?? DEFAULT_CURRENCY,
    store: wish.store_name ?? '',
    note: wish.note ?? '',
  };
}
