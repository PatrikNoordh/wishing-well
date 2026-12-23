import { BlurTargetView } from 'expo-blur';
import CircleAlert from 'lucide-react-native/icons/circle-alert';
import ImageIcon from 'lucide-react-native/icons/image';
import { useRef, type ComponentRef } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';

import { radii } from '@/theme/radii';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { GlassLabel, type GlassLabelProps } from './GlassLabel';
import { Icon } from './Icon';

export type WishPhotoProps = {
  // Without one, or while it is on its way, an icon takes its place.
  uri?: string | null;
  // A new photo that is not saved yet. Owner only.
  status?: 'uploading' | 'failed';
  // Owner only.
  label?: Omit<GlassLabelProps, 'blurTarget'>;
};

// The square photo of a wish, cropped to the centre.
export function WishPhoto({ uri, label, status }: WishPhotoProps) {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const target = useRef<ComponentRef<typeof View>>(null);

  return (
    <View>
      <BlurTargetView
        ref={target}
        style={[styles.photo, { backgroundColor: colors.surfaceSunken }]}
      >
        {uri ? (
          <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
        ) : (
          <Icon icon={ImageIcon} color="inkMuted" size="xlarge" />
        )}
      </BlurTargetView>
      {label && <GlassLabel {...label} blurTarget={target} />}
      {status && (
        <View
          accessible
          accessibilityRole={status === 'uploading' ? 'progressbar' : undefined}
          accessibilityState={{ busy: status === 'uploading' }}
          accessibilityLabel={t(`photo.${status}`)}
          style={[
            styles.status,
            { backgroundColor: colors[status === 'failed' ? 'dangerBg' : 'surface'] },
          ]}
        >
          {status === 'uploading' ? (
            <ActivityIndicator color={colors.ink} />
          ) : (
            <Icon icon={CircleAlert} color="dangerText" size="small" />
          )}
          <Text
            style={[styles.text, { color: colors[status === 'failed' ? 'dangerText' : 'ink'] }]}
          >
            {t(`photo.${status}`)}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
  status: {
    position: 'absolute',
    left: spacing.space2,
    bottom: spacing.space2,
    maxWidth: '90%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.space1,
    paddingHorizontal: spacing.space2,
    paddingVertical: spacing.space1,
    borderRadius: radii.radiusMd,
  },
  text: { ...typography.caption, flexShrink: 1 },
});
