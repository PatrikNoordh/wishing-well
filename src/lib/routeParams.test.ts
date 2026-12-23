import { categoryParams, wishParams } from './routeParams';

const ID = '00000000-0000-4000-8000-000000000001';

describe('route params', () => {
  it('takes an id', () => {
    expect(categoryParams.parse({ category: ID })).toEqual({ category: ID });
    expect(wishParams.parse({ id: ID })).toEqual({ id: ID });
  });

  it.each(['junk', '', '../etc', [ID, ID]])('counts %j as not there', (value) => {
    expect(categoryParams.parse({ category: value }).category).toBeUndefined();
    expect(wishParams.parse({ id: value }).id).toBeUndefined();
  });
});
