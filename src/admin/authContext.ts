import { createContext, useContext } from 'react';

export type AdminAuth = { username: string; logout: () => Promise<void> };

export const AdminAuthContext = createContext<AdminAuth | null>(null);

export function useAdminAuth(): AdminAuth {
  const auth = useContext(AdminAuthContext);
  if (!auth) throw new Error('useAdminAuth는 AdminApp 안에서만 사용할 수 있습니다.');
  return auth;
}
