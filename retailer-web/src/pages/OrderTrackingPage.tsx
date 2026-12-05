import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Circle } from 'lucide-react';
import { apiRequest, resolveImageUrl } from '../api/client';
import { Order } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

const ORDER_STEPS = ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED'];

export function OrderTrackingPage() {
  const { id } = useParams<{ id: string }>();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ order: Order }>(`/api/orders/${id}`)
      .then((res) => setOrder(res.order))
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading order tracking...
      </div>
    );
  }

  if (!order) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center' }}>
        Order not found.
      </div>
    );
  }

  const currentIdx = ORDER_STEPS.indexOf(order.orderStatus);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <Link to="/orders" className="btn btn-outline" style={{ justifySelf: 'start', padding: '8px 14px' }}>
        <ArrowLeft size={16} /> Back to Orders
      </Link>

      <div className="card" style={{ padding: 20, display: 'grid', gap: 16 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h1 style={{ fontSize: 20, fontWeight: 800, color: '#0b1f3a' }}>
              Order #{order.orderNumber}
            </h1>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>
              Placed {new Date(order.createdAt).toLocaleString('en-IN')}
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <span className="badge badge-info">{order.orderStatus}</span>
            <span className="badge badge-orange">
              {order.paymentMethod} • {order.paymentStatus}
            </span>
          </div>
        </div>

        {/* Status Stepper */}
        {order.orderStatus !== 'CANCELLED' ? (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, paddingTop: 6 }}>
            {ORDER_STEPS.map((st, idx) => {
              const reached = idx <= currentIdx;
              return (
                <div key={st} style={{ textAlign: 'center', display: 'grid', gap: 6, justifyItems: 'center' }}>
                  {reached ? <CheckCircle2 size={22} color="#16a34a" /> : <Circle size={22} color="#cbd5e1" />}
                  <span style={{ fontSize: 11, fontWeight: reached ? 800 : 600, color: reached ? '#0b1f3a' : '#94a3b8' }}>
                    {st}
                  </span>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="badge badge-danger">
            Cancelled{order.cancelledReason ? `: ${order.cancelledReason}` : ''}
          </div>
        )}
      </div>

      {/* Items */}
      <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a' }}>Items</h2>
        {order.items.map((item, i) => {
          const thumb = resolveImageUrl(item.imageUrl);
          return (
            <div
              key={`${item.sku}-${i}`}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                paddingBottom: 10,
                borderBottom: '1px solid #f1f5f9',
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 10,
                  background: '#f8fafc',
                  overflow: 'hidden',
                  display: 'grid',
                  placeItems: 'center',
                }}
              >
                {thumb ? (
                  <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                ) : (
                  <span style={{ fontSize: 10, color: '#94a3b8' }}>IMG</span>
                )}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: 14, color: '#0b1f3a' }}>{item.name}</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  SKU: {item.sku} • {item.quantity} × {formatCurrency(item.unitPrice)} (+{item.gstPercent}% GST)
                </div>
              </div>
              <strong style={{ color: '#0b1f3a' }}>{formatCurrency(item.lineTotal)}</strong>
            </div>
          );
        })}

        <div style={{ display: 'grid', gap: 6, marginTop: 4, fontSize: 13.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Subtotal</span>
            <span>{formatCurrency(order.subtotal)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>GST</span>
            <span>{formatCurrency(order.gstAmount)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Freight</span>
            <span>{order.shippingFee === 0 ? 'FREE' : formatCurrency(order.shippingFee)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 17, fontWeight: 800, color: '#0b1f3a' }}>
            <span>Total</span>
            <span>{formatCurrency(order.totalAmount)}</span>
          </div>
        </div>
      </div>

      {/* Delivery & Timeline */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16 }}>
        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0b1f3a', marginBottom: 8 }}>Delivery Address</h3>
          <div style={{ fontSize: 13, color: '#475569' }}>
            <strong>{order.deliveryAddress.recipientName}</strong> ({order.deliveryAddress.label})
            <br />
            {order.deliveryAddress.line1}, {order.deliveryAddress.city}, {order.deliveryAddress.state} -{' '}
            {order.deliveryAddress.pincode}
            <br />
            Phone: {order.deliveryAddress.phone}
          </div>
        </div>

        <div className="card" style={{ padding: 18 }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: '#0b1f3a', marginBottom: 8 }}>Status History</h3>
          <div style={{ display: 'grid', gap: 8 }}>
            {order.statusHistory.map((h, idx) => (
              <div key={idx} style={{ fontSize: 12.5 }}>
                <strong style={{ color: '#0b1f3a' }}>{h.status}</strong>{' '}
                <span style={{ color: '#94a3b8' }}>• {new Date(h.timestamp).toLocaleString('en-IN')}</span>
                {h.note && <div style={{ color: '#64748b' }}>{h.note}</div>}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
