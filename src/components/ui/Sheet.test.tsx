import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { SWIPE_CLOSE_DISTANCE } from '@/lib/constants';
import { i18n } from '@/lib/i18n';

import { Sheet } from './Sheet';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 640 },
  insets: { top: 24, left: 0, right: 0, bottom: 48 },
};

const onClose = jest.fn();

// What the responder system sends for one finger that moved `dy` down from the start.
function touch(dy: number, time: number) {
  return {
    nativeEvent: { touches: [] },
    touchHistory: {
      numberActiveTouches: 1,
      indexOfSingleActiveTouch: 0,
      mostRecentTimeStamp: time,
      touchBank: [
        {
          touchActive: true,
          startPageX: 0,
          startPageY: 0,
          startTimeStamp: 1,
          currentPageX: 0,
          currentPageY: dy,
          currentTimeStamp: time,
          previousPageX: 0,
          previousPageY: 0,
          previousTimeStamp: 1,
        },
      ],
    },
  };
}

async function swipe(dy: number) {
  const top = screen.getByTestId('sheet-top');
  await fireEvent(top, 'responderGrant', touch(0, 1));
  await fireEvent(top, 'responderMove', touch(dy, 2));
  await fireEvent(top, 'responderRelease', touch(dy, 3));
}

describe('Sheet', () => {
  beforeAll(() => i18n.changeLanguage('en'));
  beforeEach(async () => {
    onClose.mockClear();
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <Sheet visible title="Share" onClose={onClose}>
          <Text>content</Text>
        </Sheet>
      </SafeAreaProvider>,
    );
  });

  it('closes with a tap outside it', async () => {
    await fireEvent.press(screen.getByRole('button', { name: 'Close' }));

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes with a swipe down on its top', async () => {
    await swipe(SWIPE_CLOSE_DISTANCE + 1);

    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('stays open after a short drag or a swipe up', async () => {
    await swipe(SWIPE_CLOSE_DISTANCE);
    await swipe(-SWIPE_CLOSE_DISTANCE * 2);

    expect(onClose).not.toHaveBeenCalled();
  });
});
