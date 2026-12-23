import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import '@/lib/i18n';
import { lightColors } from '@/theme/colors';
import { spacing } from '@/theme/spacing';

import { Button } from './Button';

const press = () => fireEvent.press(screen.getByRole('button', { name: 'Send code' }));

describe('Button', () => {
  it('is a button with its label as its name, and presses', async () => {
    const onPress = jest.fn();
    await render(<Button label="Send code" onPress={onPress} />);

    await press();

    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it.each(['loading', 'disabled'] as const)('ignores a press while %s', async (state) => {
    const onPress = jest.fn();
    await render(<Button label="Send code" onPress={onPress} {...{ [state]: true }} />);

    await press();

    expect(onPress).not.toHaveBeenCalled();
  });

  it('tells screen readers that it is busy while loading', async () => {
    await render(<Button label="Send code" onPress={jest.fn()} loading />);

    expect(screen.getByRole('button', { name: 'Send code', busy: true })).toBeDisabled();
  });

  it.each([
    ['primary', lightColors.accent],
    ['secondary', lightColors.surface],
    ['destructive', lightColors.dangerBg],
    ['ghost', undefined],
  ] as const)('fills the %s variant from the theme', async (variant, fill) => {
    await render(<Button label="Send code" onPress={jest.fn()} variant={variant} />);

    const face = screen.getByTestId('button-face');
    expect(StyleSheet.flatten(face.props.style).backgroundColor).toBe(fill);
  });

  it.each(['default', 'small'] as const)('has a %s touch target of 48 dp', async (size) => {
    await render(<Button label="Send code" onPress={jest.fn()} size={size} />);

    const { style } = screen.getByRole('button').props;
    expect(StyleSheet.flatten(style).minHeight).toBeGreaterThanOrEqual(spacing.space12);
  });
});
