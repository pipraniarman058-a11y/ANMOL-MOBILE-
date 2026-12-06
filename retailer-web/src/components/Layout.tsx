import React, { useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  Home,
  LayoutGrid,
  Receipt,
  Heart,
  UserCircle,
  ShoppingCart,
  Search,
  Smartphone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useSocket } from '../context/SocketContext';
import { usePwaInstall } from '../context/PwaInstallContext';

const navTabs = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/categories', label: 'Categories', icon: LayoutGrid, end: false },
  { to: '/orders', label: 'Orders', icon: Receipt, end: false },
  { to: '/wishlist', label: 'Wishlist', icon: Heart, end: false },
  { to: '/more', label: 'Account', icon: UserCircle, end: false },
];

export function Layout() {
  const { retailer } = useAuth();
  const { cart } = useCart();
  const { items: wishlistItems } = useWishlist();
  const { connected } = useSocket();
  const { isStandalone, triggerInstall } = usePwaInstall();
  const navigate = useNavigate();
  const [searchTerm, setSearchTerm] = useState('');

  const cartCount = cart.items.length;
  const wishlistCount = wishlistItems.length;
  const initial = (retailer?.shopName || retailer?.ownerName || 'A').charAt(0).toUpperCase();

  function handleSearchSubmit(e: React.FormEvent) {
    e.preventDefault();
    const q = searchTerm.trim();
    navigate(q ? `/products?search=${encodeURIComponent(q)}` : '/products');
  }

  return (
    <div className="web-shell">
      <header className="top-navbar">
        <div className="top-navbar-inner">
          <NavLink to="/" className="brand-mark">
            <div className="brand-diamond">AM</div>
            <div className="brand-wordmark">
              <strong>ANMOL MOBILE</strong>
              <span>Wholesale B2B</span>
            </div>
          </NavLink>

          <form className="top-search-form" onSubmit={handleSearchSubmit}>
            <input
              type="search"
              placeholder="Search for covers, chargers, earbuds, SKU..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <button type="submit" className="top-search-btn" aria-label="Search products">
              <Search size={17} />
            </button>
          </form>

          <nav className="desktop-nav-links" aria-label="Main navigation">
            {navTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <NavLink
                  key={tab.to}
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) => `desktop-nav-link ${isActive ? 'active' : ''}`}
                >
                  <Icon size={17} />
                  <span>{tab.label}</span>
                  {tab.label === 'Wishlist' && wishlistCount > 0 && (
                    <span className="nav-badge-count">{wishlistCount}</span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          <NavLink
            to="/cart"
            className="btn btn-outline"
            style={{ padding: '7px 11px', borderRadius: 999, position: 'relative', flexShrink: 0 }}
            title="Wholesale Cart"
          >
            <ShoppingCart size={16} color="#0b1f3a" />
            {cartCount > 0 && <span className="nav-badge-count">{cartCount}</span>}
          </NavLink>

          <div className={`live-pill ${connected ? 'online' : ''}`} title="Real-time product sync status">
            <span className="live-dot" />
            <span className="live-pill-text">{connected ? 'Live Sync' : 'Auto Sync'}</span>
          </div>

          {!isStandalone && (
            <button
              type="button"
              className="btn btn-outline"
              style={{ padding: '7px 11px', fontSize: 12, borderRadius: 999, flexShrink: 0 }}
              onClick={triggerInstall}
              title="Install ANMOL MOBILE App on phone"
            >
              <Smartphone size={14} color="#ff5722" />
              <span>Install App</span>
            </button>
          )}

          <NavLink to="/more" className="avatar-chip" title={retailer?.shopName || 'Account'}>
            {initial}
          </NavLink>
        </div>
      </header>

      <main className="main-container">
        <Outlet />
      </main>

      <nav className="mobile-bottom-nav" aria-label="Mobile bottom navigation">
        {navTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <NavLink
              key={tab.to}
              to={tab.to}
              end={tab.end}
              className={({ isActive }) => `mobile-tab ${isActive ? 'active' : ''}`}
            >
              <Icon size={20} />
              <span>{tab.label}</span>
              {tab.label === 'Wishlist' && wishlistCount > 0 && (
                <span className="mobile-tab-badge">{wishlistCount}</span>
              )}
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
