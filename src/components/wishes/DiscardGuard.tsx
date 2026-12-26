import { usePreventRemove } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/components/ui/Dialog';

// While `active`, leaving the screen asks first, also by the phone's own back button.
// `text` says what stays as it was, when it is not a wish.
export function DiscardGuard({ active, text }: { active: boolean; text?: string }) {
  const { t } = useTranslation();
  // Goes on where the person was heading.
  const [leave, setLeave] = useState<() => void>();
  // Lets go in the same press as "Discard", before the screen goes on.
  const [discarded, setDiscarded] = useState(false);
  usePreventRemove(active && !discarded, ({ repeat }) => setLeave(() => repeat));

  return (
    <Dialog
      visible={leave !== undefined}
      title={t('wishForm.discardTitle')}
      text={text ?? t('wishForm.discardText')}
      confirmLabel={t('wishForm.discard')}
      onCancel={() => setLeave(undefined)}
      onConfirm={() => {
        setLeave(undefined);
        setDiscarded(true);
        leave?.();
      }}
    />
  );
}
