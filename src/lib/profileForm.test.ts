import {
  changedProfileFields,
  hasEmailAddress,
  parseProfileForm,
  profileFormOf,
} from './profileForm';

const anna = { name: 'Anna', day: '14', month: '3', year: '1992' };

describe('the profile form', () => {
  it.each([
    ['anna@example.com', true],
    ['josé@café.example', true],
    ['Anna <anna@example.com>', true],
    ['Anna', false],
    ['Anna @ home', false],
    ['@anna', false],
  ])('sees whether %s has an email address in it', (name, expected) => {
    expect(hasEmailAddress(name)).toBe(expected);
  });

  it.each([
    ['1992-03-14', anna],
    ['1904-02-29', { name: 'Anna', day: '29', month: '2', year: '' }],
    [null, { name: 'Anna', day: '', month: '', year: '' }],
  ])('fills the fields from the birthday %s', (birthday, form) => {
    expect(profileFormOf({ display_name: 'Anna', birthday })).toEqual(form);
  });

  it('says what is wrong with each part', () => {
    expect(parseProfileForm({ name: ' ', day: '31', month: '4', year: '' })).toEqual({
      ok: false,
      errors: { name: 'required', birthday: 'date' },
    });
    expect(parseProfileForm({ ...anna, name: 'a@b.se', year: '1800' })).toEqual({
      ok: false,
      errors: { name: 'email', birthday: 'year' },
    });
  });

  it.each([
    ['nothing', anna, {}],
    ['only spaces and zeroes', { ...anna, name: ' Anna ', month: '03' }, {}],
    ['the name', { ...anna, name: 'Ann' }, { display_name: 'Ann' }],
    ['the year taken away', { ...anna, year: '' }, { birthday: '1904-03-14' }],
    ['the birthday emptied', { ...anna, day: '', month: '', year: '' }, { birthday: null }],
  ])('writes what was changed: %s', (_, typed, changes) => {
    const result = parseProfileForm(typed);

    expect(result.ok && changedProfileFields(anna, result.fields)).toEqual(changes);
  });
});
