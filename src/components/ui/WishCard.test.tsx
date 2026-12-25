import { fireEvent, render, screen } from '@testing-library/react-native';
import Users from 'lucide-react-native/icons/users';

import { Button } from './Button';
import { WishCard } from './WishCard';

const label = { icon: Users, text: 'Bo', accessibilityLabel: 'Who can see this: Bo' };

describe('WishCard', () => {
  it('is one button that says title, price, shop and who sees it', async () => {
    const onPress = jest.fn();
    await render(
      <WishCard title="Lamp" price="549 kr" shop="Shop" label={label} onPress={onPress} />,
    );

    await fireEvent.press(
      screen.getByRole('button', { name: 'Lamp, 549 kr, Shop, Who can see this: Bo' }),
    );

    expect(onPress).toHaveBeenCalled();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });

  it('keeps the glass label from being read a second time on its own', async () => {
    await render(<WishCard title="Lamp" label={label} onPress={() => {}} />);

    expect(screen.queryByLabelText('Who can see this: Bo')).toBeNull();
    expect(
      screen.getByLabelText('Who can see this: Bo', { includeHiddenElements: true }),
    ).toBeOnTheScreen();
  });

  it('leaves no gap for a missing price, shop or label', async () => {
    await render(<WishCard title="Lamp" onPress={() => {}} />);

    expect(screen.getByRole('button', { name: 'Lamp' })).toBeOnTheScreen();
  });

  it('keeps the footer beside the button, not inside it', async () => {
    const onPress = jest.fn();
    const onFooter = jest.fn();
    await render(
      <WishCard
        title="Lamp"
        onPress={onPress}
        footer={<Button label="Take it" onPress={onFooter} />}
      />,
    );

    await fireEvent.press(screen.getByRole('button', { name: 'Take it' }));
    await fireEvent.press(screen.getByRole('button', { name: 'Lamp' }));

    expect(onFooter).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
