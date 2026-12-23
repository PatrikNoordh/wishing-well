import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Share } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { useNotice } from '@/contexts/NoticeContext';
import { NothingSentError, useCurrentListLink, useRegenerateListLink } from '@/hooks/useListLink';
import { useIsInFront } from '@/hooks/useIsInFront';
import { ApiError, errorKey, SharingChangedError } from '@/lib/api/errors';
import { watchSession } from '@/lib/api/session';
import { listLinkUrl } from '@/lib/listLink';

// A "Copy link" or "Share" on its way. `going`: the phone has been given the link.
type HandOut = { how: 'copy' | 'share'; going: boolean };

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
  // Why the last "Copy link" or "Share" handed nothing out, and why "New link" made none.
  const [problem, setProblem] = useState<string>();
  const [renewProblem, setRenewProblem] = useState<string>();
  // Which of the two is on its way, for the buttons.
  const [handing, setHanding] = useState<HandOut['how']>();
  // The same, at once: a second press can land before the first is drawn.
  const underway = useRef<HandOut>(undefined);

  const notHandedOut = (how: HandOut['how']) =>
    t(how === 'copy' ? 'listLink.notCopied' : 'listLink.notSent', { name });

  const finish = () => {
    underway.current = undefined;
    setHanding(undefined);
  };

  /**
   * Before a write of this phone that can end the link: a "Copy link" or "Share" still reading
   * would hand out a dead one. `closing` is for a write that closes the sheet.
   */
  const callOff = ({ closing = false } = {}) => {
    const handOut = underway.current;
    if (!handOut || handOut.going) return;
    finish();
    setProblem(notHandedOut(handOut.how));
    if (closing) tell(notHandedOut(handOut.how));
  };

  const handOut = async (how: HandOut['how']) => {
    if (underway.current) return;
    const mine: HandOut = { how, going: false };
    underway.current = mine;
    setHanding(how);
    setProblem(undefined);
    const stillSignedIn = watchSession();
    const failed = notHandedOut(how);
    const say = (text: string) => (isInFront() ? setProblem(text) : tell(text));
    try {
      const now = await current.mutateAsync(listId);
      // Called off meanwhile, which has been said, or the session that asked is over.
      if (underway.current !== mine || !stillSignedIn()) return;
      // Left meanwhile: a share sheet must not come up over something else.
      if (!isInFront()) return tell(failed);
      if (!now) return say(`${failed} ${t('errors.list_not_shared_by_link')}`);
      const url = listLinkUrl(now.code);
      mine.going = true;
      if (how === 'share') await Share.share({ message: url });
      else {
        await Clipboard.setStringAsync(url);
        setCopied(now.code);
      }
    } catch (error) {
      if (underway.current !== mine) return;
      say(
        `${failed} ${error instanceof SharingChangedError ? t('listLink.moved') : t(errorKey(error))}`,
      );
    } finally {
      if (underway.current === mine) finish();
    }
  };

  /** "New link", instead of the one with the code `seen`. */
  const replace = (seen: string) => {
    setRenewProblem(undefined);
    callOff();
    // Not mutate(): its callbacks are dropped with the sheet.
    renew.mutateAsync({ listId, seen }).catch((error) => {
      // Refused, or not asked for, so there is no new one. Otherwise it may have been made:
      // only the answer is known to be missing.
      const refused =
        error instanceof SharingChangedError ||
        (error instanceof ApiError && error.code === 'list_not_shared_by_link');
      const text = refused
        ? t('listLink.changed', { name })
        : error instanceof NothingSentError
          ? `${t('listLink.newNotMade', { name })} ${t(errorKey(error.reason))}`
          : `${t('listLink.newNotConfirmed', { name })} ${t(errorKey(error))}`;
      if (isInFront()) setRenewProblem(text);
      else tell(text);
    });
  };

  /** Something else is chosen: what was said about the link is past. */
  const dismiss = () => {
    setProblem(undefined);
    setRenewProblem(undefined);
  };

  return {
    handOut,
    replace,
    callOff,
    dismiss,
    renewing: renew.isPending,
    handing,
    copied,
    problems: [problem, renewProblem].filter((text) => text !== undefined),
  };
}

export type LinkActions = ReturnType<typeof useLinkActions>;
