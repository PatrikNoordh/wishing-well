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

  it.each(['\u200B', '\u3164', '\u2800 \u2060', '\u00A0\uFEFF', '\u{E0041}', '\u202E\uFE0F'])(
    'takes a name that shows nothing as no name: %j',
    (name) => {
      expect(parseProfileForm({ ...anna, name })).toMatchObject({ errors: { name: 'required' } });
    },
  );

  it.each(['\u{1F469}\u200D\u{1F373}', '\u00C5sa', 'e\u0301', '\u674E'])(
    'takes the name %s as it is',
    (name) => {
      expect(parseProfileForm({ ...anna, name })).toMatchObject({ fields: { display_name: name } });
    },
  );

  // Late in the evening: a day worked out in UTC would be another one.
  it.each([
    ['25', '12', '2026', true],
    ['26', '12', '2026', false],
    ['29', '2', '2024', true],
    ['29', '2', '2026', false],
    ['29', '2', '', true],
  ])('takes %s/%s %s just before and after midnight: %s', (day, month, year, ok) => {
    for (const now of [new Date(2026, 11, 25, 23, 59), new Date(2026, 11, 25, 0, 0)]) {
      expect(parseProfileForm({ name: 'Anna', day, month, year }, now).ok).toBe(ok);
    }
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
