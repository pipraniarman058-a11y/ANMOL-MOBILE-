import React, { useState } from 'react';
import { Clock, AlertTriangle, RefreshCw, LogOut, Phone } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ApprovalPendingPage() {
  const { retailer, support, refreshProfile, logout } = useAuth();
  const [checking, setChecking] = useState(false);

  const isRejected = retailer?.status === 'REJECTED' || retailer?.status === 'SUSPENDED';

  async function handleRefresh() {
    setChecking(true);
    await refreshProfile();
    setChecking(false);
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: '#f4f6fa',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div className="card" style={{ maxWidth: 480, width: '100%', padding: 30, textAlign: 'center', borderRadius: 20 }}>
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: 999,
            background: isRejected ? '#fee2e2' : '#fef3c7',
            color: isRejected ? '#dc2626' : '#d97706',
            display: 'grid',
            placeItems: 'center',
            margin: '0 auto 16px',
          }}
        >
          {isRejected ? <AlertTriangle size={32} /> : <Clock size={32} />}
        </div>

        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0b1f3a' }}>
          {isRejected ? `Account ${retailer?.status}` : 'Retailer Approval Pending'}
        </h1>
        <p style={{ fontSize: 13.5, color: '#64748b', marginTop: 8 }}>
          {isRejected
            ? retailer?.rejectionReason ||
              'Your wholesale application requires review from the ANMOL MOBILE team.'
            : `Thank you, ${retailer?.ownerName} (${retailer?.shopName}). Once Admin approves your KYC account, wholesale prices, Schemes, Cart, and Udhaar access unlock automatically.`}
        </p>

        <div
          style={{
            background: '#f8fafc',
            borderRadius: 12,
            padding: 14,
            marginTop: 18,
            textAlign: 'left',
            fontSize: 13,
            display: 'grid',
            gap: 6,
          }}
        >
          <div>
            <strong>Shop:</strong> {retailer?.shopName}
          </div>
          <div>
            <strong>Mobile:</strong> {retailer?.mobile}
          </div>
          <div>
            <strong>Location:</strong> {retailer?.city}, {retailer?.state}
          </div>
          <div>
            <strong>Status:</strong>{' '}
            <span className={`badge ${isRejected ? 'badge-danger' : 'badge-warning'}`}>
              {retailer?.status}
            </span>
          </div>
        </div>

        {support && (
          <div
            style={{
              marginTop: 14,
              padding: 12,
              background: '#fff1ec',
              borderRadius: 12,
              fontSize: 12.5,
              color: '#9a3412',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
            }}
          >
            <Phone size={15} />
            <span>
              Support Desk: {support.phone} ({support.hours})
            </span>
          </div>
        )}

        <div style={{ display: 'flex', gap: 10, marginTop: 22 }}>
          <button
            type="button"
            className="btn btn-primary"
            style={{ flex: 1 }}
            disabled={checking}
            onClick={handleRefresh}
          >
            <RefreshCw size={16} />
            <span>{checking ? 'Checking...' : 'Check Status'}</span>
          </button>
          <button type="button" className="btn btn-outline" onClick={logout}>
            <LogOut size={16} />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
}
