import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, getAdminCache, setAdminCache } from '../api/client';
import { PaymentRecord, Retailer, Order } from '../types';

export function PaymentsCreditPage() {
  const cachedPayments = getAdminCache<{ payments: PaymentRecord[]; retailers: Retailer[]; orders: Order[] }>('payments_ALL');
  const [payments, setPayments] = useState<PaymentRecord[]>(cachedPayments?.payments || []);
  const [retailers, setRetailers] = useState<Retailer[]>(cachedPayments?.retailers || []);
  const [orders, setOrders] = useState<Order[]>(cachedPayments?.orders || []);
  const [methodFilter, setMethodFilter] = useState('ALL');
  const [loading, setLoading] = useState(!cachedPayments);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({
    retailerId: '',
    orderId: '',
    amount: '',
    method: 'CASH',
    type: 'UDHAAR_REPAYMENT',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    if (payments.length === 0 && retailers.length === 0) setLoading(true);
    try {
      const qs = methodFilter !== 'ALL' ? `?method=${methodFilter}` : '';
      const [payRes, retRes, ordRes] = await Promise.all([
        apiRequest<{ payments: PaymentRecord[] }>(`/api/admin/payments${qs}`),
        apiRequest<{ retailers: Retailer[] }>('/api/admin/retailers?status=APPROVED'),
        apiRequest<{ orders: Order[] }>('/api/admin/orders'),
      ]);
      setPayments(payRes.payments);
      setRetailers(retRes.retailers);
      setOrders(ordRes.orders);
      if (methodFilter === 'ALL') {
        setAdminCache('payments_ALL', {
          payments: payRes.payments,
          retailers: retRes.retailers,
          orders: ordRes.orders,
        });
      }
      if (!form.retailerId && retRes.retailers[0]) {
        setForm((f) => ({ ...f, retailerId: retRes.retailers[0]._id }));
      }
    } catch (err) {
      if (!cachedPayments) {
        alert(err instanceof Error ? err.message : 'Failed to load payments');
      }
    } finally {
      setLoading(false);
    }
  }, [methodFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  async function recordPayment(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await apiRequest('/api/admin/payments/record', {
        method: 'POST',
        body: JSON.stringify({
          retailerId: form.retailerId,
          orderId: form.orderId || undefined,
          amount: Number(form.amount),
          method: form.method,
          type: form.type,
          notes: form.notes || undefined,
        }),
      });
      setModalOpen(false);
      setForm((f) => ({ ...f, amount: '', orderId: '', notes: '' }));
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSaving(false);
    }
  }

  const retailerOrders = orders.filter((o) => {
    const rid = typeof o.retailer === 'object' ? o.retailer._id : o.retailer;
    return rid === form.retailerId && o.paymentStatus !== 'PAID';
  });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Payments, Receipts & Udhaar</h1>
          <p className="page-subtitle">
            Track online Razorpay settlements, cash collections, and issue official payment receipts
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setModalOpen(true)}>
          + Record Payment & Issue Receipt
        </button>
      </div>

      <div className="card" style={{ marginBottom: 20 }}>
        <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>
          Approved Retailers Udhaar Ledger Summary
        </h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Shop</th>
                <th>Udhaar Enabled</th>
                <th>Credit Limit</th>
                <th>Used / Outstanding</th>
                <th>Due Date</th>
              </tr>
            </thead>
            <tbody>
              {retailers.map((r) => (
                <tr key={r._id}>
                  <td data-label="Shop">
                    <div style={{ fontWeight: 700 }}>{r.shopName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{r.mobile}</div>
                  </td>
                  <td data-label="Udhaar">
                    <span
                      className={`badge ${
                        r.creditAccount?.isEnabled ? 'badge-success' : 'badge-neutral'
                      }`}
                    >
                      {r.creditAccount?.isEnabled ? r.creditAccount.status : 'DISABLED'}
                    </span>
                  </td>
                  <td data-label="Limit">₹{(r.creditAccount?.creditLimit ?? 0).toLocaleString('en-IN')}</td>
                  <td data-label="Due" style={{ fontWeight: 800, color: 'var(--orange-600)' }}>
                    ₹{(r.creditAccount?.outstandingBalance ?? 0).toLocaleString('en-IN')}
                  </td>
                  <td data-label="Due Date">
                    {r.creditAccount?.dueDate
                      ? new Date(r.creditAccount.dueDate).toLocaleDateString()
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div className="toolbar" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 17, fontWeight: 800 }}>Payment Receipts Ledger</h2>
          <select
            className="select"
            value={methodFilter}
            onChange={(e) => setMethodFilter(e.target.value)}
          >
            <option value="ALL">All Payment Channels</option>
            <option value="RAZORPAY">Razorpay Online</option>
            <option value="CASH">Cash</option>
            <option value="UPI">UPI</option>
            <option value="BANK_TRANSFER">Bank Transfer</option>
          </select>
        </div>

        {loading ? (
          <p>Loading payments...</p>
        ) : payments.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No payment receipts recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Receipt #</th>
                  <th>Retailer</th>
                  <th>Type</th>
                  <th>Method</th>
                  <th>Amount</th>
                  <th>Order #</th>
                  <th>Date</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => {
                  const ret = typeof p.retailer === 'object' ? p.retailer : null;
                  const ord = typeof p.order === 'object' ? p.order : null;
                  return (
                    <tr key={p._id}>
                      <td data-label="Receipt #" style={{ fontWeight: 700 }}>{p.receiptNumber}</td>
                      <td data-label="Retailer">{ret?.shopName || 'Retailer'}</td>
                      <td data-label="Type">
                        <span className="badge badge-info">{p.type}</span>
                      </td>
                      <td data-label="Method">{p.method}</td>
                      <td data-label="Amount" style={{ fontWeight: 800, color: 'var(--success)' }}>
                        ₹{p.amount.toLocaleString('en-IN')}
                      </td>
                      <td data-label="Order #">{ord?.orderNumber || 'Account Credit'}</td>
                      <td data-label="Date">{new Date(p.paidAt).toLocaleString()}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 500 }}>
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>
              Record Payment & Issue Receipt
            </h2>
            <form onSubmit={recordPayment} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <div className="form-field">
                <label className="form-label">Retailer</label>
                <select
                  required
                  className="select"
                  value={form.retailerId}
                  onChange={(e) => setForm((f) => ({ ...f, retailerId: e.target.value, orderId: '' }))}
                >
                  {retailers.map((r) => (
                    <option key={r._id} value={r._id}>
                      {r.shopName} ({r.mobile}) — Due ₹{r.creditAccount?.outstandingBalance ?? 0}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Payment Type</label>
                <select
                  className="select"
                  value={form.type}
                  onChange={(e) => setForm((f) => ({ ...f, type: e.target.value }))}
                >
                  <option value="UDHAAR_REPAYMENT">Udhaar Credit Repayment</option>
                  <option value="ORDER_PAYMENT">Order Cash / Direct Payment</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Link to Unpaid Order (Optional)</label>
                <select
                  className="select"
                  value={form.orderId}
                  onChange={(e) => setForm((f) => ({ ...f, orderId: e.target.value }))}
                >
                  <option value="">General Account Payment</option>
                  {retailerOrders.map((o) => (
                    <option key={o._id} value={o._id}>
                      {o.orderNumber} — ₹{o.totalAmount} ({o.paymentMethod})
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label">Amount (₹)</label>
                  <input
                    type="number"
                    min={1}
                    step="0.01"
                    required
                    className="input"
                    value={form.amount}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                  />
                </div>
                <div className="form-field">
                  <label className="form-label">Method</label>
                  <select
                    className="select"
                    value={form.method}
                    onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}
                  >
                    <option value="CASH">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="BANK_TRANSFER">Bank Transfer / NEFT</option>
                  </select>
                </div>
              </div>

              <div className="form-field">
                <label className="form-label">Notes / Reference</label>
                <input
                  className="input"
                  placeholder="UTR number, cash memo, or remarks"
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Issuing...' : 'Record & Issue Receipt'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
