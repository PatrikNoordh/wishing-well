import ExternalLink from 'lucide-react-native/icons/external-link';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Linking, StyleSheet, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Notice } from '@/components/ui/Notice';
import { spacing } from '@/theme/spacing';

type ShopLinkProps = {
  url: string;
  accessibilityLabel?: string;
};

export function ShopLink({ url, accessibilityLabel }: ShopLinkProps) {
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);

  const open = () => {
    setFailed(false);
    Linking.openURL(url).catch(() => setFailed(true));
  };

  return (
    <View style={styles.link}>
      <Button
        label={t('wish.openInShop')}
        accessibilityLabel={accessibilityLabel}
        icon={ExternalLink}
        variant="secondary"
        onPress={open}
      />
      {failed && <Notice kind="error" text={t('wish.openFailed')} />}
    </View>
  );
}

const styles = StyleSheet.create({
  link: { gap: spacing.space2 },
});
