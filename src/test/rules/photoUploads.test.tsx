// What the screens cannot be made to do, or would not show: two presses before anything is drawn,
// giving up while the row is being written, and what happens between two steps of an upload.
import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { useUpload } from '@/hooks/useUpload';
import { useWishPhoto } from '@/hooks/useWishPhoto';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { setSessionUserId } from '@/lib/api/session';
import * as wishes from '@/lib/api/wishes';
import '@/lib/i18n';
import { preparePhoto } from '@/lib/preparePhoto';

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

it('does not send a photo that was replaced while it was made smaller', async () => {
  let finish = () => {};
  jest
    .mocked(preparePhoto)
    .mockImplementationOnce(
      () => new Promise((resolve) => (finish = () => resolve('file:///first.jpg'))),
    );
  const upload = jest.spyOn(photos, 'uploadPhoto');
  const { result } = await mountUploads();
  await act(async () => result.current.start(sofa().id, PHOTO));
  await flush();

  await act(async () => result.current.start(sofa().id, PHOTO));
  await act(async () => finish());
  await flush();

  expect(upload.mock.calls.map(([uri]) => uri)).toEqual(['file:///small.jpg']);
});

it('says nothing about an upload once the person has logged out', async () => {
  const upload = holdNextRead(photos, 'uploadPhoto');
  const { result } = await renderHook(
    () => ({ photos: usePhotoUploads(), upload: useUpload(sofa().id) }),
    { wrapper: AppProviders },
  );
  await act(async () => result.current.photos.start(sofa().id, PHOTO));
  await flush();
  const update = jest.spyOn(wishes, 'updateWish');

  await act(async () => setSessionUserId(null));
  await act(async () => upload.arrive());
  await flush();

  expect(update).not.toHaveBeenCalled();
  expect(sofa().image_path).toBeNull();
});

it('shows the photo saved on another phone rather than the one sent from this one', async () => {
  const other = `${PEOPLE.owner.id}/other.jpg`;
  const { result, rerender } = await renderHook(
    (path: string | null) => ({
      photos: usePhotoUploads(),
      shown: useWishPhoto({ id: sofa().id, image_path: path }),
    }),
    { wrapper: AppProviders, initialProps: null },
  );
  await act(async () => result.current.photos.start(sofa().id, PHOTO));
  await flush();
  await rerender(sofa().image_path);
  expect(result.current.shown.uri).toBe(PHOTO.uri);

  mock.db.photos[other] = 'file:///other.jpg';
  sofa().image_path = other;
  await rerender(other);
  await flush();

  expect(result.current.shown.uri).toBe('file:///other.jpg');
});
