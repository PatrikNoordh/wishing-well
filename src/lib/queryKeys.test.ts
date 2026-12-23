import { queryKeys } from './queryKeys';

describe('queryKeys', () => {
  it('starts every key with who is signed in', () => {
    for (const [name, key] of Object.entries(queryKeys)) {
      expect([name, key('me', 'x').slice(0, 2)]).toEqual([name, ['user', 'me']]);
    }
  });

  it("keeps each owner's reservations under one prefix", () => {
    expect(queryKeys.reservations('me', 'them').slice(0, 3)).toEqual(
      queryKeys.allReservations('me'),
    );
  });
});
