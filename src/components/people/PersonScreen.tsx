import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PullToRefresh } from '@/components/PullToRefresh';
import { Empty, ErrorState, Loading } from '@/components/States';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Toast, type ToastProps } from '@/components/ui/Toast';
import { WishGrid } from '@/components/ui/WishGrid';
import { CategoryChips } from '@/components/wishes/CategoryChips';
import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useBlockFromHere } from '@/hooks/useBlockFromHere';
import { useContacts, useRemoveContact } from '@/hooks/useContacts';
import { useGoBack } from '@/hooks/useGoBack';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useListItems } from '@/hooks/useListItems';
import { useLists } from '@/hooks/useLists';
import { useProfile } from '@/hooks/useProfile';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import {
  useIsReserving,
  useReservations,
  useReserveWish,
  useUnreserveWish,
} from '@/hooks/useReservations';
import { useWishes } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import type { Wish } from '@/lib/api/types';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { PersonMenu } from './PersonMenu';
import { PersonWishCard } from './PersonWishCard';
import { useBirthdayText } from './useBirthdayText';

type PersonScreenProps = {
  // Someone else than the signed-in person: the routes send you to your own wishes.
  personId: string;
  // The one list a link led to. Without it: everything shared, with chips.
  listId?: string;
};

// What someone shares with me. It shows only what the reads give, and never counts, names or
// hints at the rest.
export function PersonScreen({ personId, listId }: PersonScreenProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { userId } = useAuth();
  const router = useRouter();
  const goBack = useGoBack();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const contacts = useContacts();
  const remove = useRemoveContact();
  const birthdayText = useBirthdayText();
  useReadOnReturn();
  const profile = useProfile(personId);
  const lists = useLists(personId);
  const wishes = useWishes(personId);
  const items = useListItems(personId);
  const reservations = useReservations(personId);
  const reserving = useIsReserving();
  const reserve = useReserveWish();
  const unreserve = useUnreserveWish();
  const [chosen, setChosen] = useState<string>();
  const [toast, setToast] = useState<ToastProps['toast']>(null);
  const { blocking, blockPerson } = useBlockFromHere({
    onBlocked: () => router.dismissTo('/people'),
    onFailed: (message) => setToast({ message, tone: 'error' }),
  });

  const reads = [profile, lists, wishes, items];
  const fetching = reads.some((read) => read.isFetching);
  // Without the contacts "Remove contact" is missing, so a failed read of them is said too.
  const all = [...reads, reservations, contacts];
  const error = all.find((read) => read.error)?.error;
  const retry = () => void Promise.all(all.map((read) => read.refetch()));

  const person = profile.data;
  const linked = lists.data?.find((list) => list.id === listId);
  // The person, or the list of the link, is not there for me. Why is never said.
  const gone = person === null || (listId !== undefined && lists.data !== undefined && !linked);
  const goneText = listId ? t('errors.link_not_found') : t('person.goneText');

  // A category that is gone, or no longer shared, leaves everything in its place.
  const categories = lists.data?.filter((list) => !list.is_main) ?? [];
  const category = categories.find((list) => list.id === chosen);
  const shownList = linked ?? category;
  const shown =
    !shownList || shownList.is_main
      ? wishes.data
      : wishes.data?.filter((wish) =>
          items.data?.some((item) => item.list_id === shownList.id && item.wish_id === wish.id),
        );

  const onRefused = (refusal: Error) => setToast({ message: t(errorKey(refusal)), tone: 'error' });
  // Off while a reservation is on its way, and until what is taken has been read after it.
  const disabled = reserving || !reservations.isSuccess || reservations.isFetching;

  const onRemove = async (name: string) => {
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await remove.mutateAsync(personId);
      if (isInFront()) router.dismissTo('/people');
    } catch (failure) {
      const text = `${t('person.notRemoved', { name })} ${t(errorKey(failure))}`;
      if (isInFront()) setToast({ message: text, tone: 'error' });
      else tell(text);
    }
  };

  const reservation = (wish: Wish) => {
    // Nothing about reservations on a wish of my own, whatever led here.
    if (!reservations.data || wish.owner_id === userId) return undefined;
    const row = reservations.data.find((taken) => taken.wish_id === wish.id);
    return {
      state: !row ? 'free' : row.reserved_by === userId ? 'mine' : 'taken',
      disabled,
      onReserve: () => reserve.mutate(wish.id, { onError: onRefused }),
      onUndo: () => unreserve.mutate(wish.id, { onError: onRefused }),
    } as const;
  };

  const overlay = <Toast toast={toast} onDismiss={() => setToast(null)} />;

  if (!person || !shown || !lists.data || !items.data || gone) {
    const body = () => {
      // Old data may be on its way out, as after a link was opened.
      if (fetching) return <Loading />;
      if (gone && !error) return <Empty text={goneText} />;
      if (error) return <ErrorState text={t(errorKey(error))} onRetry={retry} />;
      return <Loading />;
    };
    return (
      <Screen onBack={goBack} overlay={overlay} refreshControl={<PullToRefresh />}>
        {body()}
      </Screen>
    );
  }

  const birthday = birthdayText(person.birthday);
  // "Remove contact" is on their own page, not on the one list a link led to. "Block" is on both.
  const isContact = !listId && contacts.data?.some((contact) => contact.person.id === personId);
  const header = (
    <View style={styles.header}>
      <ScreenHeader
        title={person.display_name}
        onBack={goBack}
        trailing={
          <PersonMenu
            name={person.display_name}
            disabled={remove.isPending || blocking}
            onRemove={isContact ? () => void onRemove(person.display_name) : undefined}
            onBlock={() => void blockPerson(personId, person.display_name)}
          />
        }
      />
      {birthday && <Text style={[styles.body, { color: colors.ink }]}>{birthday}</Text>}
      {linked ? (
        <Text accessibilityRole="header" style={[styles.list, { color: colors.ink }]}>
          {linked.title ?? t('wishes.main')}
        </Text>
      ) : (
        <CategoryChips
          allLabel={t('person.allICanSee')}
          categories={categories}
          selectedId={category?.id}
          onSelect={setChosen}
        />
      )}
      {error && <ReadNotice error={error} onRetry={retry} />}
    </View>
  );

  return (
    <Screen scroll={false} padded={false} overlay={overlay}>
      <WishGrid
        wishes={shown}
        renderWish={(wish) => <PersonWishCard wish={wish} reserve={reservation(wish)} />}
        header={header}
        empty={
          // Only when nothing at all is shared: a single list shows its own wishes only.
          shownList ? (
            <Empty text={t('person.empty')} />
          ) : (
            <Empty
              title={t('person.empty')}
              text={t('person.emptyHint', { name: person.display_name })}
            />
          )
        }
        refreshControl={<PullToRefresh />}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { gap: spacing.space3 },
  body: typography.body,
  list: typography.heading,
});
