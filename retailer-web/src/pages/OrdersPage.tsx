import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Package, ChevronRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { Order } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

export function OrdersPage() {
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
      <div className="section-header" style={{ flexWrap: 'wrap' }}>
        <h1 className="section-title">
          <span className="section-accent-bar" />
          <span>Wholesale Orders</span>
        </h1>
        <select
          className="select"
          style={{ width: 'auto', minWidth: 170 }}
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
              }}
            >
              <div>
                <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 15 }}>
                  Order #{ord.orderNumber}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  {new Date(ord.createdAt).toLocaleString('en-IN')} • {ord.items.length} SKU(s) •{' '}
                  {ord.paymentMethod}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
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
                <ChevronRight size={18} color="#94a3b8" />
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
