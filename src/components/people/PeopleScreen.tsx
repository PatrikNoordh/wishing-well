import { useRouter } from 'expo-router';
import Users from 'lucide-react-native/icons/users';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { PullToRefresh } from '@/components/PullToRefresh';
import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { ListRow } from '@/components/ui/ListRow';
import { ReadNotice } from '@/components/ui/ReadNotice';
import { Screen } from '@/components/ui/Screen';
import { useContacts } from '@/hooks/useContacts';
import { useInvites } from '@/hooks/useInvites';
import { useReadOnReturn } from '@/hooks/useReadOnReturn';
import { errorKey } from '@/lib/api/errors';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { InviteButton } from './InviteButton';
import { OpenInviteRow } from './OpenInviteRow';
import { PasteLinkForm } from './PasteLinkForm';
import { useBirthdayText } from './useBirthdayText';

// My contacts and the invites nobody has accepted, and the way to invite someone or to open a
// link someone sent. A contact is ended on their own screen.
export function PeopleScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const birthdayText = useBirthdayText();
  const contacts = useContacts();
  const invites = useInvites();
  useReadOnReturn();
  const error = contacts.error ?? invites.error;
  const retry = () => void Promise.all([contacts.refetch(), invites.refetch()]);

  const body = () => {
    if (!contacts.data || !invites.data) {
      return error ? (
        <ErrorState text={t(errorKey(error))} onRetry={retry} />
      ) : (
        <Loading shape="rows" />
      );
    }
    const open = invites.data.filter((invite) => Date.parse(invite.expires_at) > Date.now());
    return (
      <>
        {error && <ReadNotice error={error} onRetry={retry} />}
        <InviteButton />
        {contacts.data.length === 0 ? (
          <Empty
            illustration={<Icon icon={Users} size="xlarge" />}
            title={t('people.empty')}
            text={t('people.emptyHint')}
          />
        ) : (
          <Card padded>
            {contacts.data.map(({ person }) => (
              <ListRow
                key={person.id}
                title={person.display_name}
                subtitle={birthdayText(person.birthday)}
                leading={<Avatar name={person.display_name} id={person.id} />}
                onPress={() =>
                  router.navigate({ pathname: '/person/[id]', params: { id: person.id } })
                }
              />
            ))}
          </Card>
        )}
        {open.length > 0 && (
          <>
            <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
              {t('people.openInvites')}
            </Text>
            <Card padded>
              {open.map((invite) => (
                <OpenInviteRow key={invite.id} invite={invite} />
              ))}
            </Card>
          </>
        )}
        <PasteLinkForm />
      </>
    );
  };

  return (
    <Screen title={t('tabs.people')} refreshControl={<PullToRefresh />}>
      {body()}
    </Screen>
  );
}

const styles = StyleSheet.create({
  heading: typography.heading,
});
