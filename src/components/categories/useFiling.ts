import { useRef, useState } from 'react';

import { useNotice } from '@/contexts/NoticeContext';
import { useIsInFront } from '@/hooks/useIsInFront';
import { useLeaveWhen } from '@/hooks/useLeaveWhen';
import { useFileWishes, type Filing } from '@/hooks/useListItems';

/**
 * The ticks of a sheet of checkboxes, and the write on "Done". Only what was tapped is held, so
 * the rest follows what is read, and only what differs from that is written.
 */
export function useFiling(onClose: () => void, failedText: string) {
  const tell = useNotice();
  const isInFront = useIsInFront();
  const file = useFileWishes();
  const [ticks, setTicks] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [saved, setSaved] = useState(false);
  // A second press can land before the first is drawn, so the state cannot say it.
  const sending = useRef(false);
  useLeaveWhen(saved, onClose);

  return {
    error: file.error,
    saving: file.isPending,
    isTicked: (id: string, filed: boolean) => ticks.get(id) ?? filed,
    toggle: (id: string, filed: boolean) => {
      // Nothing is ticked while the ticks are on their way: it would be lost.
      if (sending.current) return;
      setTicks((current) => {
        const next = new Map(current);
        const ticked = !(current.get(id) ?? filed);
        // Back where it was is no change: the box follows what is read again.
        if (ticked === filed) next.delete(id);
        else next.set(id, ticked);
        return next;
      });
    },
    save: ({ add, remove }: Filing) => {
      if (sending.current) return;
      if (add.length + remove.length === 0) return onClose();
      sending.current = true;
      // Not mutate(): its callbacks are dropped with the sheet.
      file.mutateAsync({ add, remove }).then(
        () => setSaved(true),
        () => {
          sending.current = false;
          if (!isInFront()) tell(failedText);
        },
      );
    },
  };
}
