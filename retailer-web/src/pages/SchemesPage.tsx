import React, { useCallback, useEffect, useState } from 'react';
import { Calendar, Trophy, Target, CheckCircle2, Clock } from 'lucide-react';
import { apiRequest } from '../api/client';
import { RetailerScheme } from '../types';
import { useSocket } from '../context/SocketContext';

interface SchemesResponse {
  currentSchemes: RetailerScheme[];
  schemeHistory: RetailerScheme[];
}

function formatDate(d: string) {
  return new Date(d).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function SchemesPage() {
  const { subscribe } = useSocket();
  const [data, setData] = useState<SchemesResponse>({ currentSchemes: [], schemeHistory: [] });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'CURRENT' | 'HISTORY'>('CURRENT');

  const loadSchemes = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<SchemesResponse>('/api/catalog/schemes');
      setData(res);
    } catch {
      // keep state on transient error
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchemes();
    const unsub = subscribe((ev) => {
      if (ev.type === 'scheme:updated') loadSchemes(true);
    });
    return unsub;
  }, [loadSchemes, subscribe]);

  const featured = data.currentSchemes[0] || data.schemeHistory[0];
  const visibleList = tab === 'CURRENT' ? data.currentSchemes : data.schemeHistory;

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading Retailer Target Schemes...
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 22 }}>
      {/* MAKPOWER-inspired Gradient Featured Scheme Hero */}
      {featured ? (
        <div
          style={{
            borderRadius: 22,
            padding: '28px 26px',
            color: '#fff',
            background: 'linear-gradient(135deg, #c62828 0%, #ef5350 55%, #ff7043 100%)',
            boxShadow: '0 14px 36px rgba(198, 40, 40, 0.28)',
            display: 'grid',
            gap: 18,
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 16 }}>
            <div style={{ maxWidth: 640 }}>
              <span
                className="badge"
                style={{
                  background: 'rgba(255,255,255,0.2)',
                  color: '#fff',
                  textTransform: 'uppercase',
                  letterSpacing: 0.8,
                }}
              >
                {featured.badge || 'RETAILER SCHEME'}
              </span>
              <h1 style={{ fontSize: 'clamp(26px, 4vw, 38px)', fontWeight: 800, marginTop: 10, lineHeight: 1.1 }}>
                {featured.title}
              </h1>
              <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.9)', marginTop: 8 }}>
                {featured.description}
              </p>

              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  marginTop: 14,
                  background: 'rgba(0,0,0,0.2)',
                  padding: '8px 14px',
                  borderRadius: 999,
                  fontSize: 13,
                  fontWeight: 700,
                }}
              >
                <Calendar size={15} />
                <span>
                  {formatDate(featured.startDate)} – {formatDate(featured.endDate)}
                </span>
              </div>
            </div>

            {/* Translucent Progress Box (MAKPOWER style) */}
            <div
              style={{
                flex: '1 1 300px',
                maxWidth: 420,
                background: 'rgba(255,255,255,0.16)',
                backdropFilter: 'blur(8px)',
                border: '1px solid rgba(255,255,255,0.25)',
                borderRadius: 18,
                padding: 20,
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: 1, opacity: 0.9 }}>
                    YOUR PROGRESS
                  </div>
                  <div style={{ fontSize: 30, fontWeight: 800, marginTop: 4 }}>
                    {featured.achievedQty.toLocaleString('en-IN')}{' '}
                    <span style={{ fontSize: 16, opacity: 0.85 }}>
                      / {featured.targetQty.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 14,
                    background: 'rgba(255,255,255,0.22)',
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  <Trophy size={24} color="#fde047" />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginTop: 12 }}>
                <span>Target Progress</span>
                <strong>{featured.progressPct}%</strong>
              </div>
              <div
                style={{
                  height: 9,
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.25)',
                  overflow: 'hidden',
                  marginTop: 6,
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${featured.progressPct}%`,
                    background: '#ffffff',
                    borderRadius: 999,
                  }}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 12,
                  marginTop: 10,
                  opacity: 0.92,
                }}
              >
                <span>{featured.remainingQty.toLocaleString('en-IN')} qty remaining</span>
                <span>Reward: {featured.rewardTitle}</span>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Summary Metric Pair (TOTAL TARGET / ACHIEVED) */}
      {featured && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
          <div className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="quick-action-icon" style={{ background: '#dbeafe', color: '#2563eb' }}>
              <Target size={22} />
            </div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#2563eb' }}>TOTAL TARGET</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#0b1f3a' }}>
                {featured.targetQty.toLocaleString('en-IN')}
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 18, display: 'flex', alignItems: 'center', gap: 14 }}>
            <div className="quick-action-icon" style={{ background: '#dcfce7', color: '#16a34a' }}>
              <CheckCircle2 size={22} />
            </div>
            <div>
              <div style={{ fontSize: 11.5, fontWeight: 700, color: '#16a34a' }}>ACHIEVED</div>
              <div style={{ fontSize: 26, fontWeight: 800, color: '#0b1f3a' }}>
                {featured.achievedQty.toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Tabs: Current Schemes / Scheme History */}
      <div style={{ display: 'flex', gap: 10 }}>
        <button
          type="button"
          className={`btn ${tab === 'CURRENT' ? 'btn-navy' : 'btn-outline'}`}
          onClick={() => setTab('CURRENT')}
        >
          Current Schemes ({data.currentSchemes.length})
        </button>
        <button
          type="button"
          className={`btn ${tab === 'HISTORY' ? 'btn-navy' : 'btn-outline'}`}
          onClick={() => setTab('HISTORY')}
        >
          Scheme History ({data.schemeHistory.length})
        </button>
      </div>

      {/* Scheme Cards Grid */}
      {visibleList.length === 0 ? (
        <div className="card" style={{ padding: 34, textAlign: 'center', color: '#64748b' }}>
          <Clock size={28} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
          <div>No schemes available in this section yet.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(310px, 1fr))', gap: 16 }}>
          {visibleList.map((scheme) => (
            <div key={scheme._id} className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'start', gap: 10 }}>
                <div>
                  <span className="badge badge-orange">{scheme.badge}</span>
                  <h3 style={{ fontSize: 17, fontWeight: 800, color: '#0b1f3a', marginTop: 6 }}>
                    {scheme.title}
                  </h3>
                </div>
                <span
                  className={`badge ${
                    scheme.statusLabel === 'COMPLETED'
                      ? 'badge-success'
                      : scheme.statusLabel === 'EXPIRED'
                      ? 'badge-danger'
                      : 'badge-info'
                  }`}
                >
                  {scheme.statusLabel}
                </span>
              </div>

              <p style={{ fontSize: 13, color: '#64748b' }}>{scheme.description}</p>

              <div style={{ fontSize: 12, color: '#475569', display: 'flex', alignItems: 'center', gap: 6 }}>
                <Calendar size={14} />
                <span>
                  {formatDate(scheme.startDate)} – {formatDate(scheme.endDate)}
                </span>
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, fontWeight: 700 }}>
                  <span>
                    Achieved: {scheme.achievedQty} / {scheme.targetQty} pcs
                  </span>
                  <span style={{ color: '#ff5722' }}>{scheme.progressPct}%</span>
                </div>
                <div
                  style={{
                    height: 8,
                    background: '#f1f5f9',
                    borderRadius: 999,
                    overflow: 'hidden',
                    marginTop: 6,
                  }}
                >
                  <div
                    style={{
                      width: `${scheme.progressPct}%`,
                      height: '100%',
                      background: '#ff5722',
                      borderRadius: 999,
                    }}
                  />
                </div>
                <div style={{ fontSize: 12, color: '#64748b', marginTop: 6 }}>
                  {scheme.remainingQty} qty remaining
                  {scheme.applicableCategory ? ` • Category: ${scheme.applicableCategory.name}` : ''}
                </div>
              </div>

              <div
                style={{
                  background: '#f8fafc',
                  borderRadius: 12,
                  padding: '10px 12px',
                  fontSize: 12.5,
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ fontWeight: 800, color: '#0b1f3a' }}>Reward: {scheme.rewardTitle}</div>
                <div style={{ color: '#64748b', marginTop: 2 }}>{scheme.rewardDescription}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
