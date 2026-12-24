import { useIsFocused } from 'expo-router';
import Ellipsis from 'lucide-react-native/icons/ellipsis-vertical';
import UserMinus from 'lucide-react-native/icons/user-minus';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Sheet } from '@/components/ui/Sheet';

type ContactMenuProps = {
  name: string;
  // While the removal is on its way.
  disabled: boolean;
  onRemove: () => void;
};

// What can be done with a contact, from the button beside their name.
export function ContactMenu({ name, disabled, onRemove }: ContactMenuProps) {
  const { t } = useTranslation();
  const focused = useIsFocused();
  const [open, setOpen] = useState<'menu' | 'remove'>();
  const close = () => setOpen(undefined);

  return (
    <>
      <IconButton
        icon={Ellipsis}
        label={t('person.menu', { name })}
        disabled={disabled}
        onPress={() => setOpen('menu')}
      />
      {open === 'menu' && (
        <Sheet visible={focused} title={name} onClose={close}>
          <ListRow
            title={t('person.remove')}
            leading={<Icon icon={UserMinus} />}
            onPress={() => setOpen('remove')}
          />
        </Sheet>
      )}
      {open === 'remove' && (
        <Dialog
          visible={focused}
          title={t('person.removeTitle', { name })}
          text={t('person.removeText', { name })}
          confirmLabel={t('person.remove')}
          onCancel={close}
          onConfirm={() => {
            close();
            onRemove();
          }}
        />
      )}
    </>
  );
}
