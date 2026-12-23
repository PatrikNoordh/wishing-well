import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';

import { TOAST_DURATION_MS } from '@/lib/constants';

import { Toast } from './Toast';

describe('Toast', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(AccessibilityInfo, 'announceForAccessibility').mockClear();
  });
  afterEach(() => jest.useRealTimers());

  it('shows nothing without a message', async () => {
    await render(<Toast toast={null} onDismiss={jest.fn()} />);

    expect(screen.toJSON()).toBeNull();
  });

  it('tells screen readers what it says', async () => {
    await render(<Toast toast={{ message: 'Copied' }} onDismiss={jest.fn()} />);

    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledWith('Copied');
  });

  it('leaves after a while, also when its parent renders again', async () => {
    const onDismiss = jest.fn();
    const toast = { message: 'Copied' };
    await render(<Toast toast={toast} onDismiss={() => onDismiss()} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS / 2));

    await screen.rerender(<Toast toast={toast} onDismiss={() => onDismiss()} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS / 2));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('starts over when the same message is shown again', async () => {
    const onDismiss = jest.fn();
    await render(<Toast toast={{ message: 'Copied' }} onDismiss={onDismiss} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS - 1));

    await screen.rerender(<Toast toast={{ message: 'Copied' }} onDismiss={onDismiss} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS - 1));

    expect(onDismiss).not.toHaveBeenCalled();
    expect(AccessibilityInfo.announceForAccessibility).toHaveBeenCalledTimes(2);
  });

  it('leaves at once on a tap', async () => {
    const onDismiss = jest.fn();
    await render(<Toast toast={{ message: 'Copied' }} onDismiss={onDismiss} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Copied' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
