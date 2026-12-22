import { ImageManipulator, type ImageManipulatorContext } from 'expo-image-manipulator';

import { IMAGE_MAX_EDGE_PX } from './constants';
import { preparePhoto } from './preparePhoto';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

const saveAsync = jest.fn(async () => ({ uri: 'file:///small.jpg' }));
const resize = jest.fn();
const context = { resize, renderAsync: async () => ({ saveAsync }) };

describe('preparePhoto', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest
      .mocked(ImageManipulator.manipulate)
      .mockReturnValue(context as unknown as ImageManipulatorContext);
  });

  it.each([
    [4000, 3000, { width: IMAGE_MAX_EDGE_PX }],
    [3000, 4000, { height: IMAGE_MAX_EDGE_PX }],
  ])('shrinks the longest edge of a %i x %i photo', async (width, height, size) => {
    await preparePhoto({ uri: 'file:///big.jpg', width, height });

    expect(resize).toHaveBeenCalledWith(size);
  });

  it('writes a new JPEG also when the photo is small enough, to drop its EXIF', async () => {
    const uri = await preparePhoto({ uri: 'file:///tiny.jpg', width: 800, height: 600 });

    expect(resize).not.toHaveBeenCalled();
    expect(saveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.8 });
    expect(uri).toBe('file:///small.jpg');
  });
});
