import { createContext, useContext, useState, type PropsWithChildren } from 'react';

import type { Photo } from '@/lib/preparePhoto';

/** A new photo on its way to a wish. */
export type Upload = {
  photo: Photo;
  // Where the file goes in Storage. No two uploads share one, so it also tells them apart.
  path: string;
  status: 'uploading' | 'failed' | 'done';
  error?: unknown;
  // Filled in on the way, so that a retry goes on from there.
  prepared?: string;
  // The wish's photo when this one set out. Another one by the end is newer, and stays.
  base?: string | null;
  // Whether the screen that started it is still in front, and so about to show how it goes.
  inSight?: () => boolean;
};

function createStore() {
  const uploads = new Map<string, Upload>();
  const files = new Map<string, Set<string>>();
  const writes = new Map<string, Promise<unknown>>();
  const watchers = new Map<string, number>();
  const listeners = new Set<() => void>();
  const changed = () => listeners.forEach((listener) => listener());

  return {
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    get: (wishId: string) => uploads.get(wishId),
    set: (wishId: string, upload: Upload) => {
      uploads.set(wishId, upload);
      changed();
    },
    remove: (wishId: string) => {
      uploads.delete(wishId);
      changed();
    },
    /** The files of a wish that may have to be removed: sent for it, or replaced. */
    files: (wishId: string) => {
      const known = files.get(wishId) ?? new Set<string>();
      files.set(wishId, known);
      return known;
    },
    /** Resolves when no photo is being written to the wish's row. */
    written: (wishId: string) => writes.get(wishId) ?? Promise.resolve(),
    write: <T,>(wishId: string, write: Promise<T>) => {
      writes.set(
        wishId,
        write.catch(() => {}),
      );
      return write;
    },
    /** A screen that shows how the upload goes is in front, until the answer is called. */
    watch: (wishId: string) => {
      watchers.set(wishId, (watchers.get(wishId) ?? 0) + 1);
      return () => void watchers.set(wishId, (watchers.get(wishId) ?? 1) - 1);
    },
    watched: (wishId: string) => (watchers.get(wishId) ?? 0) > 0,
  };
}

export type UploadStore = ReturnType<typeof createStore>;

const PhotoUploadsContext = createContext<UploadStore | null>(null);

// Above the screens, so an upload goes on when its screen is left. It lies inside AuthProvider,
// so the next person starts with none.
export function PhotoUploadsProvider({ children }: PropsWithChildren) {
  const [store] = useState(createStore);
  return <PhotoUploadsContext value={store}>{children}</PhotoUploadsContext>;
}

export function useUploadStore() {
  const store = useContext(PhotoUploadsContext);
  if (!store) throw new Error('useUploadStore needs a PhotoUploadsProvider');
  return store;
}
