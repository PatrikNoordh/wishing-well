import type { LucideIcon } from 'lucide-react-native';
import Camera from 'lucide-react-native/icons/camera';
import Heart from 'lucide-react-native/icons/heart';
import ShoppingBag from 'lucide-react-native/icons/shopping-bag';
import User from 'lucide-react-native/icons/user';
import Users from 'lucide-react-native/icons/users';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_LABEL_MAX_SCALE } from '@/lib/constants';
import { radii } from '@/theme/radii';
import { borderWidths, pressedScale, sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

// The keys are the route names the tab layout must use.
const TABS = {
  index: { label: 'tabs.wishes', icon: Heart },
  people: { label: 'tabs.people', icon: Users },
  reserved: { label: 'tabs.reserved', icon: ShoppingBag },
  me: { label: 'tabs.me', icon: User },
} as const satisfies Record<string, { label: string; icon: LucideIcon }>;

export type TabName = keyof typeof TABS;

const LEFT: readonly TabName[] = ['index', 'people'];
const RIGHT: readonly TabName[] = ['reserved', 'me'];

export type TabBarViewProps = {
  activeTab: string;
  onTabPress: (tab: TabName) => void;
  // Opens the camera. It is an action, never the active tab.
  onCameraPress: () => void;
};

export function TabBarView({ activeTab, onTabPress, onCameraPress }: TabBarViewProps) {
  const { colors, shadows } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();

  const renderTab = (name: TabName) => {
    const selected = name === activeTab;
    const color = selected ? 'accentText' : 'inkMuted';
    const label = t(TABS[name].label);

    return (
      <Pressable
        key={name}
        accessibilityRole="tab"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
        onPress={() => onTabPress(name)}
        style={styles.tab}
      >
        <View
          // Always a background: on Android one added after the first drawing gets square corners.
          testID="tab-pill"
          style={[styles.pill, { backgroundColor: selected ? colors.peach : 'transparent' }]}
        >
          <Icon icon={TABS[name].icon} color={color} />
        </View>
        {/* Shrinks to the tab's width instead of being cut off. */}
        <Text
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={TAB_LABEL_MAX_SCALE}
          style={[styles.label, { color: colors[color] }]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  return (
    // The negative margin lets the camera rise over the screen while staying inside the bar's
    // bounds, where Android delivers touches.
    <View pointerEvents="box-none" style={styles.container}>
      <View
        pointerEvents="none"
        style={[styles.bar, { backgroundColor: colors.surface, borderTopColor: colors.line }]}
      />
      <View
        pointerEvents="box-none"
        style={[styles.row, { paddingBottom: insets.bottom + spacing.space2 }]}
      >
        <View testID="tab-half" pointerEvents="box-none" style={styles.half}>
          {LEFT.map(renderTab)}
        </View>
        <View style={styles.cameraColumn}>
          <View style={[styles.ring, { backgroundColor: colors.surface }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('tabs.add')}
              onPress={onCameraPress}
              style={({ pressed }) => [
                styles.camera,
                {
                  backgroundColor: pressed ? colors.accentPressed : colors.accent,
                  boxShadow: shadows.shadowFloat,
                },
                pressed && styles.pressed,
              ]}
            >
              <Icon icon={Camera} color="onAccent" size="large" />
            </Pressable>
          </View>
        </View>
        <View testID="tab-half" pointerEvents="box-none" style={styles.half}>
          {RIGHT.map(renderTab)}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { marginTop: -sizes.cameraLift },
  bar: {
    position: 'absolute',
    top: sizes.cameraLift,
    right: 0,
    bottom: 0,
    left: 0,
    borderTopWidth: borderWidths.hairline,
  },
  row: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: spacing.space1 },
  // Equal halves keep the camera in the middle. Inside one, a long label gets more than a short.
  half: { flex: 1, flexDirection: 'row' },
  tab: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: spacing.space12,
    minHeight: spacing.space12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: sizes.cameraLift + spacing.space1,
  },
  pill: { paddingHorizontal: spacing.space3, borderRadius: radii.radiusFull },
  label: { ...typography.caption, alignSelf: 'stretch', textAlign: 'center' },
  cameraColumn: { width: sizes.cameraColumn, alignItems: 'center', alignSelf: 'flex-start' },
  ring: { padding: sizes.cameraRing, borderRadius: radii.radiusFull },
  camera: {
    width: spacing.space16,
    height: spacing.space16,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusFull,
  },
  pressed: { transform: [{ scale: pressedScale }] },
});
