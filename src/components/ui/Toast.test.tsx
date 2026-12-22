import { act, fireEvent, render, screen } from '@testing-library/react-native';

import { TOAST_DURATION_MS } from '@/lib/constants';

import { Toast } from './Toast';

describe('Toast', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows nothing without a message', async () => {
    await render(<Toast message={null} onDismiss={jest.fn()} />);

    expect(screen.toJSON()).toBeNull();
  });

  it('leaves after a while, also when its parent renders again', async () => {
    const onDismiss = jest.fn();
    await render(<Toast message="Copied" onDismiss={() => onDismiss()} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS / 2));

    await screen.rerender(<Toast message="Copied" onDismiss={() => onDismiss()} />);
    await act(() => jest.advanceTimersByTime(TOAST_DURATION_MS / 2));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });

  it('leaves at once on a tap', async () => {
    const onDismiss = jest.fn();
    await render(<Toast message="Copied" onDismiss={onDismiss} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Copied' }));

    expect(onDismiss).toHaveBeenCalledTimes(1);
  });
});
