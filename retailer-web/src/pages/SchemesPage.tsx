import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, Trophy, Target, CheckCircle2, Clock, ShoppingCart, Sparkles, Minus, Plus } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Product, RetailerScheme } from '../types';
import { useSocket } from '../context/SocketContext';
import { useCart } from '../context/CartContext';
import { SmartImage } from '../components/SmartImage';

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

function SchemeProductRow({
  scheme,
  product,
  compact = false,
}: {
  scheme: RetailerScheme;
  product: Product;
  compact?: boolean;
}) {
  const { cart, setCartItemQuantity, showToast } = useCart();
  const cartItem = cart.items.find((i) => i.product._id === product._id);
  const inCartQty = cartItem?.quantity || 0;
  const maxStock = Math.max(0, product.stock || 0);

  const [rawQty, setRawQty] = useState<string>(() =>
    String(inCartQty > 0 ? inCartQty : Math.min(Math.max(1, maxStock), 1))
  );
  const [syncing, setSyncing] = useState(false);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (inCartQty > 0) {
      setRawQty(String(inCartQty));
    }
  }, [inCartQty]);

  useEffect(() => {
    return () => {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
    };
  }, []);

  const parsed = Number.parseInt(rawQty, 10);
  const selectedQty =
    Number.isFinite(parsed) && parsed >= 1
      ? maxStock > 0
        ? Math.min(parsed, maxStock)
        : parsed
      : 1;

  const lineTotal = selectedQty * (product.wholesalePrice || 0);
  const projectedAchieved = scheme.achievedQty + selectedQty;
  const projectedPct = Math.min(100, Math.round((projectedAchieved / Math.max(1, scheme.targetQty)) * 100));
  const willComplete = projectedAchieved >= scheme.targetQty;

  async function commitQty(nextQty: number, autoOnly = false) {
    if (maxStock <= 0) {
      showToast(`${product.name} is currently out of stock`, 'error');
      return;
    }
    const clamped = Math.min(maxStock, Math.max(1, Math.floor(nextQty)));
    setRawQty(String(clamped));
    if (autoOnly && inCartQty === 0) return;
    setSyncing(true);
    try {
      await setCartItemQuantity(product, clamped, autoOnly);
    } finally {
      setSyncing(false);
    }
  }

  function handleStep(delta: number) {
    if (maxStock <= 0) return;
    const next = Math.min(maxStock, Math.max(1, selectedQty + delta));
    setRawQty(String(next));
    if (inCartQty > 0) {
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        commitQty(next, true);
      }, 320);
    }
  }

  function handleInputChange(value: string) {
    const cleaned = value.replace(/[^0-9]/g, '');
    setRawQty(cleaned);
    const num = Number.parseInt(cleaned, 10);
    if (inCartQty > 0 && Number.isFinite(num) && num >= 1 && maxStock > 0) {
      const clamped = Math.min(maxStock, num);
      if (debounceRef.current) window.clearTimeout(debounceRef.current);
      debounceRef.current = window.setTimeout(() => {
        commitQty(clamped, true);
      }, 450);
    }
  }

  const fillRemainingQty =
    scheme.remainingQty > 0 && maxStock > 0 ? Math.min(maxStock, scheme.remainingQty) : 0;

  return (
    <div
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: 14,
        padding: compact ? 12 : 14,
        background: '#ffffff',
        display: 'grid',
        gap: 10,
      }}
    >
      <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
        <Link
          to={`/products/${product._id}`}
          style={{
            width: compact ? 58 : 70,
            height: compact ? 58 : 70,
            borderRadius: 12,
            background: '#f8fafc',
            overflow: 'hidden',
            flexShrink: 0,
            border: '1px solid #f1f5f9',
          }}
        >
          <SmartImage
            src={product.images?.[0]?.url}
            alt={product.name}
            widthHint={240}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        </Link>

        <div style={{ flex: '1 1 170px', minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
            <Link
              to={`/products/${product._id}`}
              style={{ fontWeight: 800, fontSize: compact ? 14 : 15, color: '#0b1f3a' }}
            >
              {product.name}
            </Link>
            <span
              className="badge"
              style={{ background: '#ecfdf5', color: '#047857', fontSize: 10, fontWeight: 800 }}
            >
              Any Qty
            </span>
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            {product.sku} • {maxStock > 0 ? `${maxStock} ${product.unit || 'pcs'} in stock` : 'Out of Stock'}
          </div>
          <div style={{ fontSize: 15, fontWeight: 800, color: '#0b1f3a', marginTop: 4 }}>
            ₹{(product.wholesalePrice || 0).toLocaleString('en-IN')}{' '}
            <span style={{ fontSize: 11.5, color: '#64748b', fontWeight: 600 }}>
              / {product.unit || 'pc'}
            </span>
          </div>
        </div>
      </div>

      {/* Flexible Quantity Controls + Auto Presets */}
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          background: '#f8fafc',
          padding: 10,
          borderRadius: 10,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: '#475569' }}>Qty:</span>
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              background: '#fff',
              border: '1px solid #cbd5e1',
              borderRadius: 9,
              overflow: 'hidden',
            }}
          >
            <button
              type="button"
              disabled={maxStock <= 0 || selectedQty <= 1}
              onClick={() => handleStep(-1)}
              aria-label="Decrease scheme quantity"
              style={{
                width: 34,
                height: 34,
                border: 'none',
                background: 'none',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <Minus size={14} />
            </button>
            <input
              type="text"
              inputMode="numeric"
              aria-label={`Quantity for ${product.name}`}
              disabled={maxStock <= 0}
              value={rawQty}
              onChange={(e) => handleInputChange(e.target.value)}
              onBlur={() => {
                if (!rawQty || Number.parseInt(rawQty, 10) < 1) {
                  setRawQty(String(selectedQty));
                }
              }}
              style={{
                width: 58,
                height: 34,
                border: 'none',
                borderLeft: '1px solid #e2e8f0',
                borderRight: '1px solid #e2e8f0',
                textAlign: 'center',
                fontWeight: 800,
                fontSize: 13.5,
                color: '#0b1f3a',
                outline: 'none',
              }}
            />
            <button
              type="button"
              disabled={maxStock <= 0 || selectedQty >= maxStock}
              onClick={() => handleStep(1)}
              aria-label="Increase scheme quantity"
              style={{
                width: 34,
                height: 34,
                border: 'none',
                background: 'none',
                display: 'grid',
                placeItems: 'center',
                cursor: 'pointer',
              }}
            >
              <Plus size={14} />
            </button>
          </div>

          {maxStock > 0 && (
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {[5, 10].map((step) => (
                <button
                  key={step}
                  type="button"
                  onClick={() => handleStep(step)}
                  className="btn btn-outline"
                  style={{ padding: '4px 8px', fontSize: 11, borderRadius: 7 }}
                >
                  +{step}
                </button>
              ))}
              {fillRemainingQty > 0 && (
                <button
                  type="button"
                  onClick={() => commitQty(fillRemainingQty, false)}
                  className="btn btn-outline"
                  style={{
                    padding: '4px 9px',
                    fontSize: 11,
                    borderRadius: 7,
                    borderColor: '#ff5722',
                    color: '#c2410c',
                    fontWeight: 800,
                  }}
                >
                  Auto Fill ({fillRemainingQty})
                </button>
              )}
            </div>
          )}
        </div>

        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Auto Total</div>
          <div style={{ fontSize: 16, fontWeight: 900, color: '#0b1f3a' }}>
            ₹{lineTotal.toLocaleString('en-IN')}
          </div>
        </div>
      </div>

      {/* Auto Projected Scheme Progress */}
      <div style={{ display: 'grid', gap: 5 }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
            fontSize: 11.5,
            fontWeight: 700,
            color: willComplete ? '#15803d' : '#475569',
          }}
        >
          <span>
            Auto Target Preview: {projectedAchieved.toLocaleString('en-IN')} /{' '}
            {scheme.targetQty.toLocaleString('en-IN')} pcs ({projectedPct}%)
          </span>
          {willComplete && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                color: '#15803d',
                fontWeight: 800,
              }}
            >
              <Sparkles size={12} /> Reward Unlocked
            </span>
          )}
        </div>
        <div
          style={{
            height: 6,
            borderRadius: 999,
            background: '#e2e8f0',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${projectedPct}%`,
              background: willComplete ? '#16a34a' : '#ff5722',
              transition: 'width 0.2s ease',
            }}
          />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <button
          type="button"
          disabled={maxStock <= 0 || syncing}
          onClick={() => commitQty(selectedQty, false)}
          className="btn btn-primary"
          style={{ flex: '1 1 160px', justifyContent: 'center' }}
        >
          <ShoppingCart size={15} />
          <span>
            {syncing
              ? 'Updating...'
              : inCartQty > 0
              ? `Update Cart (${selectedQty} ${product.unit || 'pcs'})`
              : `Add ${selectedQty} ${product.unit || 'pcs'} to Cart`}
          </span>
        </button>
        {inCartQty > 0 && (
          <Link to="/cart" className="btn btn-navy" style={{ justifyContent: 'center' }}>
            In Cart ({inCartQty}) → Order
          </Link>
        )}
      </div>
    </div>
  );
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

      {/* Featured Scheme Direct Products with Flexible Auto Quantity */}
      {featured &&
        featured.bucket === 'CURRENT' &&
        Array.isArray(featured.applicableProducts) &&
        featured.applicableProducts.length > 0 && (
          <div className="card" style={{ padding: 18, display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <div>
                <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0b1f3a' }}>
                  Scheme Products — {featured.title}
                </h2>
                <p style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  Jitni quantity chahiye utni select ya type karein — price aur target progress auto calculate hoga
                </p>
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: 12 }}>
              {featured.applicableProducts.map((prod) => (
                <SchemeProductRow key={prod._id} scheme={featured} product={prod} />
              ))}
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

              {tab === 'CURRENT' &&
                Array.isArray(scheme.applicableProducts) &&
                scheme.applicableProducts.length > 0 && (
                  <div style={{ display: 'grid', gap: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 800, color: '#0b1f3a' }}>
                      Eligible Products ({scheme.applicableProducts.length})
                    </div>
                    {scheme.applicableProducts.map((prod) => (
                      <SchemeProductRow key={prod._id} scheme={scheme} product={prod} compact />
                    ))}
                  </div>
                )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
