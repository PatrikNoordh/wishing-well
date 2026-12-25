import { useTranslation } from 'react-i18next';
import { StyleSheet, Text } from 'react-native';

import { Avatar } from '@/components/ui/Avatar';
import { ListRow } from '@/components/ui/ListRow';
import type { Person } from '@/lib/audience';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

type ChoosePeopleProps = {
  contacts: readonly Person[];
  isChosen: (personId: string) => boolean;
  onToggle: (personId: string) => void;
  disabled?: boolean;
};

// A checkbox for each of my contacts.
export function ChoosePeople({ contacts, isChosen, onToggle, disabled }: ChoosePeopleProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();

  if (contacts.length === 0) {
    return (
      <>
        <Text style={[styles.text, { color: colors.ink }]}>{t('people.empty')}</Text>
        <Text style={[styles.text, { color: colors.ink }]}>{t('people.emptyChoose')}</Text>
      </>
    );
  }
  return contacts.map(({ id, name }) => (
    <ListRow
      key={id}
      title={name}
      leading={<Avatar name={name} id={id} />}
      checked={isChosen(id)}
      onPress={() => onToggle(id)}
      disabled={disabled}
    />
  ));
}

const styles = StyleSheet.create({
  text: typography.body,
});
