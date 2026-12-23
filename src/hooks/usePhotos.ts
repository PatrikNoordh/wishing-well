import { useMutation, useQuery } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { deletePhoto, fetchPhotoUrl, uploadPhoto } from '@/lib/api/photos';
import { queryKeys } from '@/lib/queryKeys';

/** Where to show a wish's photo from. Pass the wish's `image_path`, which may be null. */
export function usePhotoUrl(path: string | null) {
  const { userId } = useAuth();
  return useQuery({
    queryKey: queryKeys.photoUrl(userId, path ?? ''),
    queryFn: () => fetchPhotoUrl(path ?? ''),
    enabled: path !== null,
  });
}

export function useUploadPhoto() {
  return useMutation({
    mutationFn: ({ uri, path }: { uri: string; path: string }) => uploadPhoto(uri, path),
  });
}

export function useDeletePhoto() {
  return useMutation({ mutationFn: (path: string) => deletePhoto(path) });
}
