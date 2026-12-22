import { BlurTargetView } from 'expo-blur';
import ImageIcon from 'lucide-react-native/icons/image';
import { useRef, type ComponentRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { useAppTheme } from '@/theme/useAppTheme';

import { GlassLabel, type GlassLabelProps } from './GlassLabel';
import { Icon } from './Icon';

export type WishPhotoProps = {
  // Without one, or while it is on its way, an icon takes its place.
  uri?: string | null;
  // Owner only.
  label?: Omit<GlassLabelProps, 'blurTarget'>;
};

// The square photo of a wish, cropped to the centre.
export function WishPhoto({ uri, label }: WishPhotoProps) {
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
    </View>
  );
}

const styles = StyleSheet.create({
  photo: { aspectRatio: 1, alignItems: 'center', justifyContent: 'center' },
});
