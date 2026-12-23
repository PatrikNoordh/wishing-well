import { fireEvent, render, screen } from '@testing-library/react-native';
import { Text } from 'react-native';

import { i18n } from '@/lib/i18n';

import { Empty, ErrorState, Loading } from './States';

describe('States', () => {
  beforeAll(() => i18n.changeLanguage('en'));

  it.each(['cards', 'rows'] as const)('announces loading %s as busy', async (shape) => {
    await render(<Loading shape={shape} />);

    expect(screen.getByRole('progressbar', { name: 'Loading', busy: true })).toBeOnTheScreen();
  });

  it('shows the empty illustration, title and text, and runs the action', async () => {
    const onPress = jest.fn();
    await render(
      <Empty
        illustration={<Text>drawing</Text>}
        title="Your first wish"
        text="Snap it."
        action={{ label: 'Snap something', onPress }}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Snap something' }));

    expect(screen.getByRole('header', { name: 'Your first wish' })).toBeOnTheScreen();
    expect(screen.getByText('Snap it.')).toBeOnTheScreen();
    expect(screen.getByText('drawing', { includeHiddenElements: true })).toBeOnTheScreen();
    expect(onPress).toHaveBeenCalled();
  });

  it('has no button when there is no next step', async () => {
    await render(<Empty text="Nothing reserved yet." />);

    expect(screen.queryByRole('button')).toBeNull();
  });

  it('says what went wrong and retries', async () => {
    const onRetry = jest.fn();
    await render(<ErrorState text="Could not load the list." onRetry={onRetry} />);

    await fireEvent.press(screen.getByRole('button', { name: 'Try again' }));

    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('Could not load the list.');
    expect(alert.props.accessibilityLiveRegion).toBe('polite');
    expect(onRetry).toHaveBeenCalled();
  });
});
