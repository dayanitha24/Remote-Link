/**
 * App.tsx
 * Root component.
 * Handles view routing: Login → Dashboard ↔ Connect
 * No router library needed for this small app — simple state machine.
 */

import React from 'react';
import Login from './components/Login';
import Dashboard from './components/Dashboard';
import Connect from './components/Connect';
import { useAuth } from './hooks/useAuth';

type View = 'login' | 'dashboard' | 'connect';

export default function App() {
  const { user, isAuthenticated, login, logout } = useAuth();

  // Determine the current view
  const [view, setView] = React.useState<View>(isAuthenticated ? 'dashboard' : 'login');

  // Listen for 401 / token-expired events fired by the API client
  React.useEffect(() => {
    function onAuthExpired() {
      logout();
      setView('login');
    }
    window.addEventListener('auth:expired', onAuthExpired);
    return () => window.removeEventListener('auth:expired', onAuthExpired);
  }, [logout]);

  function handleLoginSuccess(token: string, u: typeof user) {
    if (!u) return;
    login(token, u);
    setView('dashboard');
  }

  function handleLogout() {
    logout();
    setView('login');
  }

  // ─── Render ───────────────────────────────────────────
  if (view === 'login' || !isAuthenticated || !user) {
    return <Login onLoginSuccess={handleLoginSuccess} />;
  }

  if (view === 'connect') {
    return <Connect onBack={() => setView('dashboard')} />;
  }

  return (
    <Dashboard
      user={user}
      onLogout={handleLogout}
      onConnect={() => setView('connect')}
    />
  );
}
