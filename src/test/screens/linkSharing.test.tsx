// "Anyone with the link" in "Share": the link with "Copy link", "Share", "New link" and
// "Opened by", and what Dan, who is nobody's contact, sees through it. The two-phone cases are
// in src/test/rules/twoPhonesLink.test.tsx.
import { act } from '@testing-library/react-native';
import { onlineManager } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { fireEvent, screen, waitFor, within } from 'expo-router/testing-library';
import { Share } from 'react-native';

import { ApiError } from '@/lib/api/errors';
import * as links from '@/lib/api/listLinks';
import * as lists from '@/lib/api/lists';
import * as openers from '@/lib/api/listOpeners';
import * as listShares from '@/lib/api/listShares';
import { canViewList, canViewWish } from '@/lib/api/mock/rules';
import { PEOPLE, SEED_CODES } from '@/lib/api/mock/seed';
import { mock } from '@/lib/api/mock/server';
import { openListLink } from '@/lib/api/openListLink';
import { regenerateListLink } from '@/lib/api/regenerateListLink';
import * as regenerate from '@/lib/api/regenerateListLink';
import { setSessionUserId } from '@/lib/api/session';
import { i18n } from '@/lib/i18n';

import { askToBlock, blockQuestion, confirmBlock, hasBlocked, notBlocked } from '../helpers/block';
import { button, openAs, words } from '../helpers/screenQueries';
import { freshApp, listId, openApp, press, seededId } from '../helpers/setupScreens';
import { holdNextRead } from '../helpers/slowReads';

jest.mock('expo-font', () => ({ useFonts: () => [true, null] }));
jest.mock('expo-image-picker', () => ({ getPendingResultAsync: jest.fn(async () => null) }));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));

const { owner, contact: bo, stranger: dan } = PEOPLE;
const copy = jest.mocked(Clipboard.setStringAsync);

beforeAll(() => i18n.changeLanguage('en'));
beforeEach(() => {
  freshApp();
  copy.mockClear();
  jest.spyOn(Share, 'share').mockResolvedValue({ action: 'sharedAction', activityType: undefined });
});
afterEach(() => {
  jest.restoreAllMocks();
  onlineManager.setOnline(true);
});

const settle = () => act(() => jest.advanceTimersByTimeAsync(1000));
/** Holds the next read of the link until the test answers or fails it. */
function holdRead() {
  const real = links.fetchListLink;
  const held = { answer: () => {}, fail: () => {} };
  jest.spyOn(links, 'fetchListLink').mockImplementationOnce(
    (id) =>
      new Promise((resolve, reject) => {
        held.answer = () => void real(id).then(resolve, reject);
        held.fail = () => reject(new ApiError('network'));
      }),
  );
  return held;
}
const reconnect = async () => {
  await act(async () => {
    onlineManager.setOnline(false);
    onlineManager.setOnline(true);
  });
  await settle();
};
const list = (title: string) => mock.db.lists.find((l) => l.id === listId(title))!;
const code = (title: string) =>
  mock.db.list_links.find((row) => row.list_id === listId(title))?.code;
const url = (value: string) => `wishingwell://l/${value}`;
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const LINK = /^Anyone with the link,/;
const SEND = 'Share the link to “Birthday”';
const sheetTitle = (title: string) => screen.queryByRole('header', { name: `Share “${title}”` });

/** As the person of the mock, not of the app: what another phone does. */
async function as<T>(person: { id: string }, work: () => Promise<T>): Promise<T> {
  const before = mock.userId;
  mock.userId = person.id;
  try {
    return await work();
  } finally {
    mock.userId = before;
  }
}

async function openShare(title = 'Birthday') {
  await openApp(`/?category=${listId(title)}`);
  await fireEvent.press(await screen.findByRole('button', { name: 'Share' }));
  await settle();
}

/**
 * Two taps before the screen is drawn again. fireEvent draws in between, so the handler is
 * called as the phone would call it.
 */
const pressTwice = (target: ReturnType<typeof button>) =>
  act(async () => {
    target.props.onClick({});
    target.props.onClick({});
  });

