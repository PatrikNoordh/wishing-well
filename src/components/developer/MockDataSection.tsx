import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { ListRow } from '@/components/ui/ListRow';
import { useAuth } from '@/contexts/AuthContext';
import { useWishes } from '@/hooks/useWishes';
import { errorKey } from '@/lib/api/errors';
import { addManyWishes, PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import {
  mock,
  setMockNetwork,
  setMockSignInCode,
  setMockUpload,
  type MockNetwork,
  type MockSignInCode,
  type MockUpload,
} from '@/lib/api/mock/server';
import { MANY_WISHES } from '@/lib/constants';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

const NETWORKS = [
  { network: 'online', label: 'developer.networkOnline' },
  { network: 'failing', label: 'developer.networkFailing' },
  { network: 'offline', label: 'developer.networkOffline' },
] as const;

const SIGN_IN_CODES = [
  { code: 'works', label: 'developer.codeWorks' },
  { code: 'wrong', label: 'developer.codeWrong' },
  { code: 'expired', label: 'developer.codeExpired' },
] as const;

const UPLOADS = [
  { upload: 'works', label: 'developer.uploadWorks' },
  { upload: 'slow', label: 'developer.uploadSlow' },
  { upload: 'failing', label: 'developer.uploadFails' },
] as const;

// Links that would come in a message. The codes are the seed's.
const LINKS = [
  { label: 'developer.inviteOwner', pathname: '/invite/[code]', code: SEED_CODES.inviteFromOwner },
  {
    label: 'developer.inviteStranger',
    pathname: '/invite/[code]',
    code: SEED_CODES.inviteFromStranger,
  },
  { label: 'developer.listLink', pathname: '/l/[code]', code: SEED_CODES.birthdayLink },
] as const;

// Views the app as each made-up person, and makes the mock data slow, broken or unreachable.
export function MockDataSection() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const { userId, switchUser } = useAuth();
  const queryClient = useQueryClient();
  const router = useRouter();
  const [network, setNetwork] = useState<MockNetwork>(mock.network);
  const [ownerId, setOwnerId] = useState(userId);
  const [signInCode, setSignInCode] = useState<MockSignInCode>(mock.signInCode);
  const [upload, setUpload] = useState<MockUpload>(mock.upload);
  const wishes = useWishes(ownerId);
  const people = Object.values(PEOPLE);

  const changeNetwork = (next: MockNetwork) => {
    setNetwork(next);
    setMockNetwork(next);
    // From nothing, so the loading state shows again.
    void queryClient.resetQueries();
  };

  const label = (text: string) => <Text style={[styles.label, { color: colors.ink }]}>{text}</Text>;

  return (
    <View style={styles.section}>
      {label(t('developer.person'))}
      <View style={styles.wrap}>
        {people.map(({ id, name }) => (
          <Chip key={id} label={name} selected={userId === id} onPress={() => switchUser(id)} />
        ))}
      </View>
      <Text style={[styles.note, { color: colors.ink }]}>{t('developer.personNote')}</Text>

      {label(t('developer.network'))}
      <View style={styles.wrap}>
        {NETWORKS.map((option) => (
          <Chip
            key={option.network}
            label={t(option.label)}
            selected={network === option.network}
            onPress={() => changeNetwork(option.network)}
          />
        ))}
      </View>

      {label(t('developer.uploads'))}
      <View style={styles.wrap}>
        {UPLOADS.map((option) => (
          <Chip
            key={option.upload}
            label={t(option.label)}
            selected={upload === option.upload}
            onPress={() => {
              setUpload(option.upload);
              setMockUpload(option.upload);
            }}
          />
        ))}
      </View>

      {label(t('developer.signInCode'))}
      <View style={styles.wrap}>
        {SIGN_IN_CODES.map((option) => (
          <Chip
            key={option.code}
            label={t(option.label)}
            selected={signInCode === option.code}
            onPress={() => {
              setSignInCode(option.code);
              setMockSignInCode(option.code);
            }}
          />
        ))}
      </View>

      {label(t('developer.links'))}
      <View style={styles.wrap}>
        {LINKS.map((link) => (
          <Button
            key={link.label}
            label={t(link.label)}
            variant="secondary"
            size="small"
            onPress={() => router.push({ pathname: link.pathname, params: { code: link.code } })}
          />
        ))}
      </View>

      <Button
        label={t('developer.manyWishes', { number: MANY_WISHES })}
        variant="secondary"
        size="small"
        onPress={() => {
          addManyWishes(mock.db, userId, MANY_WISHES);
          void queryClient.resetQueries();
        }}
      />

      {label(t('developer.wishesOf'))}
      <View style={styles.wrap}>
        {people.map(({ id, name }) => (
          <Chip
            key={id}
            label={t('developer.ownerWishes', { name })}
            selected={ownerId === id}
            onPress={() => setOwnerId(id)}
          />
        ))}
      </View>
      {wishes.isPending ? (
        <Loading shape="rows" />
      ) : wishes.isError ? (
        <ErrorState text={t(errorKey(wishes.error))} onRetry={() => void wishes.refetch()} />
      ) : wishes.data.length === 0 ? (
        <Empty text={t('developer.noWishes')} />
      ) : (
        <Card padded>
          {wishes.data.map((wish) => (
            <ListRow key={wish.id} title={wish.title} />
          ))}
        </Card>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.space3 },
  label: typography.heading,
  note: typography.body,
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
});
