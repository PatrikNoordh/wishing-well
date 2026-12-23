import { daysUntilBirthday, hasBirthYear, parseBirthday } from './birthday';

const on = (year: number, month: number, day: number) => new Date(year, month - 1, day, 23, 30);

describe('daysUntilBirthday', () => {
  it.each([
    ['today', '1990-03-14', on(2026, 3, 14), 0],
    ['tomorrow', '1990-03-14', on(2026, 3, 13), 1],
    ['next year, the day after it', '1990-03-14', on(2026, 3, 15), 364],
    ['over new year', '1990-01-03', on(2026, 12, 23), 11],
    ['29 February in a leap year', '1992-02-29', on(2028, 2, 28), 1],
    ['29 February as 1 March otherwise', '1992-02-29', on(2027, 2, 28), 1],
  ])('counts %s', (_name, birthday, today, days) => {
    expect(daysUntilBirthday(birthday, today)).toBe(days);
  });
});

describe('a typed birthday', () => {
  const today = new Date(2026, 11, 23);

  it.each([
    ['', '', '', null],
    [' ', ' ', ' ', null],
    ['14', '3', '1992', '1992-03-14'],
    ['4', '03', '', '1904-03-04'],
    ['29', '2', '', '1904-02-29'],
    ['29', '2', '2000', '2000-02-29'],
    ['23', '12', '2026', '2026-12-23'],
  ])('%j/%j %j is %j', (day, month, year, birthday) => {
    expect(parseBirthday(day, month, year, today)).toBe(birthday);
  });

  it.each([
    ['1', '', ''],
    ['', '1', ''],
    ['', '', '1990'],
    ['0', '1', ''],
    ['1', '0', ''],
    ['1', '13', ''],
    ['31', '4', ''],
    ['29', '2', '1991'],
    ['1', '1', '90'],
    ['1', '1', '1904'],
    ['1', '1', '2027'],
    ['24', '12', '2026'],
    ['a', '1', ''],
    ['1.5', '1', ''],
    // Each of these is a number to JavaScript.
    ['0x1', '1', ''],
    ['1', '0x1', ''],
    ['1', '1', '2e3'],
  ])('%j/%j %j is not one', (day, month, year) => {
    expect(parseBirthday(day, month, year, today)).toBeUndefined();
  });

  it('knows whether a year was given', () => {
    expect(hasBirthYear('1904-03-04')).toBe(false);
    expect(hasBirthYear('1992-03-14')).toBe(true);
  });
});
