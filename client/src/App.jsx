import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import api from './api.js';
import { createRealtimeSocket } from './realtime.js';
import SiteHeader from './components/SiteHeader.jsx';
import Loading from './components/Loading.jsx';
import HomePage from './pages/HomePage.jsx';
import ListingPage from './pages/ListingPage.jsx';
import AuthPage from './pages/AuthPage.jsx';
import AuthCallback from './pages/AuthCallback.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import AdminPage from './pages/AdminPage.jsx';
import SupportPage from './pages/SupportPage.jsx';

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const isAdminRoute = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('rental_user') || 'null'); } catch { return null; }
  });
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem('rental_token')));
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [notice, setNotice] = useState(null);

  const saveSession = useCallback((token, nextUser) => {
    localStorage.setItem('rental_token', token);
    localStorage.setItem('rental_user', JSON.stringify(nextUser));
    setUser(nextUser);
    setNotice({ type: 'success', message: `Welcome${nextUser.name ? `, ${nextUser.name.split(' ')[0]}` : ''}!` });
  }, []);

  useEffect(() => {
    if (!localStorage.getItem('rental_token')) return;
    api.get('/auth/me').then(({ data }) => {
      localStorage.setItem('rental_user', JSON.stringify(data.user));
      setUser(data.user);
    }).catch(() => {
      localStorage.removeItem('rental_token');
      localStorage.removeItem('rental_user');
      setUser(null);
    }).finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    const clearSession = () => {
      setUser(null);
      queryClient.removeQueries({ queryKey: ['notifications'] });
      queryClient.removeQueries({ queryKey: ['bookings'] });
      queryClient.removeQueries({ queryKey: ['listings-mine'] });
      if (!['/login', '/register'].includes(location.pathname)) {
        setNotice({ type: 'error', message: 'Your session expired. Please sign in again.' });
      }
    };
    window.addEventListener('rental:unauthorized', clearSession);
    return () => window.removeEventListener('rental:unauthorized', clearSession);
  }, [location.pathname, queryClient]);

  const { data: notifications = [] } = useQuery({
    queryKey: ['notifications', user?._id],
    queryFn: async () => (await api.get('/notifications')).data.notifications,
    enabled: Boolean(user && !isAdminRoute)
  });

  const reloadNotifications = useCallback(() => {
    if (!user) return;
    queryClient.invalidateQueries({ queryKey: ['notifications', user._id] });
  }, [queryClient, user]);

  useEffect(() => {
    const token = localStorage.getItem('rental_token');
    if (!user || !token || isAdminRoute) {
      setRealtimeConnected(false);
      return undefined;
    }

    const socket = createRealtimeSocket(token);
    const syncWorkspace = () => {
      queryClient.invalidateQueries({ queryKey: ['bookings', user._id] });
      queryClient.invalidateQueries({ queryKey: ['notifications', user._id] });
      queryClient.invalidateQueries({ queryKey: ['listings-mine', user._id] });
    };

    socket.on('connect', () => {
      setRealtimeConnected(true);
      syncWorkspace();
    });
    socket.on('disconnect', () => {
      setRealtimeConnected(false);
    });
    socket.on('booking:updated', syncWorkspace);

    return () => {
      socket.off('booking:updated', syncWorkspace);
      socket.disconnect();
      setRealtimeConnected(false);
    };
  }, [isAdminRoute, queryClient, user]);

  const logout = useCallback(() => {
    localStorage.removeItem('rental_token');
    localStorage.removeItem('rental_user');
    setUser(null);
    queryClient.clear();
    setNotice({ type: 'success', message: 'You have signed out.' });
    navigate('/');
  }, [navigate, queryClient]);

  if (authLoading && !isAdminRoute) return <Loading label="Getting your space ready…" />;

  return (
    <>
      {!isAdminRoute && <SiteHeader user={user} notifications={notifications} onLogout={logout} />}
      {notice && <div className="toast-wrap"><div className={`toast toast-${notice.type}`}><span>{notice.message}</span><button onClick={() => setNotice(null)} aria-label="Dismiss">×</button></div></div>}
      <Routes>
        <Route path="/" element={<HomePage user={user} setNotice={setNotice} />} />
        <Route path="/listings/:id" element={<ListingPage user={user} setNotice={setNotice} />} />
        <Route path="/login" element={user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="login" onAuth={saveSession} />} />
        <Route path="/register" element={user ? <Navigate to="/dashboard" replace /> : <AuthPage mode="register" onAuth={saveSession} />} />
        <Route path="/auth/callback" element={<AuthCallback onAuth={saveSession} />} />
        <Route path="/dashboard" element={user ? <DashboardPage user={user} notifications={notifications} onRefreshNotifications={reloadNotifications} realtimeConnected={realtimeConnected} setNotice={setNotice} /> : <Navigate to="/login" replace />} />
        <Route path="/admin" element={<AdminPage setNotice={setNotice} />} />
        <Route path="/admin/login" element={<Navigate to="/admin" replace />} />
        <Route path="/support" element={user ? <SupportPage user={user} setNotice={setNotice} /> : <Navigate to="/login" replace />} />
        <Route path="*" element={<main className="empty-page"><h1>That page wandered off.</h1><a href="/">Back to the marketplace</a></main>} />
      </Routes>
      {!isAdminRoute && (
        <footer className="site-footer">
          <div className="footer-inner">
            <Link to="/" className="brand footer-brand"><span className="brand-mark">R</span><span>RentX</span></Link>
            <span>Good things are better shared.</span>
            <div><Link to="/support">Support</Link><span>© {new Date().getFullYear()} RentX</span></div>
          </div>
        </footer>
      )}
    </>
  );
}
