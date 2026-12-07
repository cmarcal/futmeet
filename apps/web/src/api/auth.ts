import { apiUrl, request } from './client';

export interface AuthUser {
  id: string;
  name: string;
}

/** The signed-in user, or null for an anonymous visitor. */
export const fetchMe = async (): Promise<AuthUser | null> => {
  const { user } = await request<{ user: AuthUser | null }>('/auth/me');
  return user;
};

export const logout = (): Promise<void> => request<void>('/auth/logout', { method: 'POST' });

/** Where "sign in" leads: the API starts the login and sends the browser back to the app. */
export const signInUrl = (): string => apiUrl('/auth/start');
