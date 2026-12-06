import React, { useEffect, useState } from 'react';
import { Receipt, X } from 'lucide-react';
import { apiRequest } from '../api/client';
import { PaymentRecord } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

interface ReceiptData {
  seller: { name: string; tagline: string; supportPhone: string };
  payment: PaymentRecord & {
    retailer?: { ownerName: string; shopName: string; mobile: string };
  };
}

export function PaymentsPage() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [receipt, setReceipt] = useState<ReceiptData | null>(null);

  useEffect(() => {
    apiRequest<{ payments: PaymentRecord[] }>('/api/retailer/payments')
      .then((res) => setPayments(res.payments || []))
      .finally(() => setLoading(false));
  }, []);

  async function openReceipt(id: string) {
    try {
      const data = await apiRequest<ReceiptData>(`/api/retailer/payments/${id}/receipt`);
      setReceipt(data);
    } catch {
      // ignore
    }
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <h1 className="section-title">
        <span className="section-accent-bar" />
        <span>Payment History & Receipts</span>
      </h1>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          Loading payments...
        </div>
      ) : payments.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          No payment transactions found.
        </div>
      ) : (
        <div style={{ display: 'grid', gap: 12 }}>
          {payments.map((pay) => (
            <div
              key={pay._id}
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
                  Receipt #{pay.receiptNumber}
                </div>
                <div style={{ fontSize: 12.5, color: '#64748b', marginTop: 2 }}>
                  {new Date(pay.paidAt).toLocaleString('en-IN')} • {pay.method}
                  {pay.order?.orderNumber ? ` • Order #${pay.order.orderNumber}` : ''}
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
                <span className="badge badge-success">{pay.status}</span>
                <strong style={{ fontSize: 16, color: '#0b1f3a' }}>{formatCurrency(pay.amount)}</strong>
                <button
                  type="button"
                  className="btn btn-outline"
                  style={{ padding: '7px 12px', fontSize: 12.5 }}
                  onClick={() => openReceipt(pay._id)}
                >
                  <Receipt size={15} /> Receipt
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {receipt && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(6, 19, 38, 0.65)',
            zIndex: 80,
            display: 'grid',
            placeItems: 'center',
            padding: 16,
          }}
        >
          <div className="card" style={{ maxWidth: 440, width: '100%', padding: 24, display: 'grid', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong style={{ fontSize: 17, color: '#0b1f3a' }}>{receipt.seller.name} Receipt</strong>
              <button type="button" className="btn btn-outline" style={{ padding: 6 }} onClick={() => setReceipt(null)}>
                <X size={16} />
              </button>
            </div>
            <div style={{ fontSize: 12.5, color: '#64748b' }}>{receipt.seller.tagline}</div>
            <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0' }} />
            <div style={{ fontSize: 13.5, display: 'grid', gap: 6 }}>
              <div>
                <strong>Receipt No:</strong> {receipt.payment.receiptNumber}
              </div>
              <div>
                <strong>Shop:</strong> {receipt.payment.retailer?.shopName}
              </div>
              <div>
                <strong>Amount Paid:</strong> {formatCurrency(receipt.payment.amount)}
              </div>
              <div>
                <strong>Method:</strong> {receipt.payment.method}
              </div>
              <div>
                <strong>Date:</strong> {new Date(receipt.payment.paidAt).toLocaleString('en-IN')}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
