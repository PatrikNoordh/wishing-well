// Two things the screens cannot be made to do: press "Try again" twice before anything is drawn,
// and give up on a photo while its row is being written.
import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { ApiError } from '@/lib/api/errors';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import * as wishes from '@/lib/api/wishes';
import '@/lib/i18n';

import { holdNextRead } from '../helpers/slowReads';

jest.mock('@/lib/preparePhoto', () => ({
  preparePhoto: jest.fn(async () => 'file:///small.jpg'),
}));

const PHOTO = { uri: 'file:///camera.jpg' };
const sofa = () => mock.db.wishes.find((w) => w.title === 'Sofa')!;
const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));
const mountUploads = () => renderHook(() => usePhotoUploads(), { wrapper: AppProviders });

beforeEach(() => {
  resetMock();
  mock.delayMs = 0;
});
afterEach(() => jest.restoreAllMocks());

it('sends a photo once when "Try again" is pressed twice', async () => {
  const upload = jest.spyOn(photos, 'uploadPhoto').mockRejectedValueOnce(new ApiError('network'));
  const { result } = await mountUploads();
  await act(async () => result.current.start(sofa().id, PHOTO));
  await flush();

  await act(async () => {
    result.current.retry(sofa().id);
    result.current.retry(sofa().id);
  });
  await flush();

  expect(upload).toHaveBeenCalledTimes(2);
  expect(Object.keys(mock.db.photos)).toEqual([sofa().image_path]);
});

it('keeps a photo that is being written while it is given up', async () => {
  const write = holdNextRead(wishes, 'updateWish');
  const { result } = await mountUploads();
  await act(async () => result.current.start(sofa().id, PHOTO));
  await flush();

  await act(async () => void result.current.drop(sofa().id));
  await flush();
  await act(async () => write.arrive());
  await flush();

  expect(mock.db.photos[sofa().image_path!]).toBe('file:///small.jpg');
});