/** "New link" and then "New link" in the question, which lies over it. */
async function newLink() {
  await press('button', 'New link');
  await fireEvent.press(screen.getAllByRole('button', { name: 'New link' }).at(-1)!);
  await settle();
}

describe('choosing "Anyone with the link"', () => {
  it('says that contacts need to open the link too, before anything is saved', async () => {
    await openShare('Christmas');

    await fireEvent.press(radio(LINK));

    expect(radio(LINK)).toHaveAccessibleName(/Your contacts need to open the link too\./);
    expect(list('Christmas').share).toBe('contacts');
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
  });

  it('stays open on "Done" and shows the new link', async () => {
    await openShare('Christmas');
    await fireEvent.press(radio(LINK));

    await press('button', 'Done');
    await settle();

    expect(list('Christmas').share).toBe('link');
    expect(sheetTitle('Christmas')).toBeOnTheScreen();
    expect(screen.getByText(url(code('Christmas')!))).toBeOnTheScreen();
    await press('button', 'Done');
    expect(sheetTitle('Christmas')).toBeNull();
  });

  it('no longer lets a contact see it who has not opened the link', async () => {
    await openShare('Christmas');
    await fireEvent.press(radio(LINK));

    await press('button', 'Done');
    await settle();

    expect(canViewList(mock.db, bo.id, listId('Christmas'))).toBe(false);
    await as(bo, () => openListLink(code('Christmas')!));
    expect(canViewList(mock.db, bo.id, listId('Christmas'))).toBe(true);
  });

  it('makes one link when "Done" is pressed twice', async () => {
    const write = jest.spyOn(lists, 'updateListShare');
    await openShare('Christmas');
    await fireEvent.press(radio(LINK));

    const done = button('Done');
    await fireEvent.press(done);
    await fireEvent.press(done);
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
    expect(mock.db.list_links.filter((r) => r.list_id === listId('Christmas'))).toHaveLength(1);
  });

  it('shows the link that was made when the answer was lost', async () => {
    const write = lists.updateListShare;
    jest.spyOn(lists, 'updateListShare').mockImplementationOnce(async (...args) => {
      await write(...args);
      throw new ApiError('network');
    });
    await openShare('Christmas');
    await fireEvent.press(radio(LINK));

    await press('button', 'Done');
    await settle();

    expect(screen.getByText(/could not be saved/)).toBeOnTheScreen();
    expect(screen.getByText(url(code('Christmas')!))).toBeOnTheScreen();
  });

  it('labels its wishes "Anyone with the link"', async () => {
    await openShare('Present for Bo');
    await fireEvent.press(radio(LINK));
    await press('button', 'Done');
    await settle();
    await press('button', 'Close');

    expect(
      screen.getByRole('button', { name: 'Who can see “Wool socks”: Anyone with the link' }),
    ).toBeOnTheScreen();
  });
});

