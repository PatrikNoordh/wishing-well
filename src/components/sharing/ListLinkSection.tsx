import Copy from 'lucide-react-native/icons/copy';
import RefreshCw from 'lucide-react-native/icons/refresh-cw';
import Share2 from 'lucide-react-native/icons/share-2';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { PersonMenu } from '@/components/people/PersonMenu';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Dialog } from '@/components/ui/Dialog';
import { ListRow } from '@/components/ui/ListRow';
import { Notice } from '@/components/ui/Notice';
import { useBlockFromHere } from '@/hooks/useBlockFromHere';
import { useListLink, useListOpeners } from '@/hooks/useListLink';
import { errorKey } from '@/lib/api/errors';
import { listLinkUrl } from '@/lib/listLink';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import type { LinkActions } from './useLinkActions';

type ListLinkSectionProps = {
  listId: string;
  // What the list is called.
  name: string;
  // Whether the sheet has read how the list is shared, and nothing is writing it.
  known: boolean;
  actions: LinkActions;
  // There is no link: the list is not shared by link any more.
  onEnded: () => Promise<unknown>;
};

// The link of a list that is shared by link, and who has opened it. Nothing of it is shown,
// copied or replaced unless it is read as it is now.
export function ListLinkSection({ listId, name, known, actions, onEnded }: ListLinkSectionProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const link = useListLink(listId);
  const openers = useListOpeners(listId);
  const { handOut, replace, renewing, handing, copied } = actions;
  // The code that was on screen when "New link" was pressed: only that one is replaced.
  const [asking, setAsking] = useState<string>();
  const [blockProblem, setBlockProblem] = useState<string>();
  const { blocking, blockPerson } = useBlockFromHere({ onFailed: setBlockProblem });

  // Not known either while "New link" is on its way: the sheet counts it as a write of the list.
  const code = known && link.isSuccess && link.fetchStatus === 'idle' ? link.data?.code : undefined;
  const opened =
    known && openers.isSuccess && openers.fetchStatus === 'idle' ? openers.data : undefined;
  const readError = link.error ?? openers.error;
  const retry = () => void Promise.all([link.refetch(), openers.refetch()]);
  // Another phone has ended the link since the list was read, so that is read again, and then
  // the link: it may have been made anew in between. Without this "Checking the link…" would
  // have no end. Once until a link is read, so that two reads that disagree never go on asking.
  const ended = link.isSuccess && link.fetchStatus === 'idle' && link.data === null;
  const hasLink = !!link.data;
  const asked = useRef(false);
  const readBoth = useEffectEvent(async () => {
    await onEnded();
    await link.refetch();
  });
  useEffect(() => {
    if (hasLink) asked.current = false;
    if (!ended || asked.current) return;
    asked.current = true;
    void readBoth();
  }, [ended, hasLink]);

  const note = (text: string) => <Text style={[styles.note, { color: colors.ink }]}>{text}</Text>;

  return (
    <View style={styles.section}>
      {code ? (
        <Text style={[styles.note, { color: colors.ink }]}>{listLinkUrl(code)}</Text>
      ) : (
        !readError && note(t('listLink.checking'))
      )}
      <View style={styles.buttons}>
        <Button
          label={t(code && copied === code ? 'listLink.copied' : 'listLink.copy')}
          icon={Copy}
          variant="secondary"
          loading={handing === 'copy'}
          disabled={!code || handing !== undefined}
          onPress={() => void handOut('copy')}
        />
        <Button
          label={t('sharing.share')}
          accessibilityLabel={t('listLink.send', { name })}
          icon={Share2}
          variant="secondary"
          loading={handing === 'share'}
          disabled={!code || handing !== undefined}
          onPress={() => void handOut('share')}
        />
      </View>
      {note(t('listLink.warning'))}
      <Button
        label={t('listLink.new')}
        icon={RefreshCw}
        variant="ghost"
        loading={renewing}
        disabled={!code}
        onPress={() => setAsking(code)}
      />
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
        {t('listLink.openedBy')}
      </Text>
      {opened?.map(({ user_id, display_name }) => (
        <ListRow
          key={user_id}
          title={display_name}
          leading={<Avatar name={display_name} id={user_id} />}
          trailing={
            <PersonMenu
              name={display_name}
              disabled={blocking}
              onBlock={() => {
                setBlockProblem(undefined);
                void blockPerson(user_id, display_name);
              }}
            />
          }
        />
      ))}
      {opened?.length === 0 && note(t('listLink.nobody'))}
      {blockProblem && <Notice kind="error" text={blockProblem} />}
      {!opened && !readError && note(t('listLink.checking'))}
      {readError && (
        <Notice
          kind="error"
          text={t(errorKey(readError))}
          action={{ label: t('actions.retry'), onPress: retry }}
        />
      )}
      {asking && (
        <Dialog
          visible
          title={t('listLink.newTitle')}
          text={t('listLink.newText')}
          confirmLabel={t('listLink.new')}
          onCancel={() => setAsking(undefined)}
          onConfirm={() => {
            setAsking(undefined);
            replace(asking);
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.space3 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
  note: typography.caption,
  heading: typography.bodyStrong,
});
