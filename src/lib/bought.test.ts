import Storage from 'expo-sqlite/kv-store';

import { saveBought } from './bought';
import { BOUGHT_MARKS_MAX } from './constants';

beforeEach(() => Storage.clearSync());

describe('the limit on "Bought" marks', () => {
  it('holds also when every mark is of a reservation on the list, the oldest going', () => {
    const rows = Array.from({ length: BOUGHT_MARKS_MAX + 1 }, (_, i) => ({
      wish_id: `wish-${i}`,
      reserved_by: 'me',
      created_at: 'then',
    }));

    rows.forEach((row) => saveBought('me', row, rows));

    const marks = JSON.parse(Storage.getItemSync('bought:me')!);
    expect(marks).toHaveLength(BOUGHT_MARKS_MAX);
    expect(marks[0].wish).toBe('wish-1');
    expect(marks.at(-1).wish).toBe(`wish-${BOUGHT_MARKS_MAX}`);
  });
});
