import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useSaveNewWish } from '@/hooks/useSaveNewWish';
import { useUpdateWish } from '@/hooks/useWishes';
import { ApiError, SharingChangedError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { setSessionUserId } from '@/lib/api/session';
import * as wishes from '@/lib/api/wishes';
import { preparePhoto } from '@/lib/preparePhoto';

jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn() }));
// There is no screen around the hook here.
jest.mock('@/hooks/useIsInFront', () => ({ useIsInFront: () => () => true }));

const christmas = () => mock.db.lists.find((l) => l.title === 'Christmas')!.id;
const PHOTO = { uri: 'file:///camera.jpg' };

/** Saves, and lets the upload that goes on after it finish. */
const save = (hook: ReturnType<typeof useSaveNewWish>) =>
  act(async () => {
    await hook.save(PHOTO);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });

describe('useSaveNewWish', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
    jest.mocked(preparePhoto).mockReset().mockResolvedValue('file:///small.jpg');
  });
  afterEach(() => jest.restoreAllMocks());

  it('makes one wish when it is asked twice at once', async () => {
    const before = mock.db.wishes.length;
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await act(async () => {
      const photo = { uri: 'file:///camera.jpg' };
      await Promise.all([result.current.save(photo), result.current.retry()]);
    });

    expect(mock.db.wishes).toHaveLength(before + 1);
    expect(result.current.state.status).toBe('saved');
  });

  it('leaves no file when the wish was deleted while its photo uploaded', async () => {
    const real = photos.uploadPhoto;
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async (uri, path) => {
      await real(uri, path);
      await wishes.deleteWish(mock.db.wishes.at(-1)!.id);
    });
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await save(result.current);

    expect(mock.db.photos).toEqual({});
  });

  it('removes no file once the session it was sent in is over', async () => {
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async () => {
      setSessionUserId(null);
      setSessionUserId(PEOPLE.owner.id);
      throw new ApiError('not_allowed');
    });
    const remove = jest.spyOn(photos, 'deletePhoto');
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await save(result.current);

    expect(remove).not.toHaveBeenCalled();
  });

  // Every step is made as whoever is signed in, so none may start for someone else.
  const STEPS = ['the picker', 'the wish', 'the photo', 'the upload'] as const;
  const PEOPLE_AFTER = [
    ['the next person', PEOPLE.contact.id],
    ['nobody', null],
    ['the same person, after signing out', PEOPLE.owner.id],
  ] as const;
  // Out, and then in as `next`, as the app does it.
  const change = (next: string | null) => {
    setSessionUserId(null);
    setSessionUserId(next);
  };

  describe.each(PEOPLE_AFTER)('when %s is signed in', (_who, next) => {
    it.each(STEPS)('during %s, goes no further', async (during) => {
      // Changes the person while `step` is running, after its own request has left.
      const changeDuring =
        <Args extends unknown[], T>(step: (typeof STEPS)[number], run: (...args: Args) => T) =>
        (...args: Args) => {
          const result = run(...args);
          if (step === during) change(next);
          return result;
        };
      const spies = [
        jest.spyOn(wishes, 'createWish'),
        jest.mocked(preparePhoto),
        jest.spyOn(photos, 'uploadPhoto'),
        jest.spyOn(wishes, 'updateWish'),
      ] as jest.Mock[];
      spies.forEach((spy, index) => {
        const real = spy.getMockImplementation()!;
        spy.mockImplementation(changeDuring(STEPS[index + 1], real));
      });
      const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });
      if (during === 'the picker') change(next);

      await save(result.current);

      expect(spies.map((spy) => spy.mock.calls.length)).toEqual(
        spies.map((_spy, index) => (index < STEPS.indexOf(during) ? 1 : 0)),
      );
    });

    it('during the wish, files it in no category', async () => {
      const real = wishes.createWish;
      jest.spyOn(wishes, 'createWish').mockImplementation((wish) => {
        const result = real(wish);
        change(next);
        return result;
      });
      const file = jest.spyOn(listItems, 'addListItem');
      const { result } = await renderHook(() => useSaveNewWish(christmas()), {
        wrapper: AppProviders,
      });

      await save(result.current);

      expect(file).not.toHaveBeenCalled();
    });
  });
});

describe('the save that shares a new wish', () => {
  beforeEach(() => {
    resetMock();
    mock.delayMs = 0;
  });
  afterEach(() => jest.restoreAllMocks());

  it('is not sent again without the sharing once the session is over', async () => {
    const written = jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async () => {
      setSessionUserId(null);
      setSessionUserId(PEOPLE.owner.id);
      throw new SharingChangedError();
    });
    const { result } = await renderHook(() => useUpdateWish(), { wrapper: AppProviders });
    const changes = { title: 'Kite', audience: 'lists' } as const;

    await act(async () => {
      await expect(
        result.current.mutateAsync({
          wishId: mock.db.wishes[0].id,
          changes,
          audienceWas: 'only_me',
        }),
      ).rejects.toEqual(new ApiError('not_signed_in'));
    });

    expect(written).toHaveBeenCalledTimes(1);
  });
});
