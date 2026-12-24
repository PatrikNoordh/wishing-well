import { useIsFocused } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { useAudienceText } from '@/components/wishes/useAudienceText';
import { useAuth } from '@/contexts/AuthContext';
import { useColumns } from '@/hooks/useColumns';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useWishes } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { List } from '@/lib/api/types';
import { sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { useFiling } from './useFiling';

type ChooseWishesSheetProps = { category: List; onClose: () => void };

// Which of my wishes are in a category. It says who will see the ones ticked.
export function ChooseWishesSheet({ category, onClose }: ChooseWishesSheetProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { userId } = useAuth();
  const focused = useIsFocused();
  const audienceText = useAudienceText();
  const wishes = useWishes(userId);
  const audiences = useMyAudiences([], wishes);
  const { lists, items } = audiences;
  const current = lists.data?.find((list) => list.id === category.id) ?? category;
  const name = current.title ?? '';
  const notSaved = t('category.wishesNotFiled', { name });
  const filing = useFiling(onClose, notSaved);
  // Where one card fits in a row, the text does not fit under the wishes.
  const largeFont = useColumns() === 1;
  const rows = useRef<FlatList>(null);

  const filed = (wishId: string) =>
    items.data?.some((item) => item.list_id === category.id && item.wish_id === wishId) ?? false;
  const item = ({ id }: { id: string }) => ({ list_id: category.id, wish_id: id });
  const all = wishes.data ?? [];
  const add = all.filter(({ id }) => !filed(id) && filing.isTicked(id, false)).map(item);
  const remove = all.filter(({ id }) => filed(id) && !filing.isTicked(id, true)).map(item);

  const audience = audiences.listOf(current);
  const ownChoiceTicked = all.some(
    (wish) => wish.audience !== 'lists' && filing.isTicked(wish.id, filed(wish.id)),
  );
  const unknown = add.length > 0 && (audience.kind === 'checking' || audience.kind === 'unknown');
  const held =
    audiences.writing || items.isFetching || lists.isFetching || wishes.isFetching || unknown;
  // Deleted on another phone: nothing can be put in it.
  const gone = lists.isSuccess && !lists.data.some((list) => list.id === category.id);
  const retry = () => void Promise.all([wishes.refetch(), audiences.refetch()]);
  const error = wishes.error ?? audiences.error;
  // Nor does it with an error beside it.
  const textFirst = largeFont || !!error || !!filing.error;
  // Over the wishes, an error that arrives may be above what is in sight.
  useEffect(() => {
    if (error || filing.error) rows.current?.scrollToOffset({ offset: 0 });
  }, [error, filing.error]);

  const body = () => {
    if (gone) return <Empty text={t('category.gone')} />;
    if (!wishes.data || !items.data) {
      return error ? <ErrorState text={t(errorKey(error))} onRetry={retry} /> : <Loading />;
    }
    const notes = (
      <View testID="choose-wishes-notes" style={styles.notes}>
        {error && (
          <Notice
            kind="error"
            text={t(errorKey(error))}
            action={{ label: t('actions.retry'), onPress: retry }}
          />
        )}
        {filing.error && <Notice kind="error" text={`${notSaved} ${t(errorKey(filing.error))}`} />}
        {/* "Only me" here is a category that shares nothing: there is nothing to say. */}
        {audience.kind !== 'onlyMe' && (
          <Text style={[styles.text, { color: colors.ink }]}>
            {t(`category.sharedWhenDone.${audience.kind}`, audienceText.values(audience))}
            {ownChoiceTicked && ` ${t('category.ownChoiceExcept')}`}
          </Text>
        )}
      </View>
    );
    return (
      <View testID="choose-wishes" style={styles.body}>
        <FlatList
          ref={rows}
          testID="choose-wishes-rows"
          data={wishes.data}
          extraData={[filing, items.data]}
          keyExtractor={(wish) => wish.id}
          renderItem={({ item: wish }) => (
            <ListRow
              title={wish.title}
              subtitle={wish.audience === 'lists' ? undefined : t('category.ownChoice')}
              checked={filing.isTicked(wish.id, filed(wish.id))}
              onPress={() => filing.toggle(wish.id, filed(wish.id))}
            />
          )}
          // Over the wishes, the text scrolls with them and stays whole.
          ListHeaderComponent={textFirst ? notes : undefined}
          ListEmptyComponent={<Empty text={t('category.noWishes')} />}
          style={styles.rows}
        />
        {!textFirst && notes}
        <Button
          label={t('actions.done')}
          loading={filing.saving}
          disabled={!filing.saving && held}
          onPress={() => filing.save({ add, remove })}
        />
      </View>
    );
  };

  return (
    <Sheet
      visible={focused}
      title={t('category.chooseTitle', { name })}
      onClose={onClose}
      scroll={false}
    >
      {body()}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { flexShrink: 1, gap: spacing.space3 },
  rows: { flexShrink: 1, flexGrow: 0, minHeight: sizes.sheetListMinHeight },
  // Never squeezed: a part of a sentence says the wrong thing. The wishes give way instead.
  notes: { flexShrink: 0, gap: spacing.space3 },
  text: typography.body,
});
