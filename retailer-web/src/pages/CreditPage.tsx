import React, { useEffect, useState } from 'react';
import { Wallet, ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { apiRequest } from '../api/client';
import { CreditAccount, CreditTransaction } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

export function CreditPage() {
  const [account, setAccount] = useState<CreditAccount | null>(null);
  const [transactions, setTransactions] = useState<CreditTransaction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ creditAccount: CreditAccount; transactions: CreditTransaction[] }>('/api/retailer/credit')
      .then((res) => {
        setAccount(res.creditAccount);
        setTransactions(res.transactions || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading Udhaar / Credit Ledger...
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <h1 className="section-title">
        <span className="section-accent-bar" />
        <span>Udhaar / Credit Facility</span>
      </h1>

      <div
        className="card"
        style={{
          padding: 24,
          background: 'linear-gradient(135deg, #061326 0%, #0b1f3a 100%)',
          color: '#fff',
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
          gap: 16,
        }}
      >
        <div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>CREDIT STATUS</div>
          <div style={{ fontSize: 20, fontWeight: 800, marginTop: 4, display: 'flex', alignItems: 'center', gap: 8 }}>
            <Wallet size={20} color="#ff5722" />
            <span>{account?.isEnabled ? account.status : 'NOT ENABLED'}</span>
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>CREDIT LIMIT</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4 }}>
            {formatCurrency(account?.creditLimit || 0)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>USED / OUTSTANDING</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: '#fbbf24' }}>
            {formatCurrency(account?.outstandingBalance || 0)}
          </div>
        </div>
        <div>
          <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)' }}>AVAILABLE LIMIT</div>
          <div style={{ fontSize: 22, fontWeight: 800, marginTop: 4, color: '#4ade80' }}>
            {formatCurrency(account?.availableCredit || 0)}
          </div>
        </div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a', marginBottom: 14 }}>
          Credit Ledger Transactions
        </h2>
        {transactions.length === 0 ? (
          <div style={{ color: '#64748b', fontSize: 13.5 }}>No Udhaar credit transactions recorded yet.</div>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {transactions.map((tx) => {
              const isDebit = tx.type === 'DEBIT';
              return (
                <div
                  key={tx._id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '10px 0',
                    borderBottom: '1px solid #f1f5f9',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {isDebit ? (
                      <ArrowUpRight size={18} color="#dc2626" />
                    ) : (
                      <ArrowDownRight size={18} color="#16a34a" />
                    )}
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 13.5, color: '#0b1f3a' }}>{tx.description}</div>
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        {new Date(tx.createdAt).toLocaleString('en-IN')}
                        {tx.order?.orderNumber ? ` • Order #${tx.order.orderNumber}` : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ color: isDebit ? '#dc2626' : '#16a34a' }}>
                      {isDebit ? '+' : '-'}
                      {formatCurrency(tx.amount)}
                    </strong>
                    <div style={{ fontSize: 11.5, color: '#64748b' }}>
                      Bal: {formatCurrency(tx.balanceAfter)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
