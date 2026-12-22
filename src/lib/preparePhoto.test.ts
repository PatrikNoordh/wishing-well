import { ImageManipulator, type ImageManipulatorContext } from 'expo-image-manipulator';

import { preparePhoto } from './preparePhoto';

jest.mock('expo-image-manipulator', () => ({
  ImageManipulator: { manipulate: jest.fn() },
  SaveFormat: { JPEG: 'jpeg' },
}));

const saveAsync = jest.fn(async () => ({ uri: 'file:///small.jpg' }));
const context = { renderAsync: async () => ({ saveAsync }) };

describe('preparePhoto', () => {
  it('writes a new JPEG no larger than the limit, which drops the EXIF', async () => {
    jest
      .mocked(ImageManipulator.manipulate)
      .mockReturnValue(context as unknown as ImageManipulatorContext);

    const uri = await preparePhoto({ uri: 'file:///camera.jpg' });

    expect(ImageManipulator.manipulate).toHaveBeenCalledWith('file:///camera.jpg', {
      maxWidth: 1600,
      maxHeight: 1600,
    });
    expect(saveAsync).toHaveBeenCalledWith({ format: 'jpeg', compress: 0.8 });
    expect(uri).toBe('file:///small.jpg');
  });
});
