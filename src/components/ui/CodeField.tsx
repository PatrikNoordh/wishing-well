import CircleAlert from 'lucide-react-native/icons/circle-alert';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { typedCode } from '@/lib/typedCode';
import { radii } from '@/theme/radii';
import { borderWidths, unseenInputOpacity } from '@/theme/sizes';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { Icon } from './Icon';

export type CodeFieldProps = {
  label: string;
  length: number;
  // Digits only, at most `length` of them.
  value: string;
  onChangeText: (value: string) => void;
  error?: string;
  editable?: boolean;
};

// A box for each digit. One input lies over them all, so a pasted or suggested code fills
// every box and a screen reader finds a single field.
export function CodeField({
  label,
  length,
  value,
  onChangeText,
  error,
  editable = true,
}: CodeFieldProps) {
  const { colors } = useAppTheme();
  const [focused, setFocused] = useState(false);
  const next = Math.min(value.length, length - 1);
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // Android drops the focus, and with it the keyboard, from a field that is locked.
  useEffect(() => {
    if (editable) input.current?.focus();
  }, [editable]);

  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <View>
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.boxes}
        >
          {Array.from({ length }, (_, index) => {
            const marked = error || (focused && index === next);
            return (
              <View
                key={index}
                style={[
                  styles.box,
                  {
                    backgroundColor: colors.surfaceSunken,
                    borderColor: error
                      ? colors.dangerText
                      : marked
                        ? colors.focus
                        : colors.lineStrong,
                    borderWidth: marked ? borderWidths.focus : borderWidths.control,
                  },
                ]}
              >
                <Text style={[styles.digit, { color: colors.ink }]}>{value[index]}</Text>
              </View>
            );
          })}
        </View>
        <TextInput
          ref={input}
          accessibilityLabel={label}
          accessibilityHint={error}
          value={value}
          editable={editable}
          autoFocus
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          // No box shows a caret, so it stays at the end.
          selection={{ start: value.length, end: value.length }}
          // Not `maxLength`: it would cut a pasted "123 456" short.
          onChangeText={(text) => onChangeText(typedCode(value, text, length))}
          style={styles.input}
        />
      </View>
      {error ? (
        <View style={[styles.error, { backgroundColor: colors.dangerBg }]}>
          <Icon icon={CircleAlert} color="dangerText" size="small" />
          <Text
            accessibilityRole="alert"
            accessibilityLiveRegion="polite"
            style={[styles.message, { color: colors.dangerText }]}
          >
            {error}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: spacing.space1 },
  label: typography.label,
  boxes: { flexDirection: 'row', gap: spacing.space2 },
  box: {
    flex: 1,
    minHeight: spacing.space13,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.radiusMd,
  },
  digit: typography.title,
  // Not seen, but still there to tap, type and paste into.
  input: { ...StyleSheet.absoluteFill, opacity: unseenInputOpacity },
  error: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.space1,
    borderRadius: radii.radiusSm,
    paddingHorizontal: spacing.space2,
    paddingVertical: spacing.space1,
  },
  message: { ...typography.caption, flexShrink: 1 },
});
