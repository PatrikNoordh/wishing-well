import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/theme/radii';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Button } from './Button';

export type DialogProps = {
  visible: boolean;
  // The question.
  title: string;
  // Exactly what goes away.
  text: string;
  // Repeats the verb. Never "OK" or "Yes".
  confirmLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
};

// Asks before something that cannot be undone. The Android back button and a tap outside
// cancel.
export function Dialog({ visible, title, text, confirmLabel, onConfirm, onCancel }: DialogProps) {
  const { colors, shadows } = useAppTheme();
  const { t } = useTranslation();
  // One answer each time it asks: a second press can land before it has closed.
  const confirmed = useRef(false);
  useEffect(() => {
    if (visible) confirmed.current = false;
  }, [visible]);
  const confirm = () => {
    if (confirmed.current) return;
    confirmed.current = true;
    onConfirm();
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={onCancel}
    >
      <View
        accessibilityViewIsModal
        onAccessibilityEscape={onCancel}
        style={[styles.container, { backgroundColor: colors.scrim }]}
      >
        <Pressable
          accessibilityElementsHidden
          importantForAccessibility="no"
          onPress={onCancel}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={[
            styles.dialog,
            { backgroundColor: colors.surface, boxShadow: shadows.shadowSheet },
          ]}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.ink }]}>
              {title}
            </Text>
            <Text style={[styles.text, { color: colors.ink }]}>{text}</Text>
            <View style={styles.buttons}>
              <Button label={t('actions.cancel')} variant="ghost" onPress={onCancel} />
              <Button label={confirmLabel} variant="destructive" onPress={confirm} />
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', padding: spacing.space6 },
  dialog: { flexShrink: 1, borderRadius: radii.radiusLg },
  content: { gap: spacing.space3, padding: spacing.space5 },
  title: typography.heading,
  text: typography.body,
  buttons: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
    gap: spacing.space2,
  },
});
