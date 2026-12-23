import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';
import { z } from 'zod';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Notice } from '@/components/ui/Notice';
import { TextField } from '@/components/ui/TextField';
import { WishPhoto } from '@/components/ui/WishPhoto';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useUpdateWish, useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import {
  NAMED_WISH_AUDIENCE,
  NEW_WISH_AUDIENCE,
  WISH_NOTE_MAX_LENGTH,
  WISH_TITLE_MAX_LENGTH,
} from '@/lib/constants';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { useAudienceText } from './useAudienceText';

// The lengths are checked where the wish is written (src/lib/api/wishes.ts), and the fields
// stop the typing there.
const form = z.object({
  title: z.string().trim().min(1),
  note: z.string().trim(),
});

type FormProps = {
  wishId: string;
  // The photo on the phone, so it never blinks while the saved one is fetched.
  photoUri: string;
  onSaved: () => void;
};

type FieldsProps = Omit<FormProps, 'wishId'> & { wish: Wish; read: ReturnType<typeof useWish> };

function Fields({ wish, read, photoUri, onSaved }: FieldsProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const audienceText = useAudienceText();
  const audiences = useMyAudiences([wish], read);
  const update = useUpdateWish();
  // Empty, not the placeholder title, so the name can be typed right away.
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const [titleMissing, setTitleMissing] = useState(false);
  const audience = audiences.wishOf(wish);
  // Until the first save the wish is only the owner's, and saving decides who else gets it.
  const unsaved = wish.audience === NEW_WISH_AUDIENCE;
  const afterSave = audiences.wishOf({ ...wish, audience: NAMED_WISH_AUDIENCE });
  // Saving shares the wish, so it waits until the form can say with whom.
  const held = unsaved && (afterSave.kind === 'checking' || afterSave.kind === 'unknown');
  const readError = read.error ?? audiences.error;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch()]);

  const submit = () => {
    if (update.isPending || held) return;
    const fields = form.safeParse({ title, note });
    if (!fields.success) {
      setTitleMissing(true);
      return;
    }
    update.mutate(
      {
        wishId: wish.id,
        changes: {
          title: fields.data.title,
          note: fields.data.note || null,
          // Who the owner has chosen since is their choice, and stays.
          ...(unsaved && { audience: NAMED_WISH_AUDIENCE }),
        },
      },
      { onSuccess: onSaved },
    );
  };

  return (
    <>
      <Card>
        <WishPhoto uri={photoUri} label={audienceText.label(audience)} />
      </Card>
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
      <TextField
        label={t('add.titleLabel')}
        value={title}
        onChangeText={(value) => {
          setTitle(value);
          setTitleMissing(false);
        }}
        error={titleMissing ? t('add.titleRequired') : undefined}
        maxLength={WISH_TITLE_MAX_LENGTH}
        returnKeyType="done"
        onSubmitEditing={submit}
      />
      <TextField
        label={t('add.noteLabel')}
        value={note}
        onChangeText={setNote}
        maxLength={WISH_NOTE_MAX_LENGTH}
        multiline
      />
      {update.error && <Notice kind="error" text={t(errorKey(update.error))} />}
      <Button label={t('add.save')} loading={update.isPending} disabled={held} onPress={submit} />
    </>
  );
}

// The form that opens on a wish just saved from its photo. Leaving it keeps the wish.
export function NewWishForm({ wishId, photoUri, onSaved }: FormProps) {
  const { t } = useTranslation();
  const wish = useWish(wishId);

  if (wish.data) {
    return <Fields wish={wish.data} read={wish} photoUri={photoUri} onSaved={onSaved} />;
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
