import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useSaveNewWish } from '@/hooks/useSaveNewWish';
import { ApiError } from '@/lib/api/errors';
import * as listItems from '@/lib/api/listItems';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { setSessionUserId } from '@/lib/api/session';
import * as wishes from '@/lib/api/wishes';
import { preparePhoto } from '@/lib/preparePhoto';

jest.mock('@/lib/preparePhoto', () => ({ preparePhoto: jest.fn() }));

const christmas = () => mock.db.lists.find((l) => l.title === 'Christmas')!.id;
const PHOTO = { uri: 'file:///camera.jpg' };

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
    jest.spyOn(photos, 'uploadPhoto').mockImplementationOnce(async (uri) => {
      const path = await real(uri);
      await wishes.deleteWish(mock.db.wishes.at(-1)!.id);
      return path;
    });
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await act(() => result.current.save(PHOTO));

    expect(mock.db.photos).toEqual({});
    expect(result.current.state.status).toBe('failed');
  });

  it('removes no file once the session it was sent in is over', async () => {
    jest.spyOn(wishes, 'updateWish').mockImplementationOnce(async () => {
      setSessionUserId(null);
      setSessionUserId(PEOPLE.owner.id);
      throw new ApiError('not_allowed');
    });
    const remove = jest.spyOn(photos, 'deletePhoto');
    const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

    await act(() => result.current.save(PHOTO));

    expect(remove).not.toHaveBeenCalled();
  });

  it.each(['network', 'unknown'] as const)(
    'keeps the file for a retry when the last write fails with %s',
    async (code) => {
      jest.spyOn(wishes, 'updateWish').mockRejectedValueOnce(new ApiError(code));
      const { result } = await renderHook(() => useSaveNewWish(), { wrapper: AppProviders });

      await act(() => result.current.save(PHOTO));
      expect(result.current.state.status).toBe('failed');
      expect(Object.keys(mock.db.photos)).toHaveLength(1);
      await act(async () => void (await result.current.retry()));

      expect(result.current.state.status).toBe('saved');
      expect(mock.db.wishes.at(-1)!.image_path).toBe(Object.keys(mock.db.photos)[0]);
    },
  );

  // Every step is made as whoever is signed in, so none may start for someone else.
  const STEPS = ['the picker', 'the wish', 'its category', 'the photo', 'the upload'] as const;
  const PEOPLE_AFTER = [
    ['the next person', PEOPLE.contact.id],
    ['nobody', null],
    ['the same person, after signing out', PEOPLE.owner.id],
  ] as const;

  describe.each(PEOPLE_AFTER)('when %s is signed in', (_who, next) => {
    it.each(STEPS)('during %s, goes no further', async (during) => {
      // Out, and then in as `next`, as the app does it.
      const change = () => {
        setSessionUserId(null);
        setSessionUserId(next);
      };
      // Changes the person while `step` is running, after its own request has left.
      const changeDuring =
        <Args extends unknown[], T>(step: (typeof STEPS)[number], run: (...args: Args) => T) =>
        (...args: Args) => {
          const result = run(...args);
          if (step === during) change();
          return result;
        };
      const spies = [
        jest.spyOn(wishes, 'createWish'),
        jest.spyOn(listItems, 'addListItem'),
        jest.mocked(preparePhoto),
        jest.spyOn(photos, 'uploadPhoto'),
        jest.spyOn(wishes, 'updateWish'),
      ] as jest.Mock[];
      spies.forEach((spy, index) => {
        const real = spy.getMockImplementation()!;
        spy.mockImplementation(changeDuring(STEPS[index + 1], real));
      });
      const { result } = await renderHook(() => useSaveNewWish(christmas()), {
        wrapper: AppProviders,
      });
      if (during === 'the picker') change();

      await act(() => result.current.save(PHOTO));

      expect(spies.map((spy) => spy.mock.calls.length)).toEqual(
        spies.map((_spy, index) => (index < STEPS.indexOf(during) ? 1 : 0)),
      );
    });
  });
});
