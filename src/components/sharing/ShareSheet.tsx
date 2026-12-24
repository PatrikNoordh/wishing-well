import { useIsFocused } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { Notice } from '@/components/ui/Notice';
import { OptionRow } from '@/components/ui/OptionRow';
import { Sheet } from '@/components/ui/Sheet';
import { SHARING_ICONS, useAudienceText } from '@/components/wishes/useAudienceText';
import { useAuth } from '@/contexts/AuthContext';
import { useNotice } from '@/contexts/NoticeContext';
import { useContacts } from '@/hooks/useContacts';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useMyListShares } from '@/hooks/useLists';
import { useMyAudiences } from '@/hooks/useMyAudiences';
import { LinkStillOnError, useShareList } from '@/hooks/useShareList';
import { useWishes } from '@/hooks/useWishes';
import { errorKey, SharingChangedError } from '@/lib/api/errors';
import { choiceOf, sameIds, toggled, type ShareChoice, ownChoice } from '@/lib/sharing';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { ChoosePeople } from './ChoosePeople';
import { ListLinkSection } from './ListLinkSection';
import { useLinkActions } from './useLinkActions';

const SHARES = {
  onlyMe: 'private',
  contacts: 'contacts',
  people: 'people',
  link: 'link',
} as const;

type ShareSheetProps = { listId: string; onClose: () => void };

