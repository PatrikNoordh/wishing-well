import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { useSaveNewWish } from '@/hooks/useSaveNewWish';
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
