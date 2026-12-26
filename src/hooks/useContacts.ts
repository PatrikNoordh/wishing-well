import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuth } from '@/contexts/AuthContext';
import { fetchContacts, removeContact } from '@/lib/api/connections';
import { forgetPerson } from '@/lib/forgetPerson';
import { queryKeys } from '@/lib/queryKeys';
import { readAgain } from '@/lib/readAgain';

export function useContacts() {
  const { userId } = useAuth();
  return useQuery({ queryKey: queryKeys.contacts(userId), queryFn: fetchContacts });
}

export function useRemoveContact() {
  const { userId } = useAuth();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (personId: string) => removeContact(personId),
    onSuccess: (_data, personId) => forgetPerson(queryClient, userId, personId),
    // Shares, choices and reservations go with the contact.
    onSettled: () => readAgain(queryClient, queryKeys.all(userId)),
  });
}
