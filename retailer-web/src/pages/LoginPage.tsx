import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ShieldCheck, PhoneCall, KeyRound, ArrowRight, Smartphone } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { usePwaInstall } from '../context/PwaInstallContext';
import { Retailer } from '../types';

export function LoginPage() {
  const { setAuthenticatedRetailer } = useAuth();
  const { isStandalone, triggerInstall } = usePwaInstall();
  const navigate = useNavigate();

  const [mobile, setMobile] = useState('');
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [devOtpHint, setDevOtpHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleRequestOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = mobile.replace(/\D/g, '');
    if (!/^[6-9]\d{9}$/.test(cleaned)) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        mobile: string;
        expiresInMinutes: number;
        devOtp?: string;
      }>('/api/auth/retailer/request-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleaned }),
      });
      setOtpSent(true);
      setDevOtpHint(res.devOtp ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send OTP');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleanedMobile = mobile.replace(/\D/g, '');
    if (!/^\d{6}$/.test(otp.trim())) {
      setError('Please enter the 6-digit OTP.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRequest<{
        isRegistered: boolean;
        requiresRegistration: boolean;
        accessToken?: string;
        refreshToken?: string;
        retailer?: Retailer;
      }>('/api/auth/retailer/verify-otp', {
        method: 'POST',
        body: JSON.stringify({ mobile: cleanedMobile, otp: otp.trim() }),
      });

      if (res.requiresRegistration || !res.isRegistered) {
        navigate('/register', { state: { mobile: cleanedMobile } });
        return;
      }

      if (res.retailer && res.accessToken && res.refreshToken) {
        setAuthenticatedRetailer(res.retailer, res.accessToken, res.refreshToken);
        navigate('/', { replace: true });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid or expired OTP');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        background: 'linear-gradient(155deg, #061326 0%, #0b1f3a 55%, #122d52 100%)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 20,
      }}
    >
      <div
        className="card"
        style={{
          width: '100%',
          maxWidth: 460,
          padding: 32,
          borderRadius: 22,
          boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: 24 }}>
          <div
            className="brand-diamond"
            style={{ width: 56, height: 56, margin: '0 auto 12px', fontSize: 22, borderRadius: 16 }}
          >
            AM
          </div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0b1f3a' }}>ANMOL MOBILE</h1>
          <p style={{ fontSize: 13, color: '#64748b', marginTop: 4 }}>
            Direct Factory Wholesale Mobile Accessories Portal
          </p>
        </div>

        <div
          style={{
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: 12,
            padding: '10px 14px',
            fontSize: 12.5,
            color: '#334155',
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            marginBottom: 18,
          }}
        >
          <ShieldCheck size={18} color="#ff5722" />
          <span>Sign in with your mobile number. New retailers complete a quick KYC setup.</span>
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

        <form onSubmit={otpSent ? handleVerifyOtp : handleRequestOtp} style={{ display: 'grid', gap: 14 }}>
          <div>
            <label className="field-label">Retailer Mobile Number</label>
            <div style={{ position: 'relative' }}>
              <input
                className="input"
                type="tel"
                maxLength={10}
                placeholder="10-digit Indian mobile number"
                value={mobile}
                onChange={(e) => {
                  setMobile(e.target.value.replace(/\D/g, ''));
                  if (otpSent) {
                    setOtpSent(false);
                    setOtp('');
                    setDevOtpHint(null);
                  }
                }}
                style={{ paddingLeft: 38 }}
                required
              />
              <PhoneCall
                size={16}
                color="#64748b"
                style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
              />
            </div>
          </div>

          {otpSent && (
            <div>
              <label className="field-label">6-Digit OTP</label>
              <div style={{ position: 'relative' }}>
                <input
                  className="input"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="Enter 6-digit OTP"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                  style={{ paddingLeft: 38, letterSpacing: 4, fontWeight: 700 }}
                  autoFocus
                  required
                />
                <KeyRound
                  size={16}
                  color="#64748b"
                  style={{ position: 'absolute', left: 13, top: '50%', transform: 'translateY(-50%)' }}
                />
              </div>
              {devOtpHint && (
                <div
                  style={{
                    marginTop: 8,
                    padding: '8px 12px',
                    background: '#fff1ec',
                    border: '1px solid #fed7aa',
                    borderRadius: 10,
                    fontSize: 12.5,
                    color: '#c2410c',
                    fontWeight: 700,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                  }}
                >
                  <span>Dev OTP: {devOtpHint}</span>
                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: '4px 10px', fontSize: 11.5 }}
                    onClick={() => setOtp(devOtpHint)}
                  >
                    Auto-fill
                  </button>
                </div>
              )}
            </div>
          )}

          <button type="submit" className="btn btn-primary" disabled={loading} style={{ padding: '12px 16px' }}>
            <span>{loading ? 'Please wait...' : otpSent ? 'Verify & Continue' : 'Send OTP'}</span>
            <ArrowRight size={16} />
          </button>

          {otpSent && (
            <button
              type="button"
              className="btn btn-outline"
              disabled={loading}
              onClick={() => {
                setOtpSent(false);
                setOtp('');
                setDevOtpHint(null);
              }}
            >
              Change Number / Resend OTP
            </button>
          )}
        </form>

        {!isStandalone && (
          <button
            type="button"
            className="btn btn-outline"
            style={{ width: '100%', marginTop: 14, fontSize: 13 }}
            onClick={triggerInstall}
          >
            <Smartphone size={15} color="#ff5722" />
            <span>Install ANMOL MOBILE Website App on Phone</span>
          </button>
        )}
      </div>
    </div>
  );
}
