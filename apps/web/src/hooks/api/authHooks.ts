import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fetchMe, logout } from '../../api/auth';

export const meKey = ['auth', 'me'] as const;

/** Who is signed in. The answer lives in the query cache only, never in storage. */
export const useMeQuery = (enabled: boolean) =>
  useQuery({
    queryKey: meKey,
    queryFn: fetchMe,
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });

export const useLogout = () => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: logout,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: meKey }),
  });
};
