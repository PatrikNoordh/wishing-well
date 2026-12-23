import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { useNotice } from '@/contexts/NoticeContext';
import { useCurrentListLink, useRegenerateListLink } from '@/hooks/useListLink';
import { useIsInFront } from '@/hooks/useIsInFront';
import { ApiError, errorKey, SharingChangedError } from '@/lib/api/errors';
import { watchSession } from '@/lib/api/session';
import { listLinkUrl } from '@/lib/listLink';

/**
 * What can be done with a list's link. It lives in the sheet, not beside the link: the link's
 * part of the sheet goes when the list turns out to be shared another way, and what went wrong
 * then still has to be said.
 */
export function useLinkActions(listId: string, name: string) {
  const { t } = useTranslation();
  const tell = useNotice();
  const isInFront = useIsInFront();
  const current = useCurrentListLink();
  const renew = useRegenerateListLink();
  // The code that "Copied" is about: a new link is not copied yet.
  const [copied, setCopied] = useState<string>();
  const [problem, setProblem] = useState<string>();
  // Which of the two is being handed out, for its button to say that it is on its way.
  const [handing, setHanding] = useState<'copy' | 'share'>();
  // A second press can land before the first is drawn, so the state cannot say it.
  const busy = useRef(false);

  const say = (text: string) => (isInFront() ? setProblem(text) : tell(text));

  const handOut = async (how: 'copy' | 'share') => {
    if (busy.current) return;
    busy.current = true;
    setHanding(how);
    setProblem(undefined);
    const stillSignedIn = watchSession();
    const failed = t(how === 'copy' ? 'listLink.notCopied' : 'listLink.notSent', { name });
    try {
      const now = await current.mutateAsync(listId);
      if (!stillSignedIn()) return;
      // Left meanwhile: a share sheet must not come up over something else.
      if (!isInFront()) return tell(failed);
      if (!now) return say(`${failed} ${t('errors.list_not_shared_by_link')}`);
      const url = listLinkUrl(now.code);
      if (how === 'share') await Share.share({ message: url });
      else {
        await Clipboard.setStringAsync(url);
        setCopied(now.code);
      }
    } catch (error) {
      say(`${failed} ${t(errorKey(error))}`);
    } finally {
      busy.current = false;
      setHanding(undefined);
    }
  };

  /** "New link", instead of the one with the code `seen`. */
  const replace = (seen: string) => {
    setProblem(undefined);
    // Not mutate(): its callbacks are dropped with the sheet.
    renew.mutateAsync({ listId, seen }).catch((error) => {
      // Refused, so there is no new one. Otherwise it may have been made: only the answer is
      // known to be missing.
      const refused =
        error instanceof SharingChangedError ||
        (error instanceof ApiError && error.code === 'list_not_shared_by_link');
      say(
        refused
          ? t('listLink.changed', { name })
          : `${t('listLink.newNotConfirmed', { name })} ${t(errorKey(error))}`,
      );
    });
  };

  return { handOut, replace, renewing: renew.isPending, handing, copied, problem };
}

export type LinkActions = ReturnType<typeof useLinkActions>;
