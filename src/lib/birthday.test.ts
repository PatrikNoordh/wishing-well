import { daysUntilBirthday } from './birthday';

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