// Who one of my lists is shared with. Nothing is written before "Done".
export function ShareSheet({ listId, onClose }: ShareSheetProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { userId } = useAuth();
  const focused = useIsFocused();
  const isInFront = useIsInFront();
  const tell = useNotice();
  const audienceText = useAudienceText();
  const wishes = useWishes(userId);
  // What it says about others is read from all my wishes, their lists and their own choices.
  const audiences = useMyAudiences(wishes.data ?? [], wishes);
  const { lists } = audiences;
  const shares = useMyListShares();
  const contacts = useContacts();
  const save = useShareList();
  // Only what was tapped is held, so the rest follows what is read.
  const [picked, setPicked] = useState<ShareChoice>();
  const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [asking, setAsking] = useState(false);
  // The list's own choice as it stood at the first tap: a tap hides it, so a choice read after
  // that has not been seen. Kept through a failed try, for the next one.
  // Null after a refusal: the sheet takes it anew from what it shows once it has read again.
  const [seen, setSeen] = useState<string | null>();
  const [saved, setSaved] = useState(false);
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  useLeaveWhen(saved, onClose);

  const readError = wishes.error ?? audiences.error;
  const retry = () => void Promise.all([wishes.refetch(), audiences.refetch()]);

  const list = lists.data?.find((l) => l.id === listId);
  // Deleted on another phone.
  const gone = lists.isSuccess && !list;
  // Kept for a category that is gone by the next read.
  const [openedAs] = useState(list?.title);
  const name = list?.title ?? openedAs ?? t('wishes.main');
  const linkActions = useLinkActions(listId, name);
  const notSaved = t('share.notSaved', { name });
  const title = t('share.title', { name });

  const people = contacts.data?.map(({ person }) => ({
    id: person.id,
    name: person.display_name,
  }));
  const rows = shares.data?.filter((row) => row.list_id === listId).map((row) => row.person_id);

  const linkProblems = linkActions.problems.map((text) => (
    <Notice key={text} kind="error" text={text} />
  ));

  const body = () => {
    if (gone) {
      return (
        <>
          <Empty text={t('category.gone')} />
          {linkProblems}
        </>
      );
    }
    if (!list || !people || !rows) {
      return readError ? <ErrorState text={t(errorKey(readError))} onRetry={retry} /> : <Loading />;
    }

    // Everything the sheet says is as old as its reads, and a write on its way changes it.
    const state = audiences.listOf(list).kind;
    const known = state !== 'checking' && state !== 'unknown';
    const current = choiceOf(list.share);
    // Without a tap, the choice is what is read, and none while that is not known.
    const selected = picked ?? (known ? current : undefined);
    const isChosen = (id: string) => ticks.get(id) ?? rows.includes(id);
    const chosen = people.filter(({ id }) => isChosen(id));
    const touched = picked !== undefined || ticks.size > 0;
    // Compared with what is read, which "Done" waits for: after a failed save too.
    const dirty =
      touched &&
      (selected !== current ||
        (selected === 'people' &&
          !sameIds(
            chosen.map(({ id }) => id),
            rows,
          )));
    const nobody = selected === 'people' && chosen.length === 0;
    const held = touched && (!known || (dirty && nobody));
    const main = lists.data?.find((l) => l.is_main);
    const mainAudience = main && audiences.listOf(main);
    // Said of whichever choice is made, when it is so.
    const beyond =
      selected &&
      audiences.othersSee(
        list,
        SHARES[selected],
        chosen.map(({ id }) => id),
      );

    const standing = known ? ownChoice(list.share, rows) : undefined;
    if (seen === null && standing !== undefined) setSeen(standing);
    // The link ended elsewhere while the question was up. It is not asked again by itself.
    if (asking && current !== 'link') setAsking(false);
    // No choice is taken before the sheet has read: a tap hides what would arrive after it, so
    // that could never be told apart from what was tapped over.
    const see = () => setSeen((before) => before ?? standing);
    // What "Done" says the sheet showed. A dialog over it changes nothing about that.
    const showed = seen ?? standing;

    const pick = (choice: ShareChoice) => {
      // Nothing is chosen while the choice is on its way: it would be lost.
      if (sending.current) return;
      see();
      linkActions.dismiss();
      setPicked(choice);
    };
    const toggle = (id: string) => {
      if (sending.current) return;
      see();
      setPicked('people');
      setTicks((previous) => toggled(previous, id, rows.includes(id)));
    };

    const send = (mayEndLink: boolean) => {
      if (sending.current || !selected || !showed) return;
      sending.current = true;
      // A new link is there to be sent on, so the sheet stays and shows it.
      const makesLink = selected === 'link' && current !== 'link';
      // Every other choice can end the link, and closes the sheet once saved.
      if (selected !== 'link') linkActions.callOff({ closing: true });
      // Not mutate(): its callbacks are dropped with the sheet.
      save
        .mutateAsync({
          listId,
          choice: selected,
          // A tap on someone who is no contact any more counts for nothing.
          ticks: new Map([...ticks].filter(([id]) => people.some((p) => p.id === id))),
          people: chosen.map(({ id }) => id),
          seen: showed,
          mayEndLink,
        })
        .then(
          () => {
            if (!makesLink) return setSaved(true);
            sending.current = false;
            setPicked(undefined);
            setTicks(new Map());
            setSeen(undefined);
          },
          (error) => {
            sending.current = false;
            // The owner is told, so what is read now is what the next "Done" goes by.
            if (error instanceof SharingChangedError) setSeen(null);
            // Asked about next, so what is read then is what has been seen.
            if (error instanceof LinkStillOnError) setSeen(null);
            if (!isInFront()) tell(notSaved);
          },
        );
    };
    const done = () => {
      if (sending.current) return;
      // After a tap it is read afresh even when it looks unchanged: the sheet may be behind.
      if (!touched || !showed) return onClose();
      // Leaving the link shuts out everyone who has it, so it is asked first.
      if (current === 'link' && selected !== 'link') return setAsking(true);
      send(false);
    };

    const option = (choice: ShareChoice, description: string) => (
      <OptionRow
        icon={SHARING_ICONS[choice]}
        title={t(`share.options.${choice}`)}
        description={description}
        selected={selected === choice}
        disabled={!known}
        onPress={() => pick(choice)}
      />
    );
    const note = (text: string) => <Text style={[styles.note, { color: colors.ink }]}>{text}</Text>;

    return (
      <>
        {option('onlyMe', t(list.is_main ? 'share.nobodyAll' : 'share.nobodyCategory'))}
        {option('contacts', t('share.everyone'))}
        {/* Names only once it is chosen: an earlier choice left behind shows nobody anything. */}
        {option(
          'people',
          selected === 'people' && chosen.length > 0
            ? t('share.checked', { names: audienceText.names(chosen.map((p) => p.name)) })
            : t('share.choose'),
        )}
        {selected === 'people' && (
          <ChoosePeople contacts={people} isChosen={isChosen} onToggle={toggle} disabled={!known} />
        )}
        {option('link', t('share.byLink'))}
        {list.share === 'link' && (picked ?? 'link') === 'link' && (
          <ListLinkSection
            listId={listId}
            name={name}
            known={known}
            actions={linkActions}
            onEnded={() => void lists.refetch()}
          />
        )}
        {linkProblems}
        {!known && !readError && (list.is_main || !selected) && note(t('sharing.checking'))}
        {readError && (
          <Notice
            kind="error"
            text={t(errorKey(readError))}
            action={{ label: t('actions.retry'), onPress: retry }}
          />
        )}
        {/* "All" holds every wish, and a category's wishes are all in "All": neither choice
            stands alone, and the words never claim fewer than can see. */}
        {list.is_main && selected && selected !== 'onlyMe' && !nobody && note(t('share.allHolds'))}
        {list.is_main && beyond && note(t('share.othersMaySee'))}
        {!list.is_main && mainAudience && mainAudience.kind !== 'onlyMe' && (
          <>
            {note(t(`share.alsoInAll.${mainAudience.kind}`, audienceText.values(mainAudience)))}
            {note(t('category.ownChoiceExcept'))}
          </>
        )}
        {!list.is_main && beyond && note(t('share.otherCategories'))}
        {nobody && note(t('share.chooseSomeone'))}
        {save.error && (
          <Notice
            kind="error"
            text={
              save.error instanceof LinkStillOnError
                ? t('share.linkSinceOpened')
                : save.error instanceof SharingChangedError
                  ? t('share.changed')
                  : `${notSaved} ${t(errorKey(save.error))}`
            }
          />
        )}
        <Button
          label={t('actions.done')}
          loading={save.isPending}
          disabled={!save.isPending && held}
          onPress={done}
        />
        {asking && (
          <Dialog
            visible={focused}
            title={t('share.endLinkTitle')}
            text={t('share.endLinkText')}
            confirmLabel={t('share.endLinkConfirm')}
            onCancel={() => setAsking(false)}
            onConfirm={() => {
              setAsking(false);
              send(true);
            }}
          />
        )}
      </>
    );
  };

  return (
    <Sheet visible={focused} title={title} onClose={onClose}>
      <View testID="share-sheet" style={styles.body}>
        {body()}
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.space3 },
  note: typography.caption,
});
