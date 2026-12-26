import { useIsFocused } from 'expo-router';
import Ban from 'lucide-react-native/icons/ban';
import Ellipsis from 'lucide-react-native/icons/ellipsis-vertical';
import UserMinus from 'lucide-react-native/icons/user-minus';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Dialog } from '@/components/ui/Dialog';
import { Icon } from '@/components/ui/Icon';
import { IconButton } from '@/components/ui/IconButton';
import { ListRow } from '@/components/ui/ListRow';
import { Sheet } from '@/components/ui/Sheet';

type PersonMenuProps = {
  name: string;
  // While a removal or a block is on its way.
  disabled: boolean;
  // Only for a contact.
  onRemove?: () => void;
  onBlock: () => void;
};

// What can be done with a person, from the button beside their name. Both ask first, and the
// question is the same whether or not anything is reserved.
export function PersonMenu({ name, disabled, onRemove, onBlock }: PersonMenuProps) {
  const { t } = useTranslation();
  const focused = useIsFocused();
  const [open, setOpen] = useState<'menu' | 'remove' | 'block'>();
  const close = () => setOpen(undefined);
  const confirm = (act: () => void) => () => {
    close();
    act();
  };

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
          {onRemove && (
            <ListRow
              title={t('person.remove')}
              leading={<Icon icon={UserMinus} />}
              onPress={() => setOpen('remove')}
            />
          )}
          <ListRow
            title={t('person.block')}
            leading={<Icon icon={Ban} />}
            onPress={() => setOpen('block')}
          />
        </Sheet>
      )}
      {open === 'remove' && onRemove && (
        <Dialog
          visible={focused}
          title={t('person.removeTitle', { name })}
          text={t('person.removeText', { name })}
          confirmLabel={t('person.remove')}
          onCancel={close}
          onConfirm={confirm(onRemove)}
        />
      )}
      {open === 'block' && (
        <Dialog
          visible={focused}
          title={t('person.blockTitle', { name })}
          text={t('person.blockText', { name })}
          confirmLabel={t('person.block')}
          onCancel={close}
          onConfirm={confirm(onBlock)}
        />
      )}
    </>
  );
}
