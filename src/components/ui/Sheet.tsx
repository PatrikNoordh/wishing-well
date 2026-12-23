import { useMemo, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import {
  KeyboardAvoidingView,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useReduceMotion } from '@/hooks/useReduceMotion';
import { SWIPE_CLOSE_DISTANCE } from '@/lib/constants';
import { radii } from '@/theme/radii';
import { sizes } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

export type SheetProps = PropsWithChildren<{
  visible: boolean;
  // What is being decided, and for what.
  title: string;
  onClose: () => void;
  // false when the content scrolls itself, as with a FlatList.
  scroll?: boolean;
}>;

// Closes with the Android back button, a tap outside it or a swipe down on its top.
// Feedback for something done in a sheet goes inside it (the button says "Copied", or a
// notice): the sheet covers the screen's Toast.
export function Sheet({ visible, title, onClose, scroll = true, children }: SheetProps) {
  const { colors, shadows } = useAppTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReduceMotion();
  const swipe = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderRelease: (_event, gesture) => {
          if (gesture.dy > SWIPE_CLOSE_DISTANCE) onClose();
        },
      }),
    [onClose],
  );

  const padding = [styles.content, { paddingBottom: insets.bottom + spacing.space5 }];

  return (
    // A Modal is its own window on Android, which keeps TalkBack inside it.
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType={reduceMotion ? 'fade' : 'slide'}
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        behavior="padding"
        accessibilityViewIsModal
        onAccessibilityEscape={onClose}
        style={[
          styles.container,
          { backgroundColor: colors.scrim, paddingTop: insets.top + spacing.space8 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('actions.close')}
          onPress={onClose}
          style={styles.scrim}
        />
        <View
          style={[
            styles.sheet,
            { backgroundColor: colors.surface, boxShadow: shadows.shadowSheet },
          ]}
        >
          <View {...swipe.panHandlers} testID="sheet-top" style={styles.top}>
            <View style={[styles.grabber, { backgroundColor: colors.lineStrong }]} />
            <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
              {title}
            </Text>
          </View>
          {scroll ? (
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={padding}>
              {children}
            </ScrollView>
          ) : (
            <View style={[styles.fixed, padding]}>{children}</View>
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'flex-end' },
  scrim: { flex: 1, minHeight: spacing.space12 },
  sheet: {
    flexShrink: 1,
    borderTopLeftRadius: radii.radiusXl,
    borderTopRightRadius: radii.radiusXl,
  },
  top: { paddingTop: spacing.space3, paddingHorizontal: spacing.space5, gap: spacing.space3 },
  grabber: {
    alignSelf: 'center',
    width: sizes.grabberWidth,
    height: sizes.grabberHeight,
    borderRadius: radii.radiusFull,
  },
  title: typography.heading,
  fixed: { flexShrink: 1 },
  content: { gap: spacing.space3, padding: spacing.space5, paddingTop: spacing.space3 },
});
