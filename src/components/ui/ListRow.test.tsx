import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { spacing } from '@/theme/spacing';

import { Chip } from './Chip';
import { ListRow } from './ListRow';

describe('ListRow', () => {
  it('is a checkbox when it can be checked', async () => {
    const onPress = jest.fn();
    await render(<ListRow title="Bo" checked={false} onPress={onPress} />);

    await fireEvent.press(screen.getByRole('checkbox', { name: 'Bo', checked: false }));

    expect(onPress).toHaveBeenCalled();
  });

  it('cannot be a checkbox without an action', () => {
    // @ts-expect-error: tsc fails here if `checked` is allowed without `onPress`.
    expect(<ListRow title="Bo" checked />).toBeTruthy();
  });

  it('reads the subtitle with the title', async () => {
    await render(<ListRow title="Bo" subtitle="Birthday in 12 days" onPress={jest.fn()} />);

    expect(screen.getByRole('button', { name: 'Bo, Birthday in 12 days' })).toBeOnTheScreen();
  });

  it('is not a control without an action', async () => {
    await render(<ListRow title="Bo" />);

    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Chip', () => {
  it('says whether it is selected and takes a long press', async () => {
    const onLongPress = jest.fn();
    await render(<Chip label="Christmas" selected onPress={jest.fn()} onLongPress={onLongPress} />);

    const chip = screen.getByRole('button', { name: 'Christmas', selected: true });
    await fireEvent(chip, 'longPress');

    expect(onLongPress).toHaveBeenCalled();
    expect(StyleSheet.flatten(chip.props.style).minHeight).toBeGreaterThanOrEqual(spacing.space12);
  });
});
