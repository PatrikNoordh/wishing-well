import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { TextField } from '@/components/ui/TextField';
import { parsePastedLink } from '@/lib/pastedLink';

// For a chat app that does not make the app's links tappable.
export function PasteLinkForm() {
  const { t } = useTranslation();
  const router = useRouter();
  const [text, setText] = useState('');
  const [refused, setRefused] = useState(false);

  const open = () => {
    const link = parsePastedLink(text);
    if (!link) return setRefused(true);
    setText('');
    router.navigate(link);
  };

  return (
    <Card padded>
      <TextField
        label={t('people.pasteLabel')}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setRefused(false);
        }}
        error={refused ? t('people.pasteInvalid') : undefined}
        autoCapitalize="none"
        returnKeyType="go"
        onSubmitEditing={open}
      />
      <Button label={t('people.openLink')} variant="secondary" onPress={open} />
    </Card>
  );
}
