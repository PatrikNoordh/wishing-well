import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import { Card } from '@/components/ui/Card';
import { ListRow } from '@/components/ui/ListRow';
import type { OpenedList } from '@/lib/api/listLinkAccess';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

// The lists opened by link, one row each under the owner's name. A row opens that list alone.
export function OpenedLists({ lists }: { lists: OpenedList[] }) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();

  return (
    <>
      <Text accessibilityRole="header" style={[styles.heading, { color: colors.ink }]}>
        {t('people.openedByLink')}
      </Text>
      <Card padded>
        {lists.map(({ list, owner }) => (
          <ListRow
            key={list.id}
            title={owner.display_name}
            subtitle={list.title ?? t('wishes.main')}
            leading={<Avatar name={owner.display_name} id={owner.id} />}
            onPress={() =>
              router.navigate({
                pathname: '/person/[id]',
                params: { id: owner.id, list: list.id },
              })
            }
          />
        ))}
      </Card>
    </>
  );
}

const styles = StyleSheet.create({
  heading: typography.heading,
});
