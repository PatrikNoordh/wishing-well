import { fireEvent, render, screen } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

import { i18n } from '@/lib/i18n';
import { spacing } from '@/theme/spacing';

import { TextField } from './TextField';

const onChangeText = jest.fn();

describe('TextField', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it('is named by its visible label and reports what is typed', async () => {
    await render(<TextField label="Title" value="" onChangeText={onChangeText} />);

    await fireEvent.changeText(screen.getByLabelText('Title'), 'Lamp');

    expect(screen.getByText('Title')).toBeOnTheScreen();
    expect(onChangeText).toHaveBeenCalledWith('Lamp');
  });

  it('shows the error instead of the hint, and reads it with the field', async () => {
    await render(
      <TextField
        label="Title"
        value=""
        onChangeText={onChangeText}
        hint="Short"
        error="Required"
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Required');
    expect(screen.queryByText('Short')).toBeNull();
    expect(screen.getByLabelText('Title').props.accessibilityHint).toBe('Required');
  });

  it('shows the hint when there is no error', async () => {
    await render(<TextField label="Title" value="" onChangeText={onChangeText} hint="Short" />);

    expect(screen.getByText('Short')).toBeOnTheScreen();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('counts characters against the limit and stops at it', async () => {
    await render(
      <TextField label="Title" value="Lamp" onChangeText={onChangeText} maxLength={120} />,
    );

    expect(screen.getByText('4/120')).toBeOnTheScreen();
    expect(screen.getByLabelText('4 of 120 characters')).toBeOnTheScreen();
    expect(screen.getByLabelText('Title').props.maxLength).toBe(120);
  });

  it('has no count without a limit', async () => {
    await render(<TextField label="Title" value="Lamp" onChangeText={onChangeText} />);

    expect(screen.queryByText(/4\//)).toBeNull();
  });

  it('grows with the text instead of clipping it', async () => {
    await render(<TextField label="Title" value="" onChangeText={onChangeText} />);

    const style = StyleSheet.flatten(screen.getByLabelText('Title').props.style);
    expect(style.minHeight).toBeGreaterThanOrEqual(spacing.space12);
    expect(style.height).toBeUndefined();
  });
});
