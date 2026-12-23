import { writtenAt } from './chosenWishes';

describe('writtenAt', () => {
  // Undefined would be no condition at all: updateWish would write over anything.
  it('gives a time no wish is written at for a wish not made here', () => {
    expect(writtenAt('elsewhere')).toBe('');
  });
});
