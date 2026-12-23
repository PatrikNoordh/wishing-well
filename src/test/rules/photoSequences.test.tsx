// Every order of picking, failing, retrying, giving up and deleting that a seeded dice comes up
// with. After each: the wish points at a file that is there, what was said to be saved is on it,
// and no file is left over, but for the cases docs/data-safety.md § 4 names.
import { act, renderHook } from '@testing-library/react-native';

import { AppProviders } from '@/components/AppProviders';
import { usePhotoUploads } from '@/hooks/usePhotoUploads';
import { useUpload } from '@/hooks/useUpload';
import { useDeleteWish } from '@/hooks/useWishes';
import { ApiError } from '@/lib/api/errors';
import { PEOPLE } from '@/lib/api/mock/seed';
import { mock, resetMock } from '@/lib/api/mock/server';
import * as photos from '@/lib/api/photos';
import { setSessionUserId } from '@/lib/api/session';
import * as wishes from '@/lib/api/wishes';
import '@/lib/i18n';

jest.mock('@/lib/preparePhoto', () => ({
  preparePhoto: jest.fn(async ({ uri }: { uri: string }) => `${uri}-small`),
}));

// Run one again with PHOTO_SEED=<n>.
const ONLY = process.env.PHOTO_SEED;
const SEEDS = ONLY ? [Number(ONLY)] : Array.from({ length: 1500 }, (_, index) => index + 1);
const STEPS = 30;
const OLD = `${PEOPLE.owner.id}/old.jpg`;

/** mulberry32: the same seed gives the same sequence. */
function dice(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type Call = { name: string; go: (fault: 'none' | 'fail' | 'lost') => void };

const real = {
  uploadPhoto: photos.uploadPhoto,
  updateWish: wishes.updateWish,
  fetchWish: wishes.fetchWish,
};

/** Holds every call of the three until the dice lets it through, fails it or loses its answer. */
function holdCalls() {
  const waiting: Call[] = [];
  const hold =
    <Args extends unknown[], T>(name: string, run: (...args: Args) => Promise<T>) =>
    (...args: Args) =>
      new Promise<T>((resolve, reject) => {
        waiting.push({
          name,
          go: (fault) => {
            if (fault === 'fail') return reject(new ApiError('network'));
            run(...args).then(
              (value) => (fault === 'lost' ? reject(new ApiError('network')) : resolve(value)),
              reject,
            );
          },
        });
      });
  jest.spyOn(photos, 'uploadPhoto').mockImplementation(hold('upload', real.uploadPhoto));
  jest.spyOn(wishes, 'updateWish').mockImplementation(hold('write', real.updateWish));
  jest.spyOn(wishes, 'fetchWish').mockImplementation(hold('read', real.fetchWish));
  return waiting;
}

const flush = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 0)));

