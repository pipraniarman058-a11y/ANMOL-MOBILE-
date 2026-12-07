import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest, getAdminCache, setAdminCache } from '../api/client';
import { Order } from '../types';

interface DashboardData {
  kpis: {
    totalRetailers: number;
    pendingRetailers: number;
    approvedRetailers: number;
    totalProducts: number;
    lowStockCount: number;
    totalOrders: number;
    pendingOrders: number;
    totalSales: number;
    totalCollected: number;
    totalOutstandingUdhaar: number;
    totalCreditLimitExtended: number;
    activeCreditAccounts: number;
  };
  lowStockProducts: Array<{
    _id: string;
    name: string;
    sku: string;
    stock: number;
    minOrderQty: number;
    wholesalePrice: number;
  }>;
  recentOrders: Order[];
}

export function DashboardPage() {
  const cached = getAdminCache<DashboardData>('dashboard');
  const [data, setData] = useState<DashboardData | null>(cached);
  const [loading, setLoading] = useState(!cached);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboard = useCallback(async (manual = false) => {
    if (manual) setRefreshing(true);
    setError('');
    try {
      const res = await apiRequest<DashboardData>('/api/admin/dashboard');
      setData(res);
      setAdminCache('dashboard', res);
    } catch (err) {
      if (!data) {
        setError(err instanceof Error ? err.message : 'Failed to load dashboard');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data]);

  useEffect(() => {
    void loadDashboard(false);
  }, []);

  if (loading && !data) return <div className="card">Loading wholesale dashboard...</div>;
  if (error && !data) return <div className="alert alert-error">{error}</div>;
  if (!data) return null;

  const { kpis } = data;

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Wholesale Command Center</h1>
          <p className="page-subtitle">
            Real-time overview of ANMOL MOBILE retailers, orders, inventory, and udhaar credit
          </p>
        </div>
        <button className="btn btn-outline" onClick={() => loadDashboard(true)} disabled={refreshing}>
          {refreshing ? 'Refreshing...' : 'Refresh Data'}
        </button>
      </div>

      <div className="kpi-grid">
        <div className="card kpi-card">
          <span className="kpi-label">Total Wholesale Sales</span>
          <span className="kpi-value">₹{kpis.totalSales.toLocaleString('en-IN')}</span>
          <span className="kpi-foot">
            Collected: ₹{kpis.totalCollected.toLocaleString('en-IN')}
          </span>
        </div>

        <div className="card kpi-card">
          <span className="kpi-label">Retailers (Pending Approval)</span>
          <span className="kpi-value">
            {kpis.approvedRetailers}{' '}
            <span style={{ fontSize: 15, color: 'var(--orange-500)' }}>
              (+{kpis.pendingRetailers} pending)
            </span>
          </span>
          <span className="kpi-foot">
            <Link to="/retailers" style={{ color: 'var(--orange-500)', fontWeight: 700 }}>
              Review registrations →
            </Link>
          </span>
        </div>

        <div className="card kpi-card">
          <span className="kpi-label">Orders (Active Pipeline)</span>
          <span className="kpi-value">{kpis.totalOrders}</span>
          <span className="kpi-foot">{kpis.pendingOrders} awaiting fulfillment</span>
        </div>

        <div className="card kpi-card">
          <span className="kpi-label">Outstanding Udhaar</span>
          <span className="kpi-value" style={{ color: 'var(--orange-600)' }}>
            ₹{kpis.totalOutstandingUdhaar.toLocaleString('en-IN')}
          </span>
          <span className="kpi-foot">
            {kpis.activeCreditAccounts} active credit lines (₹
            {kpis.totalCreditLimitExtended.toLocaleString('en-IN')} limit)
          </span>
        </div>
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="page-header" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800 }}>Recent Wholesale Orders</h2>
            <Link to="/orders" className="btn btn-outline btn-sm">
              View All
            </Link>
          </div>
          {data.recentOrders.length === 0 ? (
            <p style={{ color: 'var(--text-muted)' }}>No orders placed yet.</p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Order #</th>
                    <th>Shop</th>
                    <th>Total</th>
                    <th>Method</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentOrders.map((order) => {
                    const shop =
                      typeof order.retailer === 'object' ? order.retailer.shopName : 'Retailer';
                    return (
                      <tr key={order._id}>
                        <td data-label="Order #" style={{ fontWeight: 700 }}>{order.orderNumber}</td>
                        <td data-label="Shop">{shop}</td>
                        <td data-label="Total">₹{order.totalAmount.toLocaleString('en-IN')}</td>
                        <td data-label="Method">{order.paymentMethod}</td>
                        <td data-label="Status">
                          <span className="badge badge-info">{order.orderStatus}</span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="card">
          <div className="page-header" style={{ marginBottom: 12 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800 }}>Low Stock Inventory Alerts</h2>
            <Link to="/products" className="btn btn-outline btn-sm">
              Manage Stock
            </Link>
          </div>
          {data.lowStockProducts.length === 0 ? (
            <p style={{ color: 'var(--success)', fontWeight: 600 }}>
              All active SKUs are adequately stocked.
            </p>
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Product</th>
                    <th>SKU</th>
                    <th>Stock</th>
                    <th>MOQ</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lowStockProducts.map((p) => (
                    <tr key={p._id}>
                      <td data-label="Product" style={{ fontWeight: 600 }}>{p.name}</td>
                      <td data-label="SKU">{p.sku}</td>
                      <td data-label="Stock">
                        <span className={`badge ${p.stock <= 5 ? 'badge-danger' : 'badge-warning'}`}>
                          {p.stock} left
                        </span>
                      </td>
                      <td data-label="MOQ">{p.minOrderQty}</td>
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