describe('the link', () => {
  it('is shown with what to know before sending it', async () => {
    await openShare();

    expect(screen.getByText(url(SEED_CODES.birthdayLink))).toBeOnTheScreen();
    expect(
      screen.getByText(/Anyone who has the link and signs in can see the list\./),
    ).toBeOnTheScreen();
  });

  it('is copied, and the button says so', async () => {
    await openShare();

    await press('button', 'Copy link');
    await settle();

    expect(copy).toHaveBeenCalledWith(url(SEED_CODES.birthdayLink));
    expect(button('Copied')).toBeOnTheScreen();
  });

  it('is shared with the phone’s share sheet, once for a double tap', async () => {
    await openShare();
    // Both before the screen is drawn again, so the button cannot be what stops the second.
    const read = holdNextRead(links, 'fetchListLink');
    await pressTwice(button(SEND));
    expect(read.calls()).toBe(1);
    await act(async () => read.arrive());
    await settle();

    expect(Share.share).toHaveBeenCalledTimes(1);
    expect(Share.share).toHaveBeenCalledWith({ message: url(SEED_CODES.birthdayLink) });
  });

  it.each(['Copy link', SEND])(
    '"%s" hands out the link another phone has made since the sheet read it',
    async (action) => {
      await openShare();
      const next = await act(() => regenerateListLink(listId('Birthday')));

      await press('button', action);
      await settle();

      const sent = action === SEND ? jest.mocked(Share.share).mock.calls : copy.mock.calls;
      expect(JSON.stringify(sent)).toContain(url(next));
      expect(JSON.stringify(sent)).not.toContain(SEED_CODES.birthdayLink);
      expect(screen.getByText(url(next))).toBeOnTheScreen();
    },
  );

  it.each(['Copy link', SEND])(
    '"%s" hands out nothing when the list is no longer shared by link',
    async (action) => {
      await openShare();
      await act(() => lists.updateListShare(listId('Birthday'), 'private'));

      await press('button', action);
      await settle();

      expect(copy).not.toHaveBeenCalled();
      expect(Share.share).not.toHaveBeenCalled();
      expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
      // Said in the sheet, though the link's part of it is gone.
      expect(screen.getByText(/This list is not shared by link/)).toBeOnTheScreen();
    },
  );

  it('says that nothing was copied when the category was deleted on another phone', async () => {
    await openShare();
    await act(() => lists.deleteList(listId('Birthday')));

    await press('button', 'Copy link');
    await settle();

    expect(copy).not.toHaveBeenCalled();
    expect(screen.getByText(/was not copied/)).toBeOnTheScreen();
  });

  it.each(['Copy link', SEND])('"%s" hands out nothing without network', async (action) => {
    await openShare();
    jest.spyOn(links, 'fetchListLink').mockRejectedValue(new ApiError('network'));

    await press('button', action);
    await settle();

    expect(copy).not.toHaveBeenCalled();
    expect(Share.share).not.toHaveBeenCalled();
    expect(screen.getAllByText(/No network/).length).toBeGreaterThan(0);
  });

  it('says so when the phone cannot copy it', async () => {
    copy.mockRejectedValueOnce(new Error('no clipboard'));
    await openShare();

    await press('button', 'Copy link');
    await settle();

    expect(screen.getByText(/was not copied/)).toBeOnTheScreen();
    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
  });

  it('is not copied after the sheet is closed, and that is told', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', 'Copy link');
    await press('button', 'Close');

    await act(async () => read.arrive());
    await settle();

    expect(copy).not.toHaveBeenCalled();
    expect(screen.getByText('The link to “Birthday” was not copied.')).toBeOnTheScreen();
  });

  it.each(['Copy link', SEND])(
    '"%s" hands out nothing to a session that did not ask',
    async (action) => {
      await openShare();
      const read = holdNextRead(links, 'fetchListLink');
      await press('button', action);
      setSessionUserId(null);
      setSessionUserId(owner.id);

      await act(async () => read.arrive());
      await settle();

      expect(copy).not.toHaveBeenCalled();
      expect(Share.share).not.toHaveBeenCalled();
    },
  );

  it('holds the other button while one is on its way', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');

    await press('button', 'Copy link');

    expect(button(SEND)).toBeDisabled();
    expect(button('New link')).toBeEnabled();
    await act(async () => read.arrive());
    await settle();
    expect(button(SEND)).toBeEnabled();
  });

  it('takes back what it said about "New link" once something else is chosen', async () => {
    jest.spyOn(regenerate, 'regenerateListLink').mockRejectedValueOnce(new ApiError('network'));
    await openShare();
    await newLink();
    expect(screen.getByText(/could not be confirmed/)).toBeOnTheScreen();

    await fireEvent.press(radio(/^Only me,/));

    expect(screen.queryByText(/could not be confirmed/)).toBeNull();
  });

  it('takes back what it said about the link once something else is chosen', async () => {
    copy.mockRejectedValueOnce(new Error('no clipboard'));
    await openShare();
    await press('button', 'Copy link');
    await settle();
    expect(screen.getByText(/was not copied/)).toBeOnTheScreen();

    await fireEvent.press(radio(/^Only me,/));

    expect(screen.queryByText(/was not copied/)).toBeNull();
  });

  // Both reads left while the link was still on, and are answered before it is ended.
  it('is not shown as it was before it was ended and made again, nor who had opened it', async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    const link = holdNextRead(links, 'fetchListLink');
    const names = holdNextRead(openers, 'fetchListOpeners');
    await openShare();
    link.answer();
    names.answer();

    await fireEvent.press(radio(/^Only me,/));
    await press('button', 'Done');
    await press('button', 'Stop the link');
    await settle();
    await press('button', 'Share');
    await settle();
    await fireEvent.press(radio(LINK));
    await press('button', 'Done');
    await settle();
    await act(async () => {
      link.arrive();
      names.arrive();
    });
    await settle();

    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    expect(screen.queryByText('Dan')).toBeNull();
    expect(screen.getByText(url(code('Birthday')!))).toBeOnTheScreen();
  });

  it('is read again on the screen after the read at the press fails', async () => {
    await openShare();
    await act(() => regenerateListLink(listId('Birthday')));
    jest.spyOn(links, 'fetchListLink').mockRejectedValueOnce(new ApiError('network'));

    await press('button', 'Copy link');
    await settle();

    expect(screen.getByText(url(code('Birthday')!))).toBeOnTheScreen();
  });

  it('takes back that it was not copied once it is tried again', async () => {
    copy.mockRejectedValueOnce(new Error('no clipboard'));
    await openShare();
    await press('button', 'Copy link');
    await settle();
    expect(screen.getByText(/was not copied/)).toBeOnTheScreen();

    await press('button', 'Copy link');
    await settle();

    expect(screen.queryByText(/was not copied/)).toBeNull();
  });

  it('says why, when another phone replaced the link while this one read it', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', 'Copy link');
    await act(async () => read.answer());
    await act(() => regenerateListLink(listId('Birthday')));
    await reconnect();

    await act(async () => read.arrive());
    await settle();

    expect(copy).not.toHaveBeenCalled();
    expect(
      screen.getByText(
        'The link to “Birthday” was not copied. It has changed since you pressed. Check it and try again.',
      ),
    ).toBeOnTheScreen();
  });

  // Only the lists' read tells: the link's own read fails.
  it('is not handed out once another phone has ended it, though the link reads fail', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', 'Copy link');
    await act(async () => read.answer());
    await act(() => lists.updateListShare(listId('Birthday'), 'private'));
    read.fail(new ApiError('network'));
    await reconnect();

    await act(async () => read.arrive());
    await settle();

    expect(copy).not.toHaveBeenCalled();
    expect(screen.getByText(/It has changed since you pressed/)).toBeOnTheScreen();
  });

  it('says nothing was not copied once the phone has been given the link', async () => {
    let done = (_: boolean) => {};
    copy.mockImplementationOnce(() => new Promise<boolean>((resolve) => (done = resolve)));
    await openShare();
    await press('button', 'Copy link');
    await settle();

    await newLink();
    await act(async () => done(true));
    await settle();

    expect(screen.queryByText(/was not copied/)).toBeNull();
  });

  it('is told as not copied when "Done" ends the link and closes the sheet', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', 'Copy link');

    await fireEvent.press(radio(/^Only me,/));
    await press('button', 'Done');
    await press('button', 'Stop the link');
    await settle();

    expect(sheetTitle('Birthday')).toBeNull();
    expect(screen.getByText('The link to “Birthday” was not copied.')).toBeOnTheScreen();
    await act(async () => read.arrive());
  });

  it('is still copied when "Done" keeps the link and fails', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', 'Copy link');
    jest.spyOn(lists, 'fetchList').mockRejectedValueOnce(new ApiError('network'));
    await fireEvent.press(radio(LINK));
    await press('button', 'Done');
    await settle();

    await act(async () => read.arrive());
    await settle();

    expect(copy).toHaveBeenCalledWith(url(SEED_CODES.birthdayLink));
  });

  // A hand-out that was called off ends while the next one is under way.
  it.each(['answers', 'fails'])(
    'leaves a newer "Copy link" alone when one that was called off %s',
    async (how) => {
      await openShare();
      const first = holdRead();
      await press('button', 'Copy link');
      await newLink();
      const second = holdRead();
      await press('button', 'Copy link');

      await act(async () => (how === 'fails' ? first.fail() : first.answer()));
      await settle();

      // What became of the first one has been said, and the press after it cleared that.
      expect(screen.queryByText(/was not copied/)).toBeNull();

      expect(button('Copy link')).toBeDisabled();
      expect(button(SEND)).toBeDisabled();
      await act(async () => second.answer());
      await settle();
      expect(copy).toHaveBeenCalledTimes(1);
      expect(copy).toHaveBeenCalledWith(url(code('Birthday')!));
    },
  );

  it('is neither copied nor shared while "Share" or "New link" is on its way', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await press('button', SEND);
    expect(button('Copy link')).toBeDisabled();
    await act(async () => read.arrive());
    await settle();

    const write = holdNextRead(regenerate, 'regenerateListLink');
    await newLink();

    ['Copy link', SEND, 'New link'].forEach((name) => expect(button(name)).toBeDisabled());
    await act(async () => write.arrive());
  });

  it('is refused at once without network, and not handed out when it is back', async () => {
    await openShare();
    await act(async () => onlineManager.setOnline(false));
    jest.spyOn(links, 'fetchListLink').mockRejectedValueOnce(new ApiError('network'));

    await press('button', 'Copy link');
    await settle();

    expect(screen.getByText(/was not copied/)).toBeOnTheScreen();
    await reconnect();
    expect(copy).not.toHaveBeenCalled();
  });

  it('is not shown, nor who opened it, after a read of either fails', async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    await openShare();
    jest.spyOn(links, 'fetchListLink').mockRejectedValue(new ApiError('network'));
    jest.spyOn(openers, 'fetchListOpeners').mockRejectedValue(new ApiError('network'));

    await reconnect();

    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    expect(screen.queryByText('Dan')).toBeNull();
    expect(button('Copy link')).toBeDisabled();
  });

  it('keeps who opened it off the screen while that is read again', async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    await openShare();
    const read = holdNextRead(openers, 'fetchListOpeners');

    await reconnect();

    expect(screen.queryByText('Dan')).toBeNull();
    await act(async () => read.arrive());
  });

  it('is not shown, nor who opened it, while the sheet reads the sharing', async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    // Held from the start, as this query keeps the function it was given.
    const read = holdNextRead(listShares, 'fetchMyListShares');
    await openShare();
    await act(async () => read.arrive());
    await settle();
    await settle();
    expect(screen.getByText(url(SEED_CODES.birthdayLink))).toBeOnTheScreen();
    read.holdAgain();

    await reconnect();

    expect(read.started()).toBe(true);
    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    expect(screen.queryByText('Dan')).toBeNull();
    await act(async () => read.arrive());
  });

  it('is not shown, copied or shared while the sheet reads it', async () => {
    const read = holdNextRead(links, 'fetchListLink');
    await openShare();

    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    ['Copy link', SEND, 'New link'].forEach((name) => expect(button(name)).toBeDisabled());
    await act(async () => read.arrive());
    await settle();
    ['Copy link', SEND, 'New link'].forEach((name) => expect(button(name)).toBeEnabled());
  });

  it('is hidden again while it is read anew', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');

    await reconnect();

    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    expect(button('Copy link')).toBeDisabled();
    await act(async () => read.arrive());
  });

  it('has "Try again" when it cannot be read', async () => {
    const read = jest.spyOn(links, 'fetchListLink').mockRejectedValue(new ApiError('network'));
    await openShare();
    expect(button('Copy link')).toBeDisabled();
    read.mockRestore();

    await press('button', 'Try again');
    await settle();

    expect(screen.getByText(url(SEED_CODES.birthdayLink))).toBeOnTheScreen();
  });

  it('is not there for another choice that is tapped', async () => {
    await openShare();

    await fireEvent.press(radio(/^Only me,/));

    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
  });
});

