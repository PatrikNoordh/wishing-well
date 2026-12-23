import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import ChevronLeft from 'lucide-react-native/icons/chevron-left';
import { useContext, type PropsWithChildren, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { IconButton } from './IconButton';
import { ScreenBackground } from './ScreenBackground';

const EDGES: readonly Edge[] = ['top', 'right', 'bottom', 'left'];
// A tab bar pads for the bottom of the phone itself; padding it here too leaves a gap.
const EDGES_ABOVE_TAB_BAR = EDGES.filter((edge) => edge !== 'bottom');

export type ScreenProps = PropsWithChildren<{
  title?: string;
  // Shows a back button.
  onBack?: () => void;
  // false when the screen scrolls itself, as with a FlatList.
  scroll?: boolean;
  // false when that list pads itself, so its shadows are not clipped.
  padded?: boolean;
  // Stays in place over the content, for a Toast.
  overlay?: ReactNode;
}>;

// The background, safe area, keyboard handling and edge padding every screen has.
export function Screen({
  title,
  onBack,
  scroll = true,
  padded = true,
  overlay,
  children,
}: ScreenProps) {
  const { colors } = useAppTheme();
  const { t } = useTranslation();
  const hasTabBar = useContext(BottomTabBarHeightContext) !== undefined;
  const content = (
    <>
      {(title || onBack) && (
        <View style={styles.header}>
          {onBack && <IconButton icon={ChevronLeft} label={t('actions.back')} onPress={onBack} />}
          {title ? (
            <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
              {title}
            </Text>
          ) : null}
        </View>
      )}
      {children}
    </>
  );

  return (
    <ScreenBackground>
      <SafeAreaView edges={hasTabBar ? EDGES_ABOVE_TAB_BAR : EDGES} style={styles.fill}>
        <KeyboardAvoidingView behavior="padding" style={styles.fill}>
          {/* The overlay's own parent, so it rises with the keyboard. */}
          <View style={styles.fill}>
            {scroll ? (
              <ScrollView
                contentContainerStyle={styles.content}
                keyboardShouldPersistTaps="handled"
              >
                {content}
              </ScrollView>
            ) : (
              <View style={[styles.fill, padded && styles.content]}>{content}</View>
            )}
            {overlay}
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // The extra room below keeps the last line clear of the tab bar's camera button.
  content: { padding: spacing.space4, paddingBottom: spacing.space8, gap: spacing.space4 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.space2 },
  title: { ...typography.title, flexShrink: 1 },
});
