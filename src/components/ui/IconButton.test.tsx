import { fireEvent, render, screen } from '@testing-library/react-native';
import Heart from 'lucide-react-native/icons/heart';
import { StyleSheet } from 'react-native';

import { spacing } from '@/theme/spacing';

import { IconButton } from './IconButton';

describe('IconButton', () => {
  it('is a named button that presses', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon={Heart} label="Favourite" onPress={onPress} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Favourite' }));

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('ignores a press while disabled', async () => {
    const onPress = jest.fn();
    await render(<IconButton icon={Heart} label="Favourite" onPress={onPress} disabled />);

    await fireEvent.press(screen.getByRole('button', { name: 'Favourite' }));

    expect(onPress).not.toHaveBeenCalled();
  });

  it('has a touch target of 48 dp both ways', async () => {
    await render(<IconButton icon={Heart} label="Favourite" onPress={jest.fn()} />);

    const style = StyleSheet.flatten(screen.getByRole('button').props.style);
    expect(style.minWidth).toBeGreaterThanOrEqual(spacing.space12);
    expect(style.minHeight).toBeGreaterThanOrEqual(spacing.space12);
  });
});
