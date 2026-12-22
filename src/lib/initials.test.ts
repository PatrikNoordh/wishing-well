import { initials } from './initials';

describe('initials', () => {
  it.each([
    ['Mum', 'M'],
    ['anna berg', 'AB'],
    ['  Cleo   Maria  Dahl ', 'CD'],
    ['𝒜lex', '𝒜'],
    ['', ''],
    ['   ', ''],
  ])('%j gives %j', (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
