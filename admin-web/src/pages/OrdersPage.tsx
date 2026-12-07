import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, downloadAdminOrderPdf, getAdminCache, setAdminCache } from '../api/client';
import { Order } from '../types';

const STATUS_OPTIONS = [
  'PENDING',
  'CONFIRMED',
  'PACKED',
  'SHIPPED',
  'DELIVERED',
  'CANCELLED',
] as const;

export function OrdersPage() {
  const cachedOrders = getAdminCache<Order[]>('orders_ALL');
  const [orders, setOrders] = useState<Order[]>(cachedOrders || []);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [paymentFilter, setPaymentFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(!cachedOrders);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadOrders = useCallback(async () => {
    if (orders.length === 0) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (paymentFilter !== 'ALL') qs.set('paymentMethod', paymentFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await apiRequest<{ orders: Order[] }>(`/api/admin/orders?${qs.toString()}`);
      setOrders(res.orders);
      if (statusFilter === 'ALL' && paymentFilter === 'ALL' && !debouncedSearch) {
        setAdminCache('orders_ALL', res.orders);
      }
    } catch (err) {
      if (orders.length === 0) {
        alert(err instanceof Error ? err.message : 'Failed to load orders');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, paymentFilter, debouncedSearch]);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  async function updateStatus(orderId: string, status: Order['orderStatus']) {
    if (updatingStatus) return;
    const note = window.prompt(`Optional note for updating status to ${status}:`, '') || undefined;
    setUpdatingStatus(true);
    try {
      await apiRequest(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, note }),
      });
      await loadOrders();
      setSelectedOrder(null);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update status');
    } finally {
      setUpdatingStatus(false);
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Wholesale Orders</h1>
          <p className="page-subtitle">
            Track fulfillment across Pending, Confirmed, Packed, Shipped, Delivered, and Cancelled
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            className="input"
            style={{ flex: 1, minWidth: 200 }}
            placeholder="Search Order Number (e.g. ANM-2026...)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadOrders()}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Order Status</option>
            {STATUS_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
          <select
            className="select"
            value={paymentFilter}
            onChange={(e) => setPaymentFilter(e.target.value)}
          >
            <option value="ALL">All Payment Methods</option>
            <option value="RAZORPAY">Razorpay Online</option>
            <option value="CASH">Cash</option>
            <option value="UDHAAR">Udhaar Credit</option>
          </select>
          <button className="btn btn-navy" onClick={loadOrders}>
            Search
          </button>
        </div>

        {loading ? (
          <p>Loading orders...</p>
        ) : orders.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No orders found.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Retailer</th>
                  <th>Items</th>
                  <th>Total</th>
                  <th>Payment</th>
                  <th>Order Status</th>
                  <th>Manage</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((order) => {
                  const ret = typeof order.retailer === 'object' ? order.retailer : null;
                  return (
                    <tr key={order._id}>
                      <td data-label="Order #">
                        <div style={{ fontWeight: 700 }}>{order.orderNumber}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                          {new Date(order.createdAt).toLocaleString()}
                        </div>
                      </td>
                      <td data-label="Retailer">
                        <div style={{ fontWeight: 600 }}>{ret?.shopName || 'Retailer'}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {ret?.mobile}
                        </div>
                      </td>
                      <td data-label="Items">{order.items.length} SKUs</td>
                      <td data-label="Total" style={{ fontWeight: 800 }}>
                        ₹{order.totalAmount.toLocaleString('en-IN')}
                      </td>
                      <td data-label="Payment">
                        <div>{order.paymentMethod}</div>
                        <span
                          className={`badge ${
                            order.paymentStatus === 'PAID' ? 'badge-success' : 'badge-warning'
                          }`}
                        >
                          {order.paymentStatus}
                        </span>
                      </td>
                      <td data-label="Status">
                        <span className="badge badge-info">{order.orderStatus}</span>
                      </td>
                      <td data-label="Manage">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => setSelectedOrder(order)}
                        >
                          Details & Update
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {selectedOrder && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>
              Order {selectedOrder.orderNumber}
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 14 }}>
              Delivery: {selectedOrder.deliveryAddress.recipientName} (
              {selectedOrder.deliveryAddress.phone}) — {selectedOrder.deliveryAddress.line1},{' '}
              {selectedOrder.deliveryAddress.city}, {selectedOrder.deliveryAddress.state} -{' '}
              {selectedOrder.deliveryAddress.pincode}
            </p>

            <div className="table-wrap" style={{ marginBottom: 16 }}>
              <table>
                <thead>
                  <tr>
                    <th>Item</th>
                    <th>Qty</th>
                    <th>Rate</th>
                    <th>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {selectedOrder.items.map((i, idx) => (
                    <tr key={idx}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{i.name}</div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{i.sku}</div>
                      </td>
                      <td>{i.quantity}</td>
                      <td>₹{i.unitPrice}</td>
                      <td>₹{i.lineTotal.toLocaleString('en-IN')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginBottom: 16, fontSize: 14 }}>
              <strong>Grand Total:</strong> ₹{selectedOrder.totalAmount.toLocaleString('en-IN')}{' '}
              (Products Subtotal ₹{selectedOrder.subtotal.toLocaleString('en-IN')})
            </div>

            <div style={{ marginBottom: 16 }}>
              <div className="form-label" style={{ marginBottom: 8 }}>
                Update Order Status
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {STATUS_OPTIONS.map((st) => (
                  <button
                    key={st}
                    disabled={selectedOrder.orderStatus === st}
                    className={`btn btn-sm ${
                      st === 'CANCELLED' ? 'btn-danger' : 'btn-navy'
                    }`}
                    onClick={() => updateStatus(selectedOrder._id, st)}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-navy"
                  onClick={() => downloadAdminOrderPdf(selectedOrder._id, selectedOrder.orderNumber)}
                >
                  Download ANMOL MOBILE PDF
                </button>
                <a
                  href={`https://wa.me/918487864597?text=${encodeURIComponent(
                    [
                      '*ANMOL MOBILE - ORDER RECORD*',
                      `Order: #${selectedOrder.orderNumber} (${selectedOrder.orderStatus})`,
                      `Retailer: ${typeof selectedOrder.retailer === 'object' ? `${selectedOrder.retailer.shopName} (${selectedOrder.retailer.mobile})` : selectedOrder.deliveryAddress.recipientName}`,
                      `Payment: ${selectedOrder.paymentMethod} (${selectedOrder.paymentStatus})`,
                      ...selectedOrder.items.map(
                        (it, idx) => `${idx + 1}. ${it.name} (${it.sku}) x ${it.quantity} = Rs.${it.lineSubtotal}`
                      ),
                      `Grand Total: Rs.${selectedOrder.totalAmount.toLocaleString('en-IN')}`,
                    ].join('\n')
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn"
                  style={{ background: '#16a34a', color: '#fff' }}
                >
                  Send to Admin WhatsApp (8487864597)
                </a>
              </div>
              <button className="btn btn-outline" onClick={() => setSelectedOrder(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