describe('"Block" on a name under "Opened by"', () => {
  const openedByDan = async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    await openShare();
    await askToBlock('Dan');
  };

  it('asks first, then shuts them out and takes the name away', async () => {
    await openedByDan();
    expect(screen.getByText(blockQuestion('Dan'))).toBeOnTheScreen();

    await confirmBlock();
    await settle();

    expect(hasBlocked(owner.id, dan.id)).toBe(true);
    expect(screen.queryByText('Dan')).toBeNull();
    expect(screen.getByText('Nobody has opened it yet.')).toBeOnTheScreen();
    expect(canViewList(mock.db, dan.id, listId('Birthday'))).toBe(false);
  });

  it('cannot be asked for again while it is on its way', async () => {
    await openedByDan();
    mock.delayMs = 600;

    await confirmBlock();
    await act(() => jest.advanceTimersByTimeAsync(50));

    expect(button('Options for Dan')).toBeDisabled();
    await settle();
  });

  it('says so in the sheet without network', async () => {
    await openedByDan();
    mock.network = 'offline';

    await confirmBlock();
    await settle();

    expect(screen.getByText(notBlocked('Dan'))).toBeOnTheScreen();
    expect(hasBlocked(owner.id, dan.id)).toBe(false);
  });

  it('says so in a toast when the sheet is closed by then', async () => {
    await openedByDan();
    mock.network = 'offline';
    mock.delayMs = 600;

    await confirmBlock();
    await press('button', 'Close');
    await settle();

    expect(sheetTitle('Birthday')).toBeNull();
    expect(screen.getByText(notBlocked('Dan'))).toBeOnTheScreen();
  });
});

