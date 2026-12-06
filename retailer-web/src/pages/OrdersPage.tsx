import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ChevronRight, MessageCircle, FileDown } from 'lucide-react';
import { apiRequest, shareOrDownloadOrderPdf } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { Order } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

export function OrdersPage() {
  const { retailer, support } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    const qs = statusFilter ? `?status=${encodeURIComponent(statusFilter)}` : '';
    apiRequest<{ orders: Order[] }>(`/api/orders${qs}`)
      .then((res) => setOrders(res.orders || []))
      .finally(() => setLoading(false));
  }, [statusFilter]);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="section-header" style={{ flexWrap: 'wrap', gap: 10 }}>
        <h1 className="section-title">
          <span className="section-accent-bar" />
          <span>Wholesale Orders</span>
        </h1>
        <select
          className="select"
          style={{ width: 'auto', minWidth: 140, maxWidth: '100%' }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="">All Statuses</option>
          <option value="PENDING">Pending</option>
          <option value="CONFIRMED">Confirmed</option>
          <option value="PACKED">Packed</option>
          <option value="SHIPPED">Shipped</option>
          <option value="DELIVERED">Delivered</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          Loading orders...
        </div>
      ) : orders.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          <Package size={30} style={{ margin: '0 auto 10px', opacity: 0.6 }} />
          <div>No orders found.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {orders.map((ord) => (
            <Link
              key={ord._id}
              to={`/orders/${ord._id}`}
              className="card"
              style={{
                padding: 16,
                display: 'flex',
                flexWrap: 'wrap',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 12,
                width: '100%',
                minWidth: 0,
              }}
            >
              <div style={{ minWidth: 0, flex: '1 1 220px' }}>
                <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 15, overflowWrap: 'anywhere' }}>
                  Order #{ord.orderNumber}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  {new Date(ord.createdAt).toLocaleString('en-IN')} • {ord.items.length} SKU(s) •{' '}
                  {ord.paymentMethod}
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 8,
                  maxWidth: '100%',
                }}
              >
                <span
                  className={`badge ${
                    ord.orderStatus === 'DELIVERED'
                      ? 'badge-success'
                      : ord.orderStatus === 'CANCELLED'
                      ? 'badge-danger'
                      : 'badge-info'
                  }`}
                >
                  {ord.orderStatus}
                </span>
                <span
                  className={`badge ${
                    ord.paymentStatus === 'PAID'
                      ? 'badge-success'
                      : ord.paymentStatus === 'FAILED'
                      ? 'badge-danger'
                      : 'badge-warning'
                  }`}
                >
                  {ord.paymentStatus}
                </span>
                <strong style={{ color: '#0b1f3a', fontSize: 16 }}>
                  {formatCurrency(ord.totalAmount)}
                </strong>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '6px 10px', fontSize: 12, borderRadius: 999 }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    void shareOrDownloadOrderPdf(ord._id, ord.orderNumber);
                  }}
                >
                  <FileDown size={13} /> PDF
                </button>
                <button
                  type="button"
                  className="btn"
                  style={{
                    background: '#16a34a',
                    color: '#fff',
                    padding: '6px 11px',
                    fontSize: 12,
                    borderRadius: 999,
                  }}
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    const adminWaDigits = (support?.whatsapp || '918487864597').replace(/\D/g, '') || '918487864597';
                    const history = orders.filter((o) => o.orderNumber !== ord.orderNumber).slice(0, 5);
                    const text = [
                      '*ANMOL MOBILE - WHOLESALE ORDER*',
                      `Order No: #${ord.orderNumber}`,
                      `Date: ${new Date(ord.createdAt).toLocaleString('en-IN')}`,
                      `Status: ${ord.orderStatus} | Payment: ${ord.paymentMethod} (${ord.paymentStatus})`,
                      `Retailer: ${retailer?.shopName || ord.deliveryAddress.recipientName} (${retailer?.mobile || ord.deliveryAddress.phone})`,
                      ...ord.items.map(
                        (it, idx) => `${idx + 1}. ${it.name} (${it.sku}) - ${it.quantity} x Rs.${it.unitPrice} = Rs.${it.lineSubtotal}`
                      ),
                      `*Grand Total: Rs.${ord.totalAmount.toLocaleString('en-IN')}*`,
                      ...(history.length > 0
                        ? [
                            '',
                            `*Retailer Order History (Total ${orders.length}, Last ${history.length}):*`,
                            ...history.map(
                              (h) => `- #${h.orderNumber} | Rs.${h.totalAmount.toLocaleString('en-IN')} | ${h.paymentMethod} | ${h.orderStatus}`
                            ),
                          ]
                        : []),
                    ].join('\n');
                    window.open(
                      `https://wa.me/${adminWaDigits}?text=${encodeURIComponent(text)}`,
                      '_blank',
                      'noopener,noreferrer'
                    );
                  }}
                >
                  <MessageCircle size={13} /> Admin WhatsApp
                </button>
                <ChevronRight size={18} color="#94a3b8" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
