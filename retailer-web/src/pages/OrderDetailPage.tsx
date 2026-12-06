import React, { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { ArrowLeft, FileDown, MessageCircle } from 'lucide-react';
import { apiRequest, resolveImageUrl, shareOrDownloadOrderPdf } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Order } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

interface WhatsappPayload {
  adminNumber: string;
  displayPhone: string;
  messageText: string;
  waUrl: string;
  dispatchedViaApi: boolean;
}

export function OrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const { support, retailer } = useAuth();
  const navState = (location.state as { justPlaced?: boolean; whatsappUrl?: string } | null) || null;
  const [order, setOrder] = useState<Order | null>(null);
  const [waInfo, setWaInfo] = useState<WhatsappPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [sharingPdf, setSharingPdf] = useState(false);

  useEffect(() => {
    if (!id) return;
    apiRequest<{ order: Order; whatsappNotification?: WhatsappPayload }>(`/api/orders/${id}`)
      .then((res) => {
        setOrder(res.order);
        if (res.whatsappNotification) setWaInfo(res.whatsappNotification);
      })
      .catch(() => setOrder(null))
      .finally(() => setLoading(false));
  }, [id]);

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading order details...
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

  const adminWaDigits = (support?.whatsapp || '918487864597').replace(/\D/g, '');
  const adminWaLabel = waInfo?.displayPhone || support?.whatsapp || '+91-8487864597';
  const fallbackWaText = [
    '*ANMOL MOBILE - WHOLESALE ORDER*',
    `Order No: #${order.orderNumber}`,
    `Status: ${order.orderStatus} | Payment: ${order.paymentMethod} (${order.paymentStatus})`,
    `Retailer: ${retailer?.shopName || order.deliveryAddress.recipientName} (${retailer?.mobile || order.deliveryAddress.phone})`,
    `Items (${order.items.length}):`,
    ...order.items.map(
      (it, idx) => `${idx + 1}. ${it.name} (${it.sku}) - ${it.quantity} x Rs.${it.unitPrice} = Rs.${it.lineSubtotal}`
    ),
    `Grand Total: Rs.${order.totalAmount.toLocaleString('en-IN')}`,
  ].join('\n');
  const resolvedWaUrl =
    waInfo?.waUrl ||
    navState?.whatsappUrl ||
    `https://wa.me/${adminWaDigits}?text=${encodeURIComponent(fallbackWaText)}`;

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
        <Link to="/orders" className="btn btn-outline" style={{ padding: '8px 14px' }}>
          <ArrowLeft size={16} /> Back to Orders
        </Link>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
          <button
            type="button"
            className="btn"
            style={{ background: '#0b1f3a', color: '#fff', padding: '10px 16px' }}
            disabled={sharingPdf}
            onClick={async () => {
              setSharingPdf(true);
              try {
                await shareOrDownloadOrderPdf(order._id, order.orderNumber);
              } finally {
                setSharingPdf(false);
              }
            }}
          >
            <FileDown size={16} />{' '}
            {sharingPdf ? 'Generating PDF...' : 'Share ANMOL MOBILE PDF'}
          </button>
          <a
            href={resolvedWaUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="btn"
            style={{ background: '#16a34a', color: '#fff', padding: '10px 16px' }}
          >
            <MessageCircle size={16} /> Admin WhatsApp ({adminWaLabel})
          </a>
        </div>
      </div>

      {navState?.justPlaced && (
        <div
          className="card"
          style={{
            padding: 16,
            background: '#f0fdf4',
            borderColor: '#86efac',
            color: '#166534',
            fontSize: 13.5,
            fontWeight: 700,
          }}
        >
          Order #{order.orderNumber} placed! Tap the green button above to send this order &amp; order history directly to Admin WhatsApp ({adminWaLabel}).
        </div>
      )}

      <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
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

        {order.orderStatus === 'CANCELLED' && (
          <div className="badge badge-danger" style={{ justifySelf: 'start' }}>
            Cancelled{order.cancelledReason ? `: ${order.cancelledReason}` : ''}
          </div>
        )}
      </div>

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
                  SKU: {item.sku} • {item.quantity} × {formatCurrency(item.unitPrice)}
                </div>
              </div>
              <strong style={{ color: '#0b1f3a' }}>{formatCurrency(item.lineSubtotal)}</strong>
            </div>
          );
        })}

        <div style={{ display: 'grid', gap: 6, marginTop: 4, fontSize: 13.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Subtotal</span>
            <span>{formatCurrency(order.subtotal)}</span>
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
    </div>
  );
}
