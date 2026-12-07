import React, { useEffect, useState } from 'react';
import { apiRequest, getAdminCache, setAdminCache } from '../api/client';

interface ReportsData {
  salesByStatus: Array<{ _id: string; count: number; amount: number }>;
  salesByMethod: Array<{ _id: string; count: number; amount: number }>;
  topProducts: Array<{
    _id: string;
    name: string;
    sku: string;
    unitsSold: number;
    revenue: number;
  }>;
  lowStock: Array<{ _id: string; name: string; sku: string; stock: number; minOrderQty: number }>;
  outstandingCredit: Array<{
    _id: string;
    creditLimit: number;
    outstandingBalance: number;
    dueDate?: string;
    retailer: { shopName: string; ownerName: string; mobile: string; city: string };
  }>;
}

export function ReportsPage() {
  const cached = getAdminCache<ReportsData>('reports');
  const [data, setData] = useState<ReportsData | null>(cached);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    apiRequest<ReportsData>('/api/admin/reports')
      .then((res) => {
        setData(res);
        setAdminCache('reports', res);
      })
      .catch((err) => {
        if (!cached) alert(err instanceof Error ? err.message : 'Failed to load reports');
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading && !data) return <div className="card">Loading wholesale analytics...</div>;
  if (!data) return null;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Sales, Inventory & Udhaar Reports</h1>
          <p className="page-subtitle">
            Comprehensive B2B wholesale performance & receivables report
          </p>
        </div>
      </div>

      <div className="grid-2" style={{ marginBottom: 20 }}>
        <div className="card">
          <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>
            Sales by Payment Channel
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Payment Method</th>
                  <th>Orders</th>
                  <th>Total Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.salesByMethod.map((row) => (
                  <tr key={row._id}>
                    <td data-label="Method" style={{ fontWeight: 700 }}>{row._id}</td>
                    <td data-label="Orders">{row.count}</td>
                    <td data-label="Amount">₹{row.amount.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>
            Orders by Fulfillment Stage
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Status</th>
                  <th>Orders</th>
                  <th>Value</th>
                </tr>
              </thead>
              <tbody>
                {data.salesByStatus.map((row) => (
                  <tr key={row._id}>
                    <td data-label="Status" style={{ fontWeight: 700 }}>{row._id}</td>
                    <td data-label="Orders">{row.count}</td>
                    <td data-label="Value">₹{row.amount.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>
            Top Wholesale Products
          </h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Units Sold</th>
                  <th>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {data.topProducts.map((p) => (
                  <tr key={p._id}>
                    <td data-label="Product">
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{p.sku}</div>
                    </td>
                    <td data-label="Units">{p.unitsSold}</td>
                    <td data-label="Revenue" style={{ fontWeight: 700 }}>₹{p.revenue.toLocaleString('en-IN')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <h2 style={{ fontSize: 17, fontWeight: 800, marginBottom: 12 }}>
            Outstanding Udhaar Receivables
          </h2>
          {data.outstandingCredit.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No pending Udhaar balances.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Shop</th>
                    <th>Outstanding</th>
                    <th>Due Date</th>
                  </tr>
                </thead>
                <tbody>
                  {data.outstandingCredit.map((c) => (
                    <tr key={c._id}>
                      <td data-label="Shop">
                        <div style={{ fontWeight: 700 }}>{c.retailer?.shopName}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                          {c.retailer?.city} • {c.retailer?.mobile}
                        </div>
                      </td>
                      <td data-label="Outstanding" style={{ fontWeight: 800, color: 'var(--danger)' }}>
                        ₹{c.outstandingBalance.toLocaleString('en-IN')}
                      </td>
                      <td data-label="Due Date">{c.dueDate ? new Date(c.dueDate).toLocaleDateString() : 'Not set'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