describe('"New link"', () => {
  it('closes its question while another screen lies over the sheet', async () => {
    await openShare();
    await press('button', 'New link');

    await act(async () => router.push('/developer'));
    await settle();

    expect(screen.queryByText('Make a new link?')).toBeNull();
  });

  it('says that none was made when another phone ended the link just before', async () => {
    const real = regenerate.regenerateListLink;
    jest.spyOn(regenerate, 'regenerateListLink').mockImplementationOnce(async (id) => {
      await lists.updateListShare(id, 'private');
      return real(id);
    });
    await openShare();

    await newLink();

    expect(screen.getByText(/so no new one was made/)).toBeOnTheScreen();
  });

  it('takes back that it could not be confirmed once it is tried again', async () => {
    jest.spyOn(regenerate, 'regenerateListLink').mockRejectedValueOnce(new ApiError('network'));
    await openShare();
    await newLink();
    await settle();
    expect(screen.getByText(/could not be confirmed/)).toBeOnTheScreen();

    await newLink();
    await settle();

    expect(code('Birthday')).not.toBe(SEED_CODES.birthdayLink);
    expect(screen.queryByText(/could not be confirmed/)).toBeNull();
  });

  it('asks first, and "Cancel" keeps the old one', async () => {
    await openShare();

    await press('button', 'New link');

    expect(
      screen.getByText('The old link stops working, also for people who have already opened it.'),
    ).toBeOnTheScreen();
    await press('button', 'Cancel');
    await settle();
    expect(code('Birthday')).toBe(SEED_CODES.birthdayLink);
  });

  it('replaces the link and empties "Opened by"', async () => {
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));
    await openShare();
    expect(screen.getByText('Dan')).toBeOnTheScreen();

    await newLink();

    expect(code('Birthday')).not.toBe(SEED_CODES.birthdayLink);
    expect(screen.getByText(url(code('Birthday')!))).toBeOnTheScreen();
    expect(screen.queryByText('Dan')).toBeNull();
    expect(screen.getByText('Nobody has opened it yet.')).toBeOnTheScreen();
    expect(canViewList(mock.db, dan.id, listId('Birthday'))).toBe(false);
    expect(button('Copy link')).toBeEnabled();
  });

  it('does not say "Copied" about the new one', async () => {
    await openShare();
    await press('button', 'Copy link');
    await settle();

    await newLink();

    expect(screen.queryByRole('button', { name: 'Copied' })).toBeNull();
  });

  it('is not made over one another phone made while the question was open', async () => {
    await openShare();
    await press('button', 'New link');
    const theirs = await act(() => regenerateListLink(listId('Birthday')));

    await fireEvent.press(screen.getAllByRole('button', { name: 'New link' }).at(-1)!);
    await settle();

    expect(code('Birthday')).toBe(theirs);
    expect(screen.getByText(/so no new one was made/)).toBeOnTheScreen();
    expect(screen.getByText(url(theirs))).toBeOnTheScreen();
  });

  it('is not made when the list stopped being shared by link meanwhile', async () => {
    const write = jest.spyOn(regenerate, 'regenerateListLink');
    await openShare();
    await press('button', 'New link');
    await act(() => lists.updateListShare(listId('Birthday'), 'private'));

    await fireEvent.press(screen.getAllByRole('button', { name: 'New link' }).at(-1)!);
    await settle();

    expect(write).not.toHaveBeenCalled();
    expect(list('Birthday').share).toBe('private');
    // Said in the sheet, though the link's part of it is gone.
    expect(screen.getByText(/so no new one was made/)).toBeOnTheScreen();
  });

  it('shows the link that works when the answer was lost', async () => {
    const real = regenerate.regenerateListLink;
    jest.spyOn(regenerate, 'regenerateListLink').mockImplementationOnce(async (id) => {
      await real(id);
      throw new ApiError('network');
    });
    await openShare();

    await newLink();

    expect(code('Birthday')).not.toBe(SEED_CODES.birthdayLink);
    expect(screen.getByText(url(code('Birthday')!))).toBeOnTheScreen();
    expect(screen.queryByText(url(SEED_CODES.birthdayLink))).toBeNull();
    expect(screen.getByText(/could not be confirmed/)).toBeOnTheScreen();
  });

  it('is told of when it fails after the sheet is closed', async () => {
    jest.spyOn(regenerate, 'regenerateListLink').mockRejectedValueOnce(new ApiError('network'));
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await newLink();
    await press('button', 'Close');

    await act(async () => read.arrive());
    await settle();

    expect(screen.getByText(/A new link for “Birthday” could not be confirmed/)).toBeOnTheScreen();
  });

  it('is made once when the question is answered twice at the same moment', async () => {
    const write = jest.spyOn(regenerate, 'regenerateListLink');
    await openShare();
    await press('button', 'New link');

    await pressTwice(screen.getAllByRole('button', { name: 'New link' }).at(-1)!);
    await settle();

    expect(write).toHaveBeenCalledTimes(1);
    expect(screen.queryByText(/could not be confirmed|so no new one was made/)).toBeNull();
  });

  // The mock would let this one through: the same person, in a session that did not ask.
  it('is not made once the same person has logged out and in again', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await newLink();
    setSessionUserId(null);
    setSessionUserId(owner.id);

    await act(async () => read.arrive());
    await settle();

    expect(code('Birthday')).toBe(SEED_CODES.birthdayLink);
  });

  it('is not made once the person has logged out', async () => {
    await openShare();
    const read = holdNextRead(links, 'fetchListLink');
    await newLink();
    await press('button', 'Close');
    await act(async () => router.dismissTo('/me'));
    await press('button', 'Log out');
    await settle();

    await act(async () => read.arrive());
    await settle();

    expect(code('Birthday')).toBe(SEED_CODES.birthdayLink);
  });
});

