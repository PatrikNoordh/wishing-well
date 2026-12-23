import { toggled, choiceOf, shareWrites } from './sharing';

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
  const now = (share: 'private' | 'contacts' | 'people' | 'link', chosen: string[] = []) => ({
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

  it('switches nothing for a list already shared with chosen people', () => {
    expect(shareWrites(now('people', ['bo', 'cleo']), 'people', ['cleo'])).toEqual([
      { kind: 'remove', personId: 'bo' },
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

  it('never writes a link', () => {
    expect(shareWrites(now('link'), 'link', [])).toEqual([]);
    expect(shareWrites(now('private'), 'link', [])).toEqual([]);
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
