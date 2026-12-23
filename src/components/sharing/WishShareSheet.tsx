import { useIsFocused } from 'expo-router';
import type { LucideIcon } from 'lucide-react-native';
import ListChecks from 'lucide-react-native/icons/list-checks';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { OptionRow } from '@/components/ui/OptionRow';
import { Sheet } from '@/components/ui/Sheet';
import { SHARING_ICONS, useAudienceText } from '@/components/wishes/useAudienceText';
import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useMyListLinkAccess } from '@/hooks/useLists';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { useShareWish } from '@/hooks/useShareWish';
import { useWish } from '@/hooks/useWishes';
import { errorKey, SharingChangedError } from '@/lib/api/errors';
import type { WishAudienceMode } from '@/lib/api/types';
import { markChosen } from '@/lib/chosenWishes';
import { ownChoice, sameIds, toggled } from '@/lib/sharing';
import { contactsSeeing, outcomeOf, viaLists, type Via, type WishFacts } from '@/lib/wishChoice';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { ChoosePeople } from './ChoosePeople';

type WishShareSheetProps = { wishId: string; onClose: () => void };

// "Who can see this?" for one of my wishes: its own choice, which wins over its lists. Nothing
// is written before "Done". Nothing here reads reservations.
export function WishShareSheet({ wishId, onClose }: WishShareSheetProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const focused = useIsFocused();
  const isInFront = useIsInFront();
  const tell = useNotice();
  const audienceText = useAudienceText();
  const read = useWish(wishId);
  const wish = read.data;
  const audiences = useMyAudiences(wish ? [wish] : [], read);
  const openers = useMyListLinkAccess();
  const save = useShareWish();
  // Only what was tapped is held, so the rest follows what is read.
  const [picked, setPicked] = useState<WishAudienceMode>();
  const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [saved, setSaved] = useState(false);
  // What the sheet said when "Done" was pressed, which it goes on saying while that is saved.
  const [sent, setSent] = useState<WishFacts>();
  // The wish's own choice as it stood at the first tap: a tap hides it, so a choice read after
  // that has not been seen. Kept through a failed try, for the next one.
  // Null after a refusal: the sheet takes it anew from what it shows once it has read again.
  const [seen, setSeen] = useState<string | null>();
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  useLeaveWhen(saved, onClose);

  const readError = read.error ?? audiences.error ?? openers.error;
  const retry = () => void Promise.all([read.refetch(), audiences.refetch(), openers.refetch()]);

  const body = () => {
    // Deleted on another phone.
    if (wish === null) return <Empty title={t('wish.goneTitle')} text={t('wish.goneText')} />;
    if (!wish) {
      return readError ? <ErrorState text={t(errorKey(readError))} onRetry={retry} /> : <Loading />;
    }

    // Everything the sheet says is as old as its reads, and a write on its way changes it. Its
    // own write is the exception: until that is over, it shows what it is saving.
    const current =
      audiences.facts && openers.isSuccess && openers.fetchStatus === 'idle'
        ? { ...audiences.facts, openers: openers.data }
        : undefined;
    const facts = save.isPending ? sent : current;
    const selected = picked ?? (facts ? wish.audience : undefined);
    const seeing = facts ? contactsSeeing(wish, facts) : [];
    const isChosen = (id: string) => ticks.get(id) ?? seeing.includes(id);
    const chosen = facts?.contacts.filter(({ id }) => isChosen(id)) ?? [];
    const chosenIds = chosen.map(({ id }) => id);
    const touched = picked !== undefined || ticks.size > 0;
    // Not known without the reads, so nothing is said about it then.
    const nobody = facts !== undefined && selected === 'people' && chosen.length === 0;
    const unchanged = selected === wish.audience && sameIds(chosenIds, seeing);
    const held = touched && (!facts || (nobody && !unchanged));
    const via = facts ? viaLists(wish, facts) : [];
    const standing =
      facts &&
      ownChoice(
        wish.audience,
        facts.audiences.filter((row) => row.wish_id === wish.id).map((row) => row.person_id),
      );
    if (seen === null && standing !== undefined && !save.isPending) setSeen(standing);
    // No choice is taken before the sheet has read: a tap hides what would arrive after it, so
    // that could never be told apart from what was tapped over.
    const see = () => setSeen((before) => before ?? standing);

    const pick = (choice: WishAudienceMode) => {
      // Nothing is chosen while the choice is on its way: it would be lost.
      if (sending.current) return;
      see();
      setPicked(choice);
    };
    const toggle = (id: string) => {
      if (sending.current) return;
      see();
      setPicked('people');
      setTicks((previous) => toggled(previous, id, seeing.includes(id)));
    };

    const done = () => {
      if (sending.current) return;
      // "Done" answers the question, also when nothing was tapped.
      if (selected) markChosen(wish.id);
      // After a tap it is read afresh even when it looks unchanged: the sheet may be behind.
      // "Only me" is written without one too, see wishWrites().
      if (!selected || !facts || !standing || (!touched && selected !== 'only_me')) {
        return onClose();
      }
      sending.current = true;
      setSent(facts);
      setSeen(seen ?? standing);
      // A tap on someone who is no contact any more counts for nothing.
      const tapped = new Map(
        [...ticks].filter(([id]) => facts.contacts.some((contact) => contact.id === id)),
      );
      // Not mutate(): its callbacks are dropped with the sheet.
      save
        .mutateAsync({
          wishId: wish.id,
          choice: selected,
          ticks: tapped,
          shown: outcomeOf(wish, selected, tapped, facts),
          seen: seen ?? standing,
        })
        .then(
          () => setSaved(true),
          (error) => {
            sending.current = false;
            // The owner is told, so what is read now is what the next "Done" goes by.
            if (error instanceof SharingChangedError) setSeen(null);
            if (!isInFront()) tell(t('wishShare.notSaved', { title: wish.title }));
          },
        );
    };

    const viaLine = ({ title, audience }: Via) => {
      const list = title ?? t('wishes.main');
      switch (audience.kind) {
        case 'contacts':
        case 'link':
          return t(`wishShare.via.${audience.kind}`, { list });
        case 'people':
          return t('wishShare.via.people', { list, names: audience.names.join(', ') });
        default:
          return '';
      }
    };
    const fromLists = () => {
      if (!facts) return t(readError ? 'audience.unknown' : 'audience.checking');
      return via.length > 0 ? via.map(viaLine).join('\n') : t('wishShare.via.none');
    };

    const option = (choice: WishAudienceMode, icon: LucideIcon, text: string) => (
      <OptionRow
        icon={icon}
        title={t(`wishShare.options.${choice}`)}
        description={text}
        selected={selected === choice}
        disabled={!facts}
        onPress={() => pick(choice)}
      />
    );
    const note = (text: string) => <Text style={[styles.note, { color: colors.ink }]}>{text}</Text>;

    return (
      <>
        {option('lists', ListChecks, fromLists())}
        {option(
          'people',
          SHARING_ICONS.people,
          selected === 'people' && chosen.length > 0
            ? t('share.checked', { names: audienceText.names(chosen.map((p) => p.name)) })
            : t('share.choose'),
        )}
        {facts && selected === 'people' && (
          <ChoosePeople contacts={facts.contacts} isChosen={isChosen} onToggle={toggle} />
        )}
        {option('only_me', SHARING_ICONS.onlyMe, t('wishShare.nobody'))}
        {!facts && !readError && note(t('sharing.checking'))}
        {readError && (
          <Notice
            kind="error"
            text={t(errorKey(readError))}
            action={{ label: t('actions.retry'), onPress: retry }}
          />
        )}
        {selected === 'people' &&
          via.some(({ audience }) => audience.kind === 'link') &&
          note(t('wishShare.byLink'))}
        {nobody && note(t('share.chooseSomeone'))}
        {note(t('wishShare.wins'))}
        {save.error && (
          <Notice
            kind="error"
            text={
              save.error instanceof SharingChangedError
                ? t('share.changed')
                : `${t('wishShare.notSaved', { title: wish.title })} ${t(errorKey(save.error))}`
            }
          />
        )}
        <Button
          label={t('actions.done')}
          loading={save.isPending}
          disabled={!save.isPending && held}
          onPress={done}
        />
      </>
    );
  };

  return (
    <Sheet visible={focused} title={t('wishShare.title')} onClose={onClose}>
      <View testID="wish-share-sheet" style={styles.body}>
        {body()}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.space3 },
  note: typography.caption,
});
