/**
 * hooks/useAuth.ts
 * Simple auth state manager using React context + localStorage.
 * In production, replace localStorage with httpOnly cookie.
 */

import { useState, useCallback } from 'react';
import type { User } from '../types';

export function useAuth() {
  // Rehydrate user from localStorage on first load
  const [user, setUser] = useState<User | null>(() => {
    const stored = localStorage.getItem('ras_user');
    return stored ? JSON.parse(stored) : null;
  });

  const [token, setToken] = useState<string | null>(() => {
    return localStorage.getItem('ras_token');
  });

  /** Call this after a successful login API response */
  const login = useCallback((newToken: string, newUser: User) => {
    localStorage.setItem('ras_token', newToken);
    localStorage.setItem('ras_user', JSON.stringify(newUser));
    setToken(newToken);
    setUser(newUser);
  }, []);

  /** Clear all auth state */
  const logout = useCallback(() => {
    localStorage.removeItem('ras_token');
    localStorage.removeItem('ras_user');
    setToken(null);
    setUser(null);
  }, []);

  return {
    user,
    token,
    isAuthenticated: !!token && !!user,
    login,
    logout,
  };
}
