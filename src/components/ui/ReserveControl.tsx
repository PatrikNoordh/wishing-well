import Check from 'lucide-react-native/icons/check';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import type { ColorName } from '@/theme/colors';
import { radii } from '@/theme/radii';
import { sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Button } from './Button';
import { Icon } from './Icon';

export type ReserveControlProps = {
  state: 'free' | 'taken' | 'mine';
  // Tells the buttons of one card from the next for a screen reader.
  wishTitle: string;
  // While a reservation is on its way, or it is not known what is taken.
  disabled: boolean;
  onReserve: () => void;
  onUndo: () => void;
};

// Under someone else's wish. Never on the owner's own screens, not even switched off.
export function ReserveControl({
  state,
  wishTitle,
  disabled,
  onReserve,
  onUndo,
}: ReserveControlProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();

  if (state === 'free') {
    return (
      <Button
        label={t('reserve.reserve')}
        accessibilityLabel={t('reserve.reserveNamed', { title: wishTitle })}
        variant="secondary"
        size="small"
        disabled={disabled}
        onPress={onReserve}
      />
    );
  }

  const fill: ColorName = state === 'mine' ? 'successBg' : 'surfaceSunken';
  const color: ColorName = state === 'mine' ? 'successText' : 'inkMuted';

  return (
    <View style={styles.control}>
      <View style={[styles.badge, { backgroundColor: colors[fill] }]}>
        <Icon icon={Check} color={color} size="small" />
        <Text style={[styles.text, { color: colors[color] }]}>
          {state === 'mine' ? t('reserve.mine') : t('reserve.reserved')}
        </Text>
      </View>
      {state === 'mine' && (
        <Button
          label={t('reserve.undo')}
          accessibilityLabel={t('reserve.undoNamed', { title: wishTitle })}
          variant="ghost"
          size="small"
          disabled={disabled}
          onPress={onUndo}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  control: { gap: spacing.space1 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.space1,
    minHeight: sizes.controlSmall,
    paddingHorizontal: spacing.space3,
    paddingVertical: spacing.space1,
    borderRadius: radii.radiusFull,
  },
  text: { ...typography.label, flexShrink: 1, textAlign: 'center' },
});
