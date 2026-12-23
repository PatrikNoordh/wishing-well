import { toggled, choiceOf, ownChoice, shareWrites, standsOn } from './sharing';

describe('choiceOf', () => {
  it.each([
    ['private', 'onlyMe'],
    ['contacts', 'contacts'],
    ['people', 'people'],
    ['link', 'link'],
    // No screen offers "public". It reaches at least as far as a link.
    ['public', 'link'],
  ] as const)('shows a list shared as %s as %s', (share, choice) => {
    expect(choiceOf(share)).toBe(choice);
  });
});

describe('shareWrites', () => {
  const now = (
    share: 'private' | 'contacts' | 'people' | 'link' | 'public',
    chosen: string[] = [],
  ) => ({
    share,
    chosen,
  });

  it('takes out, then adds, then switches', () => {
    expect(shareWrites(now('contacts', ['bo']), 'people', ['cleo'])).toEqual([
      { kind: 'remove', personId: 'bo' },
      { kind: 'add', personId: 'cleo' },
      { kind: 'share', share: 'people' },
    ]);
  });

  it('writes the choice also for a list already shared with chosen people', () => {
    expect(shareWrites(now('people', ['bo', 'cleo']), 'people', ['cleo'])).toEqual([
      { kind: 'remove', personId: 'bo' },
      { kind: 'share', share: 'people' },
    ]);
  });

  it.each([
    ['onlyMe', 'private'],
    ['contacts', 'contacts'],
  ] as const)('writes one thing for %s, and leaves the old choices', (choice, share) => {
    expect(shareWrites(now('people', ['bo']), choice, [])).toEqual([{ kind: 'share', share }]);
  });

  it('writes nothing for what is already so', () => {
    expect(shareWrites(now('private'), 'onlyMe', [])).toEqual([]);
    expect(shareWrites(now('people', ['bo']), 'people', ['bo'])).toEqual([]);
  });

  it('switches to a link in one write, whoever was chosen', () => {
    expect(shareWrites(now('people', ['bo']), 'link', [])).toEqual([
      { kind: 'share', share: 'link' },
    ]);
  });

  it('writes nothing to a list that has its link, so the link stays', () => {
    expect(shareWrites(now('link'), 'link', [])).toEqual([]);
    expect(shareWrites(now('public'), 'link', [])).toEqual([]);
  });
});

describe('toggled', () => {
  const none = new Map<string, boolean>();

  it('holds a tap, and forgets a box tapped back to what is read', () => {
    const tapped = toggled(none, 'bo', false);
    expect([...tapped]).toEqual([['bo', true]]);
    expect([...toggled(tapped, 'bo', false)]).toEqual([]);
  });

  it('turns the box over also when the read has caught up with the earlier tap', () => {
    const unticked = toggled(none, 'bo', true);
    expect([...toggled(unticked, 'bo', false)]).toEqual([['bo', true]]);
  });
});

describe('ownChoice', () => {
  it('tells chosen people apart, not their order, and ignores them under another choice', () => {
    expect(ownChoice('people', ['cleo', 'bo'])).toBe(ownChoice('people', ['bo', 'cleo']));
    expect(ownChoice('people', ['bo'])).not.toBe(ownChoice('people', ['cleo']));
    expect(ownChoice('contacts', ['bo'])).toBe(ownChoice('contacts', []));
  });
});

describe('standsOn', () => {
  const people = (...ids: string[]) => ownChoice('people', ids);

  it.each([
    ['what the sheet showed', 'lists', 'lists', 'only_me', true],
    ['what is asked for already', 'only_me', 'lists', 'only_me', true],
    ['a third choice', 'lists', 'only_me', 'contacts', false],
    [
      'half way between two sets of people',
      people('bo'),
      people('bo', 'cleo'),
      people('bo', 'dan'),
      true,
    ],
    ['someone neither shown nor asked for', people('bo', 'eve'), people('bo'), people('bo'), false],
    [
      'someone taken out whom both kept',
      people('cleo'),
      people('bo', 'cleo'),
      people('bo', 'dan'),
      false,
    ],
    ['nobody left of people both kept', people(), people('bo'), people('bo', 'cleo'), false],
    [
      'chosen people in place of another choice',
      people('bo'),
      'only_me',
      people('bo', 'cleo'),
      false,
    ],
  ])('%s: now %s, shown %s, asked %s', (_name, now, seen, asked, stands) => {
    expect(standsOn(now, seen, asked)).toBe(stands);
  });
});
