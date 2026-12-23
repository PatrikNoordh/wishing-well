import { useRouter } from 'expo-router';
import Camera from 'lucide-react-native/icons/camera';
import Heart from 'lucide-react-native/icons/heart';
import Plus from 'lucide-react-native/icons/plus';
import { useEffect, useState, type PropsWithChildren } from 'react';
import { useTranslation } from 'react-i18next';
import { ScrollView, StyleSheet, Text, View } from 'react-native';

import { Empty, ErrorState, Loading } from '@/components/States';
import { Avatar } from '@/components/ui/Avatar';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Chip } from '@/components/ui/Chip';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Screen } from '@/components/ui/Screen';
import { Sheet } from '@/components/ui/Sheet';
import { TabBarView, type TabName } from '@/components/ui/TabBarView';
import { TextField } from '@/components/ui/TextField';
import { Toast, type ToastProps } from '@/components/ui/Toast';
import { WISH_NOTE_MAX_LENGTH, WISH_TITLE_MAX_LENGTH } from '@/lib/constants';
import { applyTheme, useSettings } from '@/lib/settings';
import { spacing } from '@/theme/spacing';
import { typography } from '@/theme/typography';
import { useAppTheme } from '@/theme/useAppTheme';

import { MockDataSection } from './MockDataSection';

const THEMES = [
  { scheme: 'phone', label: 'developer.themePhone' },
  { scheme: 'light', label: 'developer.themeLight' },
  { scheme: 'dark', label: 'developer.themeDark' },
] as const;

const noop = () => {};

function Section({ name, children }: PropsWithChildren<{ name: string }>) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.section}>
      {/* The block's name in the code, so it is not translated. */}
      <Text accessibilityRole="header" style={[styles.name, { color: colors.ink }]}>
        {name}
      </Text>
      {children}
    </View>
  );
}

export function DeveloperScreen() {
  const { t } = useTranslation();
  const { colors } = useAppTheme();
  const router = useRouter();
  const saved = useSettings().theme;
  const [scheme, setScheme] = useState(saved);
  const [text, setText] = useState('');
  const [note, setNote] = useState('');
  const [checked, setChecked] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [toast, setToast] = useState<ToastProps['toast']>(null);
  const [tab, setTab] = useState<TabName>('index');

  // The override is for the whole app, so it ends with the screen: back to the one under Me.
  useEffect(() => () => applyTheme(), []);

  return (
    <Screen
      title={t('developer.title')}
      onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      overlay={<Toast toast={toast} onDismiss={() => setToast(null)} />}
    >
      <MockDataSection />

      <Section name={t('developer.theme')}>
        <View style={styles.wrap}>
          {THEMES.map((theme) => (
            <Chip
              key={theme.scheme}
              label={t(theme.label)}
              selected={scheme === theme.scheme}
              onPress={() => {
                setScheme(theme.scheme);
                applyTheme(theme.scheme);
              }}
            />
          ))}
        </View>
      </Section>

      <Section name="Button">
        <Button label={t('developer.primary')} onPress={noop} icon={Camera} />
        <Button label={t('developer.secondary')} onPress={noop} variant="secondary" />
        <Button label={t('developer.destructive')} onPress={noop} variant="destructive" />
        {/* Ghost is text only, so it is shown on a card and not on the sage. */}
        <Card>
          <Button label={t('developer.ghost')} onPress={noop} variant="ghost" />
        </Card>
        <Button label={t('developer.small')} onPress={noop} size="small" />
        <Button label={t('developer.loading')} onPress={noop} loading />
        <Button label={t('developer.disabled')} onPress={noop} disabled />
      </Section>

      <Section name="IconButton">
        <View style={styles.wrap}>
          <IconButton icon={Heart} label={t('developer.favourite')} onPress={noop} />
          <IconButton
            icon={Heart}
            label={t('developer.favouriteDisabled')}
            onPress={noop}
            disabled
          />
        </View>
      </Section>

      <Section name="TextField">
        <TextField
          label={t('developer.fieldLabel')}
          value={text}
          onChangeText={setText}
          hint={t('developer.fieldHint')}
          maxLength={WISH_TITLE_MAX_LENGTH}
        />
        <TextField
          label={t('developer.fieldLabel')}
          value=""
          onChangeText={noop}
          error={t('developer.fieldError')}
        />
        <TextField
          label={t('developer.fieldNote')}
          value={note}
          onChangeText={setNote}
          maxLength={WISH_NOTE_MAX_LENGTH}
          multiline
        />
      </Section>

      <Section name="Card">
        <Card padded>
          <Text style={[styles.body, { color: colors.ink }]}>{t('developer.card')}</Text>
        </Card>
        <Card padded onPress={noop} accessibilityLabel={t('developer.cardPress')}>
          <Text style={[styles.body, { color: colors.ink }]}>{t('developer.cardPress')}</Text>
        </Card>
      </Section>

      <Section name="ListRow + Avatar">
        <Card padded>
          <ListRow
            title={t('developer.row')}
            subtitle={t('developer.rowNote')}
            leading={<Avatar name={t('developer.row')} />}
            onPress={noop}
            trailing={<IconButton icon={Heart} label={t('developer.favourite')} onPress={noop} />}
          />
          <ListRow
            title={t('developer.row')}
            checked={checked}
            onPress={() => setChecked(!checked)}
          />
        </Card>
      </Section>

      <Section name="Chip">
        <ScrollView horizontal contentContainerStyle={styles.row}>
          <Chip label={t('developer.chip')} selected onPress={noop} />
          <Chip label={t('developer.chip')} onPress={noop} />
          <Chip label={t('developer.chipNew')} icon={Plus} quiet onPress={noop} />
        </ScrollView>
      </Section>

      <Section name="Sheet">
        <Button
          label={t('developer.openSheet')}
          variant="secondary"
          onPress={() => setSheetOpen(true)}
        />
        <Sheet visible={sheetOpen} title={t('developer.title')} onClose={() => setSheetOpen(false)}>
          <TextField label={t('developer.fieldLabel')} value={text} onChangeText={setText} />
        </Sheet>
      </Section>

      <Section name="Toast">
        <Button
          label={t('developer.openToast')}
          variant="secondary"
          onPress={() => setToast({ message: t('developer.toast') })}
        />
        <Button
          label={t('developer.openToastQuiet')}
          variant="secondary"
          onPress={() => setToast({ message: t('developer.toast'), tone: 'quiet' })}
        />
        <Button
          label={t('developer.openToastError')}
          variant="secondary"
          onPress={() => setToast({ message: t('developer.error'), tone: 'error' })}
        />
      </Section>

      <Section name="Loading">
        <Loading />
        <Loading shape="rows" />
      </Section>

      <Section name="Empty">
        <Empty
          illustration={<Icon icon={Camera} size="xlarge" />}
          title={t('developer.emptyTitle')}
          text={t('developer.empty')}
          action={{ label: t('developer.primary'), onPress: noop }}
        />
      </Section>

      <Section name="ErrorState">
        <ErrorState text={t('developer.error')} onRetry={noop} />
      </Section>

      <Section name="TabBar">
        <TabBarView
          activeTab={tab}
          onTabPress={setTab}
          onCameraPress={() => setToast({ message: t('developer.camera') })}
        />
      </Section>
    </Screen>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.space3 },
  name: typography.heading,
  body: typography.body,
  row: { gap: spacing.space2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.space2 },
});
