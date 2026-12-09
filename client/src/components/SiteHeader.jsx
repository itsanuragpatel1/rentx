import { Bell, ChevronDown, CircleUserRound, Compass, LogOut, Menu, Plus, Search, ShieldCheck, X } from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useState } from 'react';

export default function SiteHeader({ user, notifications = [], onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const navigate = useNavigate();
  const unread = notifications.filter((item) => !item.readAt).length;

  return (
    <header className="site-header">
      <div className="nav-shell">
        <Link to="/" className="brand" aria-label="Rental House home">
          <span className="brand-mark">r.</span>
          <span>rental<span className="brand-light">house</span></span>
        </Link>
        <nav className={`main-nav ${menuOpen ? 'mobile-open' : ''}`}>
          <NavLink to="/" onClick={() => setMenuOpen(false)}><Compass size={16} /> Explore</NavLink>
          {user && <NavLink to="/dashboard" onClick={() => setMenuOpen(false)}><CircleUserRound size={16} /> My rentals</NavLink>}
          {user?.roles?.includes('admin') && <NavLink to="/admin" onClick={() => setMenuOpen(false)}><ShieldCheck size={16} /> Admin</NavLink>}
        </nav>
        <div className="nav-actions">
          <a className="nav-search" href="/#browse"><Search size={16} /><span>Find a rental</span></a>
          {user ? (
            <div className="account-wrap">
              <button className="avatar-button" onClick={() => setAccountOpen(!accountOpen)} aria-label="Open account menu">
                <span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span><ChevronDown size={14} />
                {unread > 0 && <span className="notification-dot" />}
              </button>
              {accountOpen && <div className="account-menu">
                <div className="account-summary"><strong>{user.name}</strong><small>{user.email}</small></div>
                <Link to="/dashboard" onClick={() => setAccountOpen(false)}><CircleUserRound size={16} /> Dashboard {unread > 0 && <span className="menu-count">{unread}</span>}</Link>
                <Link to="/support" onClick={() => setAccountOpen(false)}><Bell size={16} /> Help & support</Link>
                <button onClick={onLogout}><LogOut size={16} /> Sign out</button>
              </div>}
            </div>
          ) : <Link to="/login" className="button button-dark button-small">Sign in</Link>}
          <Link to={user ? '/dashboard#list' : '/login'} className="button button-primary button-small list-cta"><Plus size={16} /> List an item</Link>
          <button className="mobile-menu" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close menu' : 'Open menu'}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </div>
    </header>
  );
}
