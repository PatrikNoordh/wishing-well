import Storage from 'expo-sqlite/kv-store';

import { keepCameraTarget, readCameraTarget } from './cameraTarget';

const WISH = '00000000-0000-4000-8000-000000000001';

describe('what a photo was picked for', () => {
  it('is remembered, and forgotten', () => {
    keepCameraTarget({ userId: 'me', wishId: WISH });
    expect(readCameraTarget()).toEqual({ userId: 'me', wishId: WISH });

    keepCameraTarget(null);
    expect(readCameraTarget()).toBeNull();
  });

  it.each(['not json', '{}', '{"userId":"me","wishId":"../developer"}'])(
    'is nothing when the phone holds %s',
    (stored) => {
      Storage.setItemSync('cameraTarget', stored);

      expect(readCameraTarget()).toBeNull();
    },
  );
});