async function play(seed: number) {
  const random = dice(seed);
  const log: string[] = [];
  resetMock();
  mock.delayMs = 0;
  const waiting = holdCalls();
  const id = mock.db.wishes.find((w) => w.title === 'Sofa')!.id;
  const row = () => mock.db.wishes.find((w) => w.id === id);
  row()!.image_path = OLD;
  mock.db.photos[OLD] = 'old';

  const { result, unmount } = await renderHook(
    () => ({ photos: usePhotoUploads(), upload: useUpload(id), remove: useDeleteWish() }),
    { wrapper: AppProviders },
  );

  let picks = 0;
  let others = 0;
  let signedOut = false;
  let readFailed = false;
  // Another phone's file that this one wrote over, between its read and its write.
  const overwritten = new Set<string>();
  let lastOther: string | undefined;
  // Whether another phone has changed the photo since the upload was last seen as done.
  let changedSinceDone = false;

  const release = async (fault?: 'none') => {
    const [call] = waiting.splice(Math.floor(random() * waiting.length), 1);
    const roll = random();
    let outcome: 'none' | 'fail' | 'lost' = fault ?? 'none';
    if (!fault && roll < 0.2) outcome = 'fail';
    else if (!fault && roll < 0.4 && call.name !== 'read') outcome = 'lost';
    if (call.name === 'read' && outcome === 'fail') readFailed = true;
    log.push(`${call.name}:${outcome}`);
    const before = row()?.image_path;
    await act(async () => call.go(outcome));
    await flush();
    if (call.name === 'write' && before === lastOther && row()?.image_path !== before) {
      overwritten.add(lastOther!);
    }
  };
  const pick = async () => {
    picks += 1;
    log.push(`pick ${picks}`);
    changedSinceDone = false;
    const uri = `pick-${picks}`;
    await act(async () => result.current.photos.start(id, { uri }));
    await flush();
  };
  const drain = async (fault?: 'none') => {
    while (waiting.length) await release(fault);
  };

  const moves: [number, () => boolean, () => Promise<unknown>][] = [
    [30, () => waiting.length > 0, () => release()],
    [6, () => !!row() && !signedOut, pick],
    [
      6,
      () => result.current.upload?.status === 'failed' && !signedOut,
      async () => {
        const twice = random() < 0.3;
        log.push(twice ? 'retry twice' : 'retry');
        await act(async () => {
          result.current.photos.retry(id);
          if (twice) result.current.photos.retry(id);
        });
        await flush();
      },
    ],
    [
      3,
      () => result.current.upload?.status === 'failed' && !signedOut,
      async () => {
        log.push('discard');
        await act(async () => void result.current.photos.drop(id));
        await flush();
      },
    ],
    [
      1,
      () => !!row() && !signedOut,
      async () => {
        log.push('delete the wish');
        await act(async () => {
          await result.current.remove.mutateAsync(row()!);
          void result.current.photos.drop(id);
        });
        await flush();
      },
    ],
    [
      0.5,
      () => !!row(),
      async () => {
        log.push('deleted on another phone');
        delete mock.db.photos[row()!.image_path ?? ''];
        mock.db.wishes.splice(mock.db.wishes.indexOf(row()!), 1);
      },
    ],
    [
      1.5,
      () => !!row(),
      async () => {
        others += 1;
        log.push(`photo ${others} from another phone`);
        const path = `${PEOPLE.owner.id}/other-${others}.jpg`;
        mock.db.photos[path] = `other-${others}`;
        const old = row()!.image_path;
        row()!.image_path = path;
        if (old) delete mock.db.photos[old];
        lastOther = path;
        changedSinceDone = true;
      },
    ],
    [
      0.4,
      () => !signedOut,
      async () => {
        log.push('sign out');
        signedOut = true;
        await act(async () => setSessionUserId(null));
      },
    ],
  ];

  const check = (moment: string) => {
    const wrong = (what: string) =>
      new Error(`PHOTO_SEED=${seed}, ${moment}: ${what}\n  ${log.join('\n  ')}`);
    const path = row()?.image_path;
    if (path && !(path in mock.db.photos)) throw wrong('the wish points at a file that is gone');
    const { upload } = result.current;
    if (row() && upload?.status === 'done' && !changedSinceDone && path !== upload.path) {
      throw wrong('said to be saved, but not on the wish');
    }
    // A file that cannot be removed for sure stays: after a log out, or an unread row.
    const excused = signedOut || readFailed || upload?.status === 'failed';
    const left = Object.keys(mock.db.photos).filter((p) => p !== path && !overwritten.has(p));
    if (!excused && left.length) throw wrong(`files left over: ${left.join(', ')}`);
  };

  for (let step = 0; step < STEPS; step += 1) {
    const open = moves.filter(([, can]) => can());
    let at = random() * open.reduce((sum, [weight]) => sum + weight, 0);
    const move = open.find(([weight]) => (at -= weight) < 0);
    if (move) await move[2]();
    if (!waiting.length) check('on the way');
  }
  await drain();
  check('settled');

  // A last photo that nothing disturbs: every file kept for doubt goes with it.
  if (row() && !signedOut) {
    await pick();
    await drain('none');
    changedSinceDone = false;
    readFailed = false;
    check('after one more photo');
    if (result.current.upload?.status !== 'done') {
      throw new Error(`PHOTO_SEED=${seed}: the last photo was not saved\n  ${log.join('\n  ')}`);
    }
  }
  await unmount();
}

it('never loses the photo on a wish or leaves one behind, in any order', async () => {
  for (const seed of SEEDS) {
    await play(seed);
    jest.restoreAllMocks();
  }
}, 180_000);
