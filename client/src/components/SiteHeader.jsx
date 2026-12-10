import { Bell, ChevronDown, CircleUserRound, Compass, LogOut, Menu, Plus, Search, X } from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useState } from 'react';

export default function SiteHeader({ user, notifications = [], onLogout }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const unread = notifications.filter((item) => !item.readAt).length;
  const closeMenus = () => {
    setMenuOpen(false);
    setAccountOpen(false);
  };

  return (
    <header className="site-header">
      <div className="nav-shell">
        <Link to="/" className="brand" aria-label="RentX home" onClick={closeMenus}>
          <span className="brand-mark">R</span>
          <span>RentX</span>
        </Link>
        <nav className={`main-nav ${menuOpen ? 'mobile-open' : ''}`}>
          <NavLink to="/" onClick={closeMenus}><Compass size={16} /> Explore</NavLink>
          {user && <NavLink to="/dashboard" onClick={closeMenus}><CircleUserRound size={16} /> Dashboard</NavLink>}
          <Link to={user ? '/dashboard#list' : '/login'} className="mobile-only-nav" onClick={closeMenus}>
            <Plus size={16} /> List an item
          </Link>
        </nav>
        <div className="nav-actions">
          <a className="nav-search" href="/#browse"><Search size={16} /><span>Browse gear</span></a>
          {user ? (
            <div className="account-wrap">
              <button
                type="button"
                className="avatar-button"
                onClick={() => setAccountOpen(!accountOpen)}
                aria-label="Open account menu"
              >
                <span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span>
                <ChevronDown size={14} />
                {unread > 0 && <span className="notification-dot" />}
              </button>
              {accountOpen && (
                <div className="account-menu">
                  <div className="account-summary">
                    <strong>{user.name}</strong>
                    <small>{user.email}</small>
                  </div>
                  <Link to="/dashboard" onClick={closeMenus}>
                    <CircleUserRound size={16} /> Dashboard {unread > 0 && <span className="menu-count">{unread}</span>}
                  </Link>
                  <Link to="/dashboard#list" onClick={closeMenus}>
                    <Plus size={16} /> List an item
                  </Link>
                  <Link to="/support" onClick={closeMenus}>
                    <Bell size={16} /> Help &amp; support
                  </Link>
                  <button type="button" onClick={() => { closeMenus(); onLogout(); }}>
                    <LogOut size={16} /> Sign out
                  </button>
                </div>
              )}
            </div>
          ) : (
            <Link to="/login" className="button button-dark button-small">Sign in</Link>
          )}
          <Link to={user ? '/dashboard#list' : '/login'} className="button button-primary button-small list-cta" onClick={closeMenus}>
            <Plus size={16} /> List an item
          </Link>
          <button
            type="button"
            className="mobile-menu"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>
    </header>
  );
}
