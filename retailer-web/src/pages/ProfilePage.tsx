import React, { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Address } from '../types';

export function ProfilePage() {
  const { retailer, refreshProfile } = useAuth();
  const { showToast } = useCart();

  const [ownerName, setOwnerName] = useState(retailer?.ownerName || '');
  const [email, setEmail] = useState(retailer?.email || '');
  const [gstin, setGstin] = useState(retailer?.gstin || '');
  const [businessNotes, setBusinessNotes] = useState(retailer?.businessNotes || '');
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiRequest<{ addresses: Address[] }>('/api/retailer/addresses')
      .then((res) => setAddresses(res.addresses || []))
      .catch(() => undefined);
  }, []);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/retailer/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ownerName: ownerName.trim(),
          email: email.trim(),
          gstin: gstin.trim().toUpperCase(),
          businessNotes: businessNotes.trim(),
        }),
      });
      await refreshProfile();
      showToast('Account profile updated');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save profile', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDeleteAddress(id: string) {
    try {
      await apiRequest(`/api/retailer/addresses/${id}`, { method: 'DELETE' });
      setAddresses((prev) => prev.filter((a) => a._id !== id));
      showToast('Address deleted');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to delete address', 'error');
    }
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <h1 className="section-title">
        <span className="section-accent-bar" />
        <span>My Account & Saved Addresses</span>
      </h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 20 }}>
        <form onSubmit={handleSave} className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a' }}>Business Details</h2>
          <div>
            <label className="field-label">Shop Name</label>
            <input className="input" value={retailer?.shopName || ''} disabled />
          </div>
          <div>
            <label className="field-label">Owner Name</label>
            <input className="input" value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
          </div>
          <div>
            <label className="field-label">Email</label>
            <input className="input" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div>
            <label className="field-label">GSTIN</label>
            <input
              className="input"
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
            />
          </div>
          <div>
            <label className="field-label">Business Notes</label>
            <textarea
              className="textarea"
              rows={2}
              value={businessNotes}
              onChange={(e) => setBusinessNotes(e.target.value)}
            />
          </div>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : 'Update Account'}
          </button>
        </form>

        <div className="card" style={{ padding: 20, display: 'grid', gap: 12, alignContent: 'start' }}>
          <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a' }}>Delivery Addresses</h2>
          {addresses.length === 0 ? (
            <div style={{ fontSize: 13, color: '#64748b' }}>No saved addresses yet.</div>
          ) : (
            addresses.map((addr) => (
              <div
                key={addr._id}
                style={{
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 12,
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 10,
                }}
              >
                <div style={{ fontSize: 13 }}>
                  <strong style={{ color: '#0b1f3a' }}>
                    {addr.recipientName} ({addr.label})
                  </strong>
                  <div style={{ color: '#475569' }}>
                    {addr.line1}, {addr.city}, {addr.state} - {addr.pincode}
                  </div>
                  <div style={{ color: '#64748b', fontSize: 12 }}>Ph: {addr.phone}</div>
                </div>
                {!addr.isDefault && (
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: 7, color: '#dc2626', alignSelf: 'center' }}
                    onClick={() => handleDeleteAddress(addr._id)}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
