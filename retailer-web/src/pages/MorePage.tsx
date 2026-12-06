import React from 'react';
import { Link } from 'react-router-dom';
import {
  Home,
  Gift,
  ShoppingBag,
  LayoutGrid,
  ShoppingCart,
  UserCheck,
  Receipt,
  Wallet,
  PhoneCall,
  LogOut,
  ArrowRight,
  MessageCircle,
  Mail,
  Smartphone,
  Heart,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../context/PwaInstallContext';

export function MorePage() {
  const { retailer, support, logout } = useAuth();
  const { isStandalone, triggerInstall } = usePwaInstall();
  const shortId = retailer?._id ? `ANM-${retailer._id.slice(-4).toUpperCase()}` : 'ANM-NEW';

  const menuCards = [
    { to: '/', label: 'Dashboard', icon: Home, bg: '#fff1ec', color: '#ff5722' },
    { to: '/schemes', label: 'Schemes', icon: Gift, bg: '#fef3c7', color: '#d97706' },
    { to: '/orders', label: 'Orders', icon: ShoppingBag, bg: '#fee2e2', color: '#dc2626' },
    { to: '/categories', label: 'Categories', icon: LayoutGrid, bg: '#fff1ec', color: '#e54312' },
    { to: '/wishlist', label: 'Wishlist', icon: Heart, bg: '#ffe4e6', color: '#e11d48' },
    { to: '/cart', label: 'Cart', icon: ShoppingCart, bg: '#ffedd5', color: '#ea580c' },
    { to: '/profile', label: 'My Account', icon: UserCheck, bg: '#dbeafe', color: '#2563eb' },
    { to: '/payments', label: 'Payment History', icon: Receipt, bg: '#dcfce7', color: '#16a34a' },
    { to: '/credit', label: 'Udhaar / Credit Details', icon: Wallet, bg: '#f3e8ff', color: '#7e22ce' },
  ];

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* MAKPOWER-style Profile Header Card */}
      <div
        className="card"
        style={{
          overflow: 'hidden',
          borderTop: '4px solid #ff5722',
        }}
      >
        <div style={{ padding: 20, display: 'flex', alignItems: 'center', gap: 16, flexWrap: 'wrap' }}>
          <div
            style={{
              width: 64,
              height: 64,
              borderRadius: 18,
              background: '#fff1ec',
              color: '#ff5722',
              display: 'grid',
              placeItems: 'center',
              fontWeight: 800,
              fontSize: 24,
              position: 'relative',
              flexShrink: 0,
            }}
          >
            {(retailer?.shopName || retailer?.ownerName || 'A').charAt(0).toUpperCase()}
            <span
              style={{
                position: 'absolute',
                right: -2,
                bottom: -2,
                width: 14,
                height: 14,
                borderRadius: 999,
                background: '#16a34a',
                border: '2px solid #fff',
              }}
            />
          </div>

          <div style={{ flex: 1 }}>
            <h1 style={{ fontSize: 20, fontWeight: 800, color: '#0b1f3a' }}>
              {retailer?.shopName || retailer?.ownerName}
            </h1>
            <div style={{ fontSize: 13.5, color: '#64748b', marginTop: 2 }}>
              {retailer?.ownerName} • {retailer?.mobile}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <span className="badge badge-orange">ID: {shortId}</span>
              <span className="badge badge-success">{retailer?.status}</span>
            </div>
          </div>
        </div>

        <div
          style={{
            borderTop: '1px solid #f1f5f9',
            padding: '10px 20px',
            display: 'flex',
            justifyContent: 'space-between',
            fontSize: 12,
          }}
        >
          <strong style={{ color: '#ff5722', letterSpacing: 0.4 }}>ANMOL MOBILE</strong>
          <span style={{ color: '#64748b' }}>Wholesale Account & Access</span>
        </div>
      </div>

      {/* Menu Section */}
      <div>
        <div className="section-header">
          <h2 className="section-title">
            <span className="section-accent-bar" />
            <span>WHOLESALE MENU</span>
          </h2>
          <span className="badge" style={{ background: '#fff', border: '1px solid #e2e8f0', color: '#ff5722' }}>
            {menuCards.length} options
          </span>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 12 }}>
          {menuCards.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                className="card"
                style={{
                  padding: 16,
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: 14,
                }}
              >
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 13,
                    background: item.bg,
                    color: item.color,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <Icon size={20} />
                </div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <strong style={{ fontSize: 14.5, color: '#0b1f3a' }}>{item.label}</strong>
                  <ArrowRight size={16} color="#94a3b8" />
                </div>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Support Section */}
      <div>
        <div className="section-header">
          <h2 className="section-title">
            <span className="section-accent-bar" />
            <span>SUPPORT & HELP DESK</span>
          </h2>
        </div>

        <div
          className="card"
          style={{
            padding: 18,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div>
            <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 15 }}>
              {support?.businessName || 'ANMOL MOBILE Wholesale Desk'}
            </div>
            <div style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
              Hours: {support?.hours || 'Mon–Sat, 10:00 AM – 8:00 PM IST'}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <a
              href={`tel:${support?.phone || '+919876543210'}`}
              className="btn btn-outline"
              style={{ fontSize: 13 }}
            >
              <PhoneCall size={15} /> {support?.phone || '+91-9876543210'}
            </a>
            <a
              href={`https://wa.me/${(support?.whatsapp || '919876543210').replace(/\D/g, '')}`}
              target="_blank"
              rel="noreferrer"
              className="btn btn-outline"
              style={{ fontSize: 13, color: '#16a34a' }}
            >
              <MessageCircle size={15} /> WhatsApp
            </a>
            <a
              href={`mailto:${support?.email || 'support@anmolmobile.in'}`}
              className="btn btn-outline"
              style={{ fontSize: 13 }}
            >
              <Mail size={15} /> {support?.email || 'support@anmolmobile.in'}
            </a>
          </div>
        </div>
      </div>

      {/* Install & Logout */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
        {!isStandalone && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={triggerInstall}
          >
            <Smartphone size={16} />
            <span>Install Website as Mobile App</span>
          </button>
        )}
        <button
          type="button"
          className="btn btn-outline"
          style={{ color: '#dc2626', borderColor: '#fecaca', background: '#fff5f5' }}
          onClick={logout}
        >
          <LogOut size={16} />
          <span>Logout from ANMOL MOBILE</span>
        </button>
      </div>
    </div>
  );
}
