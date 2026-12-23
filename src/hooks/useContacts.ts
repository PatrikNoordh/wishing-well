import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchContacts, removeContact } from '@/lib/api/connections';
import { queryKeys } from '@/lib/queryKeys';

export function useContacts() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.contacts(userId), queryFn: fetchContacts });
}

export function useRemoveContact() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => removeContact(personId),
    // Shares, choices and reservations go with the contact.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: queryKeys.all(userId) }),
  });
}
