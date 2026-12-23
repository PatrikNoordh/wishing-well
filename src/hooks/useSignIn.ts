import { useMutation } from '@tanstack/react-query';

import { sendSignInCode, verifySignInCode } from '@/lib/api/auth';

export function useSendSignInCode() {
  return useMutation({ mutationFn: (email: string) => sendSignInCode(email) });
}

export function useVerifySignInCode() {
  return useMutation({
    mutationFn: ({ email, code }: { email: string; code: string }) => verifySignInCode(email, code),
  });
}
