import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { api, tokenStore, UNAUTHORIZED_EVENT, unwrap } from '@/lib/api';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState(tokenStore.get);
  const [expired, setExpired] = useState(false);

  // The server reloads the user on every request, so /auth/me reflects role and status changes.
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: () => unwrap(api.get('/auth/me')),
    enabled: Boolean(token),
    staleTime: 5 * 60_000,
    retry: (count, error) => !error.response && count < 3,
  });

  const signOut = useCallback(() => {
    tokenStore.clear();
    setToken(null);
    queryClient.clear();
  }, [queryClient]);

  useEffect(() => {
    const onUnauthorized = () => {
      setExpired(true);
      signOut();
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [signOut]);

  const signIn = useCallback(
    async (credentials) => {
      const { token: next, user } = await unwrap(api.post('/auth/login', credentials));
      tokenStore.set(next);
      queryClient.setQueryData(['auth', 'me'], user);
      setExpired(false);
      setToken(next);
      return user;
    },
    [queryClient],
  );

  const value = useMemo(
    () => ({
      token,
      user: token ? me.data : undefined,
      loading: Boolean(token) && me.isPending,
      error: me.error,
      retry: me.refetch,
      expired,
      signIn,
      signOut,
    }),
    [token, me.data, me.isPending, me.error, me.refetch, expired, signIn, signOut],
  );

  return <AuthContext value={value}>{children}</AuthContext>;
}

export const useAuth = () => useContext(AuthContext);