describe('"Opened by"', () => {
  it('names a person who is not a contact, without the birthday', async () => {
    mock.db.profiles.find((p) => p.id === dan.id)!.birthday = '1985-07-30';
    await as(dan, () => openListLink(SEED_CODES.birthdayLink));

    await openShare();

    expect(within(screen.getByTestId('share-sheet')).getByText('Dan')).toBeOnTheScreen();
    expect(words()).not.toMatch(/July|1985/);
  });

  it('says when nobody has', async () => {
    await openShare();

    expect(screen.getByText('Nobody has opened it yet.')).toBeOnTheScreen();
  });
});

describe('Dan, through the link', () => {
  const christmas = () => ({ id: listId('Christmas'), onlyMe: seededId('Journal') });

  async function share() {
    await as(owner, () => lists.updateListShare(listId('Christmas'), 'link'));
    return code('Christmas')!;
  }

  it('sees that list and nothing else, and no "Only me" wish in it', async () => {
    const value = await share();
    const { id, onlyMe } = christmas();

    await openAs(dan, `/l/${value}`);
    await settle();

    expect(screen.getByText('Cookbook')).toBeOnTheScreen();
    expect(screen.getByText('Reading lamp')).toBeOnTheScreen();
    ['Journal', 'Sofa', 'Ceramic vase', 'Wool socks', 'Home decor', 'Present for Bo'].forEach(
      (text) => expect(screen.queryByText(text)).toBeNull(),
    );
    expect(canViewList(mock.db, dan.id, id)).toBe(true);
    expect(canViewWish(mock.db, dan.id, onlyMe)).toBe(false);
    expect(
      mock.db.lists.filter((l) => canViewList(mock.db, dan.id, l.id) && l.owner_id === owner.id),
    ).toHaveLength(1);
  });

  it.each(['on the screen he has open', 'opening the old link again'])(
    'sees nothing after "New link", %s',
    async (how) => {
      const value = await share();
      await openAs(dan, `/l/${value}`);
      await screen.findByText('Cookbook');

      await as(owner, () => regenerateListLink(listId('Christmas')));
      if (how === 'opening the old link again') {
        await act(async () => router.push(`/l/${code('Birthday')!}`));
        await settle();
        await act(async () => router.push(`/l/${value}`));
        await settle();
      } else {
        await reconnect();
      }

      await waitFor(() =>
        expect(screen.getByText('This link no longer works. Ask for a new one.')).toBeOnTheScreen(),
      );
      expect(screen.queryByText('Cookbook')).toBeNull();
      expect(canViewList(mock.db, dan.id, listId('Christmas'))).toBe(false);
    },
  );
});

