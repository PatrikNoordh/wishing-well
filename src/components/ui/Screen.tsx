import { BottomTabBarHeightContext } from 'expo-router/js-tabs';
import { useContext, type PropsWithChildren, type ReactElement, type ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  ScrollView,
  StyleSheet,
  View,
  type RefreshControlProps,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { spacing } from '@/theme/spacing';

import { ScreenBackground } from './ScreenBackground';
import { ScreenHeader } from './ScreenHeader';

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
  // Pull to refresh, on a screen that scrolls here.
  refreshControl?: ReactElement<RefreshControlProps>;
}>;

// The background, safe area, keyboard handling and edge padding every screen has.
export function Screen({
  title,
  onBack,
  scroll = true,
  padded = true,
  overlay,
  refreshControl,
  children,
}: ScreenProps) {
  const hasTabBar = useContext(BottomTabBarHeightContext) !== undefined;
  const content = (
    <>
      <ScreenHeader title={title} onBack={onBack} />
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
                refreshControl={refreshControl}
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
});
