import React, { useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Package,
  ShoppingBag,
  CreditCard,
  BarChart3,
  Award,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/retailers', label: 'Retailers & Approval', icon: Users },
  { to: '/products', label: 'Products & Categories', icon: Package },
  { to: '/orders', label: 'Wholesale Orders', icon: ShoppingBag },
  { to: '/schemes', label: 'Target Schemes', icon: Award },
  { to: '/payments-credit', label: 'Payments & Udhaar', icon: CreditCard },
  { to: '/reports', label: 'Reports & Analytics', icon: BarChart3 },
];

export function Layout() {
  const { admin, logout } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') setSidebarOpen(false);
    }
    if (sidebarOpen) {
      window.addEventListener('keydown', onKeyDown);
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  return (
    <div className="layout-shell">
      {sidebarOpen && (
        <div
          className="sidebar-backdrop"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}
      <aside className={`sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-box">
          <div className="brand-logo">AM</div>
          <div>
            <div className="brand-title">ANMOL MOBILE</div>
            <div className="brand-sub">B2B Wholesale Admin</div>
          </div>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <button
          className="btn btn-outline"
          style={{
            background: 'rgba(255,255,255,0.08)',
            color: '#fff',
            borderColor: 'rgba(255,255,255,0.18)',
          }}
          onClick={logout}
        >
          <LogOut size={16} />
          <span>Sign Out</span>
        </button>
      </aside>

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <button
              className="mobile-menu-btn"
              onClick={() => setSidebarOpen((v) => !v)}
              aria-label="Toggle Menu"
            >
              {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <span className="topbar-title-full">
              Single-Seller Wholesale Operations Portal
            </span>
            <span className="topbar-title-mobile">
              ANMOL MOBILE
            </span>
          </div>
          <div className="topbar-admin-info" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{ textAlign: 'right' }}>
              <div className="topbar-admin-name" style={{ fontSize: 13, fontWeight: 700, color: 'var(--navy-900)' }}>
                {admin?.name}
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{admin?.email}</div>
            </div>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