describe('another phone stops sharing by link while "Share" is open', () => {
  const ASKED = 'Stop sharing by link?';

  it('takes the question back, and asks again only on a "Done" that wants it', async () => {
    await openShare();
    await fireEvent.press(radio(/^Only me,/));
    await press('button', 'Done');
    expect(screen.getByText(ASKED)).toBeOnTheScreen();

    await lists.updateListShare(listId('Birthday'), 'private');
    await reconnect();
    expect(screen.queryByText(ASKED)).toBeNull();

    await fireEvent.press(radio(LINK));
    await press('button', 'Done');
    await settle();
    await press('button', 'Done');
    await settle();

    expect(list('Birthday').share).toBe('link');
    expect(screen.queryByText(ASKED)).toBeNull();
  });

  // Stopped and shared by link again between the read of the link and that of the lists.
  it('reads the link again when the lists say that there is one', async () => {
    jest.spyOn(links, 'fetchListLink').mockResolvedValueOnce(null);

    await openShare();
    await settle();

    expect(screen.getByText(url(SEED_CODES.birthdayLink))).toBeOnTheScreen();
  });

  it('asks only once more for a link that is not there', async () => {
    // Answered a moment later, as a server does, so that the screen is drawn while it reads.
    const read = jest
      .spyOn(links, 'fetchListLink')
      .mockImplementation(() => new Promise((resolve) => setTimeout(() => resolve(null), 10)));

    await openShare();
    await settle();

    expect(read).toHaveBeenCalledTimes(2);
  });

  it('asks once more again when a link that was read goes missing later', async () => {
    const read = jest.spyOn(links, 'fetchListLink').mockResolvedValueOnce(null);
    await openShare();
    await settle();

    read.mockResolvedValueOnce(null);
    await reconnect();
    await settle();

    expect(screen.getByText(url(SEED_CODES.birthdayLink))).toBeOnTheScreen();
  });

  it('stops "Checking the link…" when the link turns out to be gone', async () => {
    await openShare();
    await lists.updateListShare(listId('Birthday'), 'private');

    await fireEvent.press(radio(/^Only me,/));
    await fireEvent.press(radio(LINK));
    await settle();

    expect(screen.queryByText('Checking the link…')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Copy link' })).toBeNull();
  });
});
