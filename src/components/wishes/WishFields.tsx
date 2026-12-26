import { useTranslation } from 'react-i18next';

import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import {
  CURRENCY_CODE_LENGTH,
  STORE_NAME_MAX_LENGTH,
  WISH_NOTE_MAX_LENGTH,
  WISH_PRICE_INPUT_MAX_LENGTH,
  WISH_TITLE_MAX_LENGTH,
  WISH_URL_MAX_LENGTH,
} from '@/lib/constants';

import type { useWishForm } from './useWishForm';

// The fields that can be refused, in the order they are shown.
const CHECKED = [
  ['title', 'wishForm.titleLabel'],
  ['url', 'wishForm.linkLabel'],
  ['price', 'wishForm.priceLabel'],
  ['currency', 'wishForm.currencyLabel'],
] as const;

type WishFieldsProps = {
  form: ReturnType<typeof useWishForm>;
  // While the form is saved: what was typed then would be lost when it closes.
  disabled: boolean;
  onSubmit: () => void;
};

export function WishFields({ form, disabled, onSubmit }: WishFieldsProps) {
  const { t } = useTranslation();
  const { values, errors, set } = form;
  const editable = !disabled;
  const wrong = CHECKED.filter(([field]) => errors[field]).map(([, label]) => t(label));

  return (
    <>
      <TextField
        editable={editable}
        label={t('wishForm.titleLabel')}
        value={values.title}
        onChangeText={(value) => set('title', value)}
        error={errors.title && t('wishForm.titleRequired')}
        maxLength={WISH_TITLE_MAX_LENGTH}
        returnKeyType="done"
        onSubmitEditing={onSubmit}
      />
      <TextField
        editable={editable}
        label={t('wishForm.linkLabel')}
        value={values.url}
        onChangeText={(value) => set('url', value)}
        error={errors.url && t('wishForm.linkInvalid')}
        maxLength={WISH_URL_MAX_LENGTH}
        showCount={false}
        keyboardType="url"
        autoCapitalize="none"
      />
      <TextField
        editable={editable}
        label={t('wishForm.priceLabel')}
        value={values.price}
        onChangeText={(value) => set('price', value)}
        error={errors.price && t('wishForm.priceInvalid')}
        maxLength={WISH_PRICE_INPUT_MAX_LENGTH}
        showCount={false}
        keyboardType="decimal-pad"
      />
      <TextField
        editable={editable}
        label={t('wishForm.currencyLabel')}
        value={values.currency}
        onChangeText={(value) => set('currency', value)}
        error={errors.currency && t('wishForm.currencyInvalid')}
        maxLength={CURRENCY_CODE_LENGTH}
        showCount={false}
        autoCapitalize="characters"
      />
      <TextField
        editable={editable}
        label={t('wishForm.shopLabel')}
        value={values.store}
        onChangeText={(value) => set('store', value)}
        maxLength={STORE_NAME_MAX_LENGTH}
      />
      <TextField
        editable={editable}
        label={t('wishForm.noteLabel')}
        value={values.note}
        onChangeText={(value) => set('note', value)}
        maxLength={WISH_NOTE_MAX_LENGTH}
        multiline
      />
      {/* The field may be far above "Save", out of sight. */}
      {wrong.length > 0 && (
        <Notice kind="error" text={t('wishForm.checkFields', { fields: wrong.join(', ') })} />
      )}
    </>
  );
}
