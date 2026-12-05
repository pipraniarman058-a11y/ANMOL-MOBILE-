import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, Trash2, AlertCircle, ArrowRight } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { resolveImageUrl } from '../api/client';
import { formatCurrency } from '../utils/categoryVisuals';

export function CartPage() {
  const { cart, loading, updateCartItem, removeCartItem } = useCart();
  const navigate = useNavigate();

  const threshold = cart.freeShippingThreshold ?? 5000;
  const remainingForFree = Math.max(0, threshold - cart.subtotal);

  if (loading && cart.items.length === 0) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading your wholesale cart...
      </div>
    );
  }

  if (cart.items.length === 0) {
    return (
      <div className="card" style={{ padding: 48, textAlign: 'center', display: 'grid', gap: 14, justifyItems: 'center' }}>
        <div className="quick-action-icon" style={{ width: 64, height: 64, background: '#fff1ec', color: '#ff5722' }}>
          <ShoppingBag size={30} />
        </div>
        <h1 style={{ fontSize: 21, fontWeight: 800, color: '#0b1f3a' }}>Your Wholesale Cart is Empty</h1>
        <p style={{ fontSize: 13.5, color: '#64748b', maxWidth: 420 }}>
          Add mobile accessories meeting MOQ requirements to unlock wholesale GST billing, Razorpay, Cash, or Udhaar checkout.
        </p>
        <Link to="/products" className="btn btn-primary">
          Browse Wholesale Catalog
        </Link>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <h1 className="section-title">
          <span className="section-accent-bar" />
          <span>Wholesale Cart ({cart.totalUnits} units)</span>
        </h1>
      </div>

      {/* Free Freight Banner */}
      <div
        className="card"
        style={{
          padding: '12px 16px',
          background: remainingForFree === 0 ? '#dcfce7' : '#fff7ed',
          borderColor: remainingForFree === 0 ? '#86efac' : '#fed7aa',
          fontSize: 13,
          fontWeight: 700,
          color: remainingForFree === 0 ? '#166534' : '#9a3412',
        }}
      >
        {remainingForFree === 0
          ? 'Free Wholesale Freight unlocked on this order!'
          : `Add ${formatCurrency(remainingForFree)} more to unlock FREE shipping (otherwise ₹150 flat freight).`}
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        {/* Items */}
        <div style={{ display: 'grid', gap: 12, gridColumn: 'span 1' }}>
          {cart.items.map((item) => {
            const p = item.product;
            const img = resolveImageUrl(p.images?.[0]?.url);
            const moq = Math.max(1, p.minOrderQty || 1);
            return (
              <div
                key={p._id}
                className="card"
                style={{ padding: 14, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}
              >
                <Link
                  to={`/products/${p._id}`}
                  style={{
                    width: 78,
                    height: 78,
                    borderRadius: 12,
                    background: '#f8fafc',
                    overflow: 'hidden',
                    flexShrink: 0,
                    display: 'grid',
                    placeItems: 'center',
                  }}
                >
                  {img ? (
                    <img src={img} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <span style={{ fontSize: 11, color: '#94a3b8' }}>IMG</span>
                  )}
                </Link>

                <div style={{ flex: '1 1 200px' }}>
                  <Link to={`/products/${p._id}`} style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 14.5 }}>
                    {p.name}
                  </Link>
                  <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                    {formatCurrency(p.wholesalePrice)} × {item.quantity} {p.unit || 'pcs'} • GST {p.gstPercent}%
                  </div>
                  {(!item.moqMet || !item.inStock) && (
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 4,
                        fontSize: 11.5,
                        color: '#dc2626',
                        fontWeight: 700,
                        marginTop: 4,
                      }}
                    >
                      <AlertCircle size={13} />
                      <span>
                        {!item.inStock ? `Only ${p.stock} left in stock` : `Minimum order qty: ${moq}`}
                      </span>
                    </div>
                  )}
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      border: '1px solid #cbd5e1',
                      borderRadius: 10,
                    }}
                  >
                    <button
                      type="button"
                      style={{ width: 32, height: 32, border: 'none', background: 'none', fontWeight: 800, cursor: 'pointer' }}
                      onClick={() =>
                        item.quantity <= moq ? removeCartItem(p._id) : updateCartItem(p._id, item.quantity - 1)
                      }
                    >
                      -
                    </button>
                    <span style={{ minWidth: 32, textAlign: 'center', fontWeight: 700, fontSize: 13 }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      style={{ width: 32, height: 32, border: 'none', background: 'none', fontWeight: 800, cursor: 'pointer' }}
                      onClick={() => updateCartItem(p._id, item.quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <div style={{ minWidth: 82, textAlign: 'right', fontWeight: 800, color: '#0b1f3a' }}>
                    {formatCurrency(item.lineTotal)}
                  </div>

                  <button
                    type="button"
                    className="btn btn-outline"
                    style={{ padding: 7, color: '#dc2626' }}
                    onClick={() => removeCartItem(p._id)}
                    aria-label="Remove item"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Order Summary */}
        <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0b1f3a' }}>Invoice Summary</h2>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: '#475569' }}>
            <span>Subtotal ({cart.totalUnits} pcs)</span>
            <strong>{formatCurrency(cart.subtotal)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: '#475569' }}>
            <span>GST Total</span>
            <strong>{formatCurrency(cart.gstAmount)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, color: '#475569' }}>
            <span>Wholesale Freight</span>
            <strong>{cart.shippingFee === 0 ? 'FREE' : formatCurrency(cart.shippingFee)}</strong>
          </div>
          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 18, fontWeight: 800, color: '#0b1f3a' }}>
            <span>Payable Total</span>
            <span>{formatCurrency(cart.totalAmount)}</span>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', padding: '13px 16px', marginTop: 6 }}
            disabled={cart.hasIssues}
            onClick={() => navigate('/checkout')}
          >
            <span>{cart.hasIssues ? 'Fix Stock / MOQ Issues First' : 'Proceed to Checkout'}</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
