import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useWishPhoto } from '@/hooks/useWishPhoto';
import { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { NAMED_WISH_AUDIENCE, NEW_WISH_AUDIENCE } from '@/lib/constants';
import { emptyWishForm } from '@/lib/wishForm';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { DiscardGuard } from './DiscardGuard';
import { PhotoControls } from './PhotoControls';
import { useAudienceText } from './useAudienceText';
import { useSaveWish } from './useSaveWish';
import { useWishForm } from './useWishForm';
import { WishFields } from './WishFields';

type FormProps = {
  wishId: string;
  // The photo on the phone, so it never blinks while the saved one is fetched.
  photoUri: string;
  onSaved: () => void;
};

type FieldsProps = Pick<FormProps, 'onSaved'> & { wish: Wish; read: ReturnType<typeof useWish> };

function Fields({ wish, read, onSaved }: FieldsProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const audienceText = useAudienceText();
  const audiences = useMyAudiences([wish], read);
  const photo = useWishPhoto(wish);
  const { save, saving, settled, error } = useSaveWish(wish, onSaved);
  // Empty, not the placeholder title, so the name can be typed right away.
  const form = useWishForm(emptyWishForm);
  const audience = audiences.wishOf(wish);
  // Until the first save the wish is only the owner's, and saving decides who else gets it.
  const unsaved = wish.audience === NEW_WISH_AUDIENCE;
  const afterSave = audiences.wishOf({ ...wish, audience: NAMED_WISH_AUDIENCE });
  // Saving shares the wish, so it waits until the form can say with whom.
  const held = unsaved && (afterSave.kind === 'checking' || afterSave.kind === 'unknown');
  const readError = read.error ?? audiences.error;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch()]);

  const submit = () => {
    if (held) return;
    const fields = form.read();
    if (!fields) return;
    save({
      ...fields,
      // Who the owner has chosen since is their choice, and stays.
      ...(unsaved && { audience: NAMED_WISH_AUDIENCE }),
    });
  };

  return (
    <>
      <Card>
        <WishPhoto uri={photo.uri} status={photo.status} label={audienceText.label(audience)} />
      </Card>
      <PhotoControls wish={wish} disabled={settled} />
      {readError && (
        <Notice
          kind="error"
          text={t(errorKey(readError))}
          action={{ label: t('actions.retry'), onPress: retry }}
        />
      )}
      <Text style={[styles.saved, { color: colors.ink }]}>{t('add.saved')}</Text>
      {unsaved && (
        <View style={styles.sharing}>
          {audience.kind === 'onlyMe' && (
            <Text style={[styles.body, { color: colors.ink }]}>{t('add.onlyYouNow')}</Text>
          )}
          <Text style={[styles.body, { color: colors.ink }]}>{audienceText.onSave(afterSave)}</Text>
          {/* A failed read has its "Try again" above. */}
          {afterSave.kind === 'unknown' && !readError && (
            <Button label={t('actions.retry')} variant="secondary" size="small" onPress={retry} />
          )}
        </View>
      )}
      <WishFields form={form} disabled={settled} onSubmit={submit} />
      {error && <Notice kind="error" text={t(errorKey(error))} />}
      <Button label={t('wishForm.save')} loading={saving} disabled={held} onPress={submit} />
      <DiscardGuard active={form.changed && !settled} />
    </>
  );
}

// The form that opens on a wish just saved from its photo. Leaving it keeps the wish.
export function NewWishForm({ wishId, photoUri, onSaved }: FormProps) {
  const { t } = useTranslation();
  const wish = useWish(wishId);

  if (wish.data) {
    return <Fields wish={wish.data} read={wish} onSaved={onSaved} />;
  }
  if (wish.data === null) {
    return <Empty title={t('wish.goneTitle')} text={t('wish.goneText')} />;
  }
  if (wish.error) {
    return <ErrorState text={t(errorKey(wish.error))} onRetry={() => void wish.refetch()} />;
  }
  return (
    <>
      <Card>
        <WishPhoto uri={photoUri} />
      </Card>
      <Loading shape="rows" />
    </>
  );
}

const styles = StyleSheet.create({
  saved: typography.heading,
  sharing: { gap: spacing.space1 },
  body: typography.body,
});
