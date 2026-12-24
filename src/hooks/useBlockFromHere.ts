import { useTranslation } from 'react-i18next';

import { useNotice } from '@/contexts/NoticeContext';
import { useBlockPerson } from '@/hooks/useBlocks';
import { useIsInFront } from '@/hooks/useIsInFront';
import { errorKey } from '@/lib/api/errors';

type Here = {
  // What this screen does once the block is made, if it is still in front.
  onBlocked?: () => void;
  // How it says that it could not be confirmed. After it is left, a toast says it.
  onFailed: (message: string) => void;
};

/** "Block" from where the person is shown, with what is said when it does not go through. */
export function useBlockFromHere({ onBlocked, onFailed }: Here) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const block = useBlockPerson();

  const blockPerson = async (personId: string, name: string) => {
    try {
      // Not mutate(): its callbacks are dropped with the screen.
      await block.mutateAsync(personId);
      if (isInFront()) onBlocked?.();
    } catch (failure) {
      const text = `${t('person.notBlocked', { name })} ${t(errorKey(failure))}`;
      if (isInFront()) onFailed(text);
      else tell(text);
    }
  };

  return { blocking: block.isPending, blockPerson };
}
