import { categoryNameProblem } from './categoryName';

// As "All" is shown in two languages; the second stands in for the other one.
const MAIN = ['All', 'Everything'];
const lists = [
  { id: 'main', title: null },
  { id: 'xmas', title: 'Christmas' },
  { id: 'cafe', title: 'Café' },
];

describe('a category name', () => {
  it.each(['', '   '])('has to be written: %j', (typed) => {
    expect(categoryNameProblem(typed, lists, MAIN)).toBe('required');
  });

  it.each(['Christmas', ' christmas ', 'CHRISTMAS', 'Cafe\u0301', 'all', 'EVERYTHING'])(
    'cannot be one that is there: %j',
    (typed) => {
      expect(categoryNameProblem(typed, lists, MAIN)).toBe('taken');
    },
  );

  it('can be any other, also its own in other letters', () => {
    expect(categoryNameProblem('Kitchen', lists, MAIN)).toBeUndefined();
    expect(categoryNameProblem('CHRISTMAS', lists, MAIN, 'xmas')).toBeUndefined();
  });
});
