import { categoryNameProblem } from './categoryName';

const lists = [
  { id: 'main', title: null },
  { id: 'xmas', title: 'Christmas' },
  { id: 'cafe', title: 'Café' },
];

describe('a category name', () => {
  it.each(['', '   '])('has to be written: %j', (typed) => {
    expect(categoryNameProblem(typed, lists, 'All')).toBe('required');
  });

  it.each(['Christmas', ' christmas ', 'CHRISTMAS', 'Cafe\u0301', 'all'])(
    'cannot be one that is there: %j',
    (typed) => {
      expect(categoryNameProblem(typed, lists, 'All')).toBe('taken');
    },
  );

  it('can be any other, also its own in other letters', () => {
    expect(categoryNameProblem('Kitchen', lists, 'All')).toBeUndefined();
    expect(categoryNameProblem('CHRISTMAS', lists, 'All', 'xmas')).toBeUndefined();
  });
});
