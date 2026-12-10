import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import api from './api.js';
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
  const isAdminRoute = location.pathname === '/admin' || location.pathname.startsWith('/admin/');
  const [user, setUser] = useState(() => {
    try { return JSON.parse(localStorage.getItem('rental_user') || 'null'); } catch { return null; }
  });
  const [authLoading, setAuthLoading] = useState(Boolean(localStorage.getItem('rental_token')));
  const [notifications, setNotifications] = useState([]);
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
      setNotifications([]);
      if (!['/login', '/register'].includes(location.pathname)) {
        setNotice({ type: 'error', message: 'Your session expired. Please sign in again.' });
      }
    };
    window.addEventListener('rental:unauthorized', clearSession);
    return () => window.removeEventListener('rental:unauthorized', clearSession);
  }, [location.pathname]);

  const reloadNotifications = useCallback(() => {
    if (!user) return;
    api.get('/notifications').then(({ data }) => setNotifications(data.notifications)).catch(() => {});
  }, [user]);

  useEffect(() => {
    if (!user) { setNotifications([]); return; }
    let active = true;
    const load = () => api.get('/notifications').then(({ data }) => { if (active) setNotifications(data.notifications); }).catch(() => {});
    load();
    const timer = window.setInterval(load, 60000);
    return () => { active = false; window.clearInterval(timer); };
  }, [user]);

  const logout = useCallback(() => {
    localStorage.removeItem('rental_token');
    localStorage.removeItem('rental_user');
    setUser(null);
    setNotifications([]);
    setNotice({ type: 'success', message: 'You have signed out.' });
    navigate('/');
  }, [navigate]);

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
        <Route path="/dashboard" element={user ? <DashboardPage user={user} notifications={notifications} onRefreshNotifications={reloadNotifications} setNotice={setNotice} /> : <Navigate to="/login" replace />} />
        <Route path="/admin" element={<AdminPage setNotice={setNotice} />} />
        <Route path="/admin/login" element={<Navigate to="/admin" replace />} />
        <Route path="/support" element={user ? <SupportPage user={user} setNotice={setNotice} /> : <Navigate to="/login" replace />} />
        <Route path="*" element={<main className="empty-page"><h1>That page wandered off.</h1><a href="/">Back to the marketplace</a></main>} />
      </Routes>
      {!isAdminRoute && (
        <footer className="site-footer">
          <div className="footer-inner">
            <Link to="/" className="brand footer-brand"><span className="brand-mark">R</span><span>RentX</span></Link>
            
            <div><Link to="/support">Support</Link><span>© {new Date().getFullYear()} RentX</span></div>
          </div>
        </footer>
      )}
    </>
  );
}
