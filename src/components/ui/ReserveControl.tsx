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
  // Who has it, when that is someone the viewer knows.
  takenBy?: string;
  // While a reservation is on its way, or it is not known what is taken.
  disabled: boolean;
  onReserve: () => void;
  onUndo: () => void;
};

// Under someone else's wish. Never on the owner's own screens, not even switched off.
export function ReserveControl({
  state,
  wishTitle,
  takenBy,
  disabled,
  onReserve,
  onUndo,
}: ReserveControlProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();

  const fill: ColorName = state === 'mine' ? 'successBg' : 'surfaceSunken';
  const color: ColorName = state === 'mine' ? 'successText' : 'inkMuted';
  const badge =
    state === 'mine'
      ? t('reserve.mine')
      : takenBy
        ? t('reserve.reservedBy', { name: takenBy })
        : t('reserve.reserved');

  // The button keeps its place from "I'll buy it" to "Undo" and back, so it stays the same
  // control and a screen reader stays on it.
  return (
    <View style={styles.control}>
      {state !== 'free' && (
        <View style={[styles.badge, { backgroundColor: colors[fill] }]}>
          <Icon icon={Check} color={color} size="small" />
          <Text style={[styles.text, { color: colors[color] }]}>{badge}</Text>
        </View>
      )}
      {state !== 'taken' && (
        <Button
          label={t(state === 'free' ? 'reserve.reserve' : 'reserve.undo')}
          accessibilityLabel={t(state === 'free' ? 'reserve.reserveNamed' : 'reserve.undoNamed', {
            title: wishTitle,
          })}
          variant={state === 'free' ? 'secondary' : 'ghost'}
          size="small"
          disabled={disabled}
          onPress={state === 'free' ? onReserve : onUndo}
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
