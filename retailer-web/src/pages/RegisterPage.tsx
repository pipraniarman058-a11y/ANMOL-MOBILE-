import React, { useState } from 'react';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Building2, ArrowLeft } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Retailer } from '../types';

export function RegisterPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { setAuthenticatedRetailer } = useAuth();
  const initialMobile = (location.state as { mobile?: string } | null)?.mobile || '';

  const [form, setForm] = useState({
    mobile: initialMobile,
    ownerName: '',
    shopName: '',
    email: '',
    gstin: '',
    businessType: 'PROPRIETORSHIP',
    yearsInBusiness: '',
    monthlyTurnoverEstimate: '',
    addressLine1: '',
    addressLine2: '',
    landmark: '',
    city: '',
    state: '',
    pincode: '',
    businessNotes: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateField(name: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!/^[6-9]\d{9}$/.test(form.mobile.trim())) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }
    if (!/^[1-9][0-9]{5}$/.test(form.pincode.trim())) {
      setError('Enter a valid 6-digit Indian pincode.');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        mobile: form.mobile.trim(),
        ownerName: form.ownerName.trim(),
        shopName: form.shopName.trim(),
        email: form.email.trim() || undefined,
        gstin: form.gstin.trim().toUpperCase() || undefined,
        businessType: form.businessType,
        yearsInBusiness: form.yearsInBusiness.trim() ? Number(form.yearsInBusiness) : undefined,
        monthlyTurnoverEstimate: form.monthlyTurnoverEstimate.trim() || undefined,
        addressLine1: form.addressLine1.trim(),
        addressLine2: form.addressLine2.trim() || undefined,
        landmark: form.landmark.trim() || undefined,
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        businessNotes: form.businessNotes.trim() || undefined,
      };

      const res = await apiRequest<{
        accessToken: string;
        refreshToken: string;
        retailer: Retailer;
      }>('/api/auth/retailer/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setAuthenticatedRetailer(res.retailer, res.accessToken, res.refreshToken);
      navigate('/', { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit registration');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ minHeight: '100vh', background: '#f4f6fa', padding: '28px 16px' }}>
      <div style={{ maxWidth: 740, margin: '0 auto' }}>
        <Link
          to="/login"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            color: '#0b1f3a',
            fontWeight: 700,
            fontSize: 13.5,
            marginBottom: 14,
          }}
        >
          <ArrowLeft size={16} /> Back to Login
        </Link>

        <div className="card" style={{ padding: 28, borderRadius: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 18 }}>
            <div className="brand-diamond">
              <Building2 size={18} />
            </div>
            <div>
              <h1 style={{ fontSize: 21, fontWeight: 800, color: '#0b1f3a' }}>
                Retailer KYC Registration
              </h1>
              <p style={{ fontSize: 13, color: '#64748b' }}>
                Register your mobile accessories shop for wholesale rates & Udhaar eligibility.
              </p>
            </div>
          </div>

          {error && (
            <div
              style={{
                background: '#fee2e2',
                color: '#b91c1c',
                padding: '10px 14px',
                borderRadius: 10,
                fontSize: 13,
                fontWeight: 600,
                marginBottom: 16,
              }}
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div>
                <label className="field-label">Mobile Number *</label>
                <input
                  className="input"
                  value={form.mobile}
                  maxLength={10}
                  onChange={(e) => updateField('mobile', e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
              <div>
                <label className="field-label">Owner Full Name *</label>
                <input
                  className="input"
                  placeholder="e.g., Rajesh Sharma"
                  value={form.ownerName}
                  onChange={(e) => updateField('ownerName', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Shop / Firm Name *</label>
                <input
                  className="input"
                  placeholder="e.g., Sharma Telecom"
                  value={form.shopName}
                  onChange={(e) => updateField('shopName', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Business Type *</label>
                <select
                  className="select"
                  value={form.businessType}
                  onChange={(e) => updateField('businessType', e.target.value)}
                >
                  <option value="PROPRIETORSHIP">Proprietorship</option>
                  <option value="PARTNERSHIP">Partnership</option>
                  <option value="PVT_LTD">Pvt Ltd</option>
                  <option value="LLP">LLP</option>
                  <option value="OTHER">Other</option>
                </select>
              </div>
              <div>
                <label className="field-label">Email (Optional)</label>
                <input
                  className="input"
                  type="email"
                  placeholder="shop@example.com"
                  value={form.email}
                  onChange={(e) => updateField('email', e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">GSTIN (Optional)</label>
                <input
                  className="input"
                  placeholder="15-digit GSTIN"
                  value={form.gstin}
                  onChange={(e) => updateField('gstin', e.target.value.toUpperCase())}
                />
              </div>
              <div>
                <label className="field-label">Years in Business</label>
                <input
                  className="input"
                  type="number"
                  min={0}
                  max={100}
                  placeholder="e.g., 4"
                  value={form.yearsInBusiness}
                  onChange={(e) => updateField('yearsInBusiness', e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Monthly Turnover Estimate</label>
                <input
                  className="input"
                  placeholder="e.g., ₹2L - ₹5L"
                  value={form.monthlyTurnoverEstimate}
                  onChange={(e) => updateField('monthlyTurnoverEstimate', e.target.value)}
                />
              </div>
            </div>

            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0' }} />

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
              <div style={{ gridColumn: '1 / -1' }}>
                <label className="field-label">Shop Address Line 1 *</label>
                <input
                  className="input"
                  placeholder="Shop no, market complex, main road"
                  value={form.addressLine1}
                  onChange={(e) => updateField('addressLine1', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Address Line 2 (Optional)</label>
                <input
                  className="input"
                  value={form.addressLine2}
                  onChange={(e) => updateField('addressLine2', e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Landmark (Optional)</label>
                <input
                  className="input"
                  value={form.landmark}
                  onChange={(e) => updateField('landmark', e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">City *</label>
                <input
                  className="input"
                  value={form.city}
                  onChange={(e) => updateField('city', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">State *</label>
                <input
                  className="input"
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  required
                />
              </div>
              <div>
                <label className="field-label">Pincode *</label>
                <input
                  className="input"
                  maxLength={6}
                  placeholder="6-digit pincode"
                  value={form.pincode}
                  onChange={(e) => updateField('pincode', e.target.value.replace(/\D/g, ''))}
                  required
                />
              </div>
            </div>

            <button type="submit" className="btn btn-primary" disabled={submitting} style={{ padding: '13px 18px' }}>
              {submitting ? 'Submitting KYC...' : 'Submit Retailer Registration'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
