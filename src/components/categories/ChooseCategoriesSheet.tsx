import { useIsFocused } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { Sheet } from '@/components/ui/Sheet';
import { useAudienceText } from '@/components/wishes/useAudienceText';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import type { useWish } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { useFiling } from './useFiling';

type ChooseCategoriesSheetProps = {
  wish: Wish;
  read: ReturnType<typeof useWish>;
  onClose: () => void;
};

// Which categories one of my wishes is in, and who will see it once that is so.
export function ChooseCategoriesSheet({ wish, read, onClose }: ChooseCategoriesSheetProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const focused = useIsFocused();
  const audienceText = useAudienceText();
  const audiences = useMyAudiences([wish], read);
  const notFiled = t('category.notFiled', { title: wish.title });
  const filing = useFiling(onClose, notFiled);
  const { lists, items } = audiences;

  const categories = lists.data?.filter((list) => !list.is_main);
  const filedIn = (listId: string) =>
    items.data?.some((item) => item.list_id === listId && item.wish_id === wish.id) ?? false;
  const ticked = (categories ?? []).filter(({ id }) => filing.isTicked(id, filedIn(id)));
  const item = ({ id }: { id: string }) => ({ list_id: id, wish_id: wish.id });
  const add = ticked.filter(({ id }) => !filedIn(id)).map(item);
  const remove = (categories ?? [])
    .filter(({ id }) => filedIn(id) && !filing.isTicked(id, true))
    .map(item);
  const after = audiences.wishIn(
    wish,
    ticked.map(({ id }) => id),
  );
  // Adding can share the wish, so it waits until the sheet can say with whom.
  const unknown = add.length > 0 && (after.kind === 'checking' || after.kind === 'unknown');
  const held =
    audiences.writing || items.isFetching || lists.isFetching || read.isFetching || unknown;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch()]);
  const error = read.error ?? audiences.error;

  const body = () => {
    if (!categories || !items.data) {
      return error ? <ErrorState text={t(errorKey(error))} onRetry={retry} /> : <Loading />;
    }
    if (categories.length === 0) {
      return <Text style={[styles.body, { color: colors.ink }]}>{t('category.none')}</Text>;
    }
    return (
      <>
        {categories.map((category) => (
          <ListRow
            key={category.id}
            title={category.title ?? ''}
            checked={filing.isTicked(category.id, filedIn(category.id))}
            onPress={() => filing.toggle(category.id, filedIn(category.id))}
          />
        ))}
        {error && (
          <Notice
            kind="error"
            text={t(errorKey(error))}
            action={{ label: t('actions.retry'), onPress: retry }}
          />
        )}
        {/* The wish's own choice is only as good as its read, like the rest. */}
        <Text style={[styles.body, { color: colors.ink }]}>
          {wish.audience !== 'lists' && after.kind !== 'checking' && after.kind !== 'unknown'
            ? t('category.ownChoiceStays')
            : t(`category.whenDone.${after.kind}`, audienceText.values(after))}
        </Text>
        {filing.error && <Notice kind="error" text={`${notFiled} ${t(errorKey(filing.error))}`} />}
        <Button
          label={t('actions.done')}
          loading={filing.saving}
          disabled={!filing.saving && held}
          onPress={() => filing.save({ add, remove })}
        />
      </>
    );
  };

  return (
    <Sheet
      visible={focused}
      title={t('category.pickTitle', { title: wish.title })}
      onClose={onClose}
    >
      {body()}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: typography.body,
});
