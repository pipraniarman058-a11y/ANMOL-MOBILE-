import React, { useCallback, useEffect, useState } from 'react';
import { apiRequest, getAdminCache, setAdminCache } from '../api/client';
import { Retailer } from '../types';

export function RetailersPage() {
  const cached = getAdminCache<Retailer[]>('retailers_ALL');
  const [retailers, setRetailers] = useState<Retailer[]>(cached || []);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creditModal, setCreditModal] = useState<Retailer | null>(null);
  const [creditForm, setCreditForm] = useState({
    isEnabled: false,
    status: 'ACTIVE',
    creditLimit: '0',
    dueDate: '',
    notes: '',
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadRetailers = useCallback(async () => {
    if (retailers.length === 0) setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);
      const res = await apiRequest<{ retailers: Retailer[] }>(
        `/api/admin/retailers?${qs.toString()}`
      );
      setRetailers(res.retailers);
      if (statusFilter === 'ALL' && !debouncedSearch) {
        setAdminCache('retailers_ALL', res.retailers);
      }
    } catch (err) {
      if (retailers.length === 0) {
        setError(err instanceof Error ? err.message : 'Failed to load retailers');
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, debouncedSearch]);

  useEffect(() => {
    void loadRetailers();
  }, [loadRetailers]);

  async function handleStatusChange(id: string, status: 'APPROVED' | 'REJECTED' | 'SUSPENDED') {
    if (busyId) return;
    let rejectionReason: string | undefined;
    if (status === 'REJECTED' || status === 'SUSPENDED') {
      const reason = window.prompt(`Enter reason for ${status.toLowerCase()}:`);
      if (reason === null) return;
      rejectionReason = reason;
    }
    setBusyId(id);
    try {
      await apiRequest(`/api/admin/retailers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, rejectionReason }),
      });
      await loadRetailers();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setBusyId(null);
    }
  }

  function openCreditModal(retailer: Retailer) {
    setCreditModal(retailer);
    setCreditForm({
      isEnabled: retailer.creditAccount?.isEnabled ?? false,
      status: retailer.creditAccount?.status ?? 'ACTIVE',
      creditLimit: String(retailer.creditAccount?.creditLimit ?? 0),
      dueDate: retailer.creditAccount?.dueDate
        ? retailer.creditAccount.dueDate.slice(0, 10)
        : '',
      notes: retailer.creditAccount?.notes ?? '',
    });
  }

  async function saveCreditSettings(e: React.FormEvent) {
    e.preventDefault();
    if (!creditModal) return;
    setSaving(true);
    try {
      await apiRequest(`/api/admin/retailers/${creditModal._id}/credit`, {
        method: 'PATCH',
        body: JSON.stringify({
          isEnabled: creditForm.isEnabled,
          status: creditForm.status,
          creditLimit: Number(creditForm.creditLimit),
          dueDate: creditForm.dueDate ? new Date(creditForm.dueDate).toISOString() : null,
          notes: creditForm.notes,
        }),
      });
      setCreditModal(null);
      await loadRetailers();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update credit settings');
    } finally {
      setSaving(false);
    }
  }

  function statusBadge(status: Retailer['status']) {
    if (status === 'APPROVED') return 'badge-success';
    if (status === 'PENDING') return 'badge-warning';
    return 'badge-danger';
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Retailers & Approval Queue</h1>
          <p className="page-subtitle">
            Approve verified shopkeepers and configure individual Udhaar credit limits
          </p>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search shop name, owner, mobile or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadRetailers()}
          />
          <select
            className="select"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="ALL">All Statuses</option>
            <option value="PENDING">Pending Approval</option>
            <option value="APPROVED">Approved</option>
            <option value="REJECTED">Rejected</option>
            <option value="SUSPENDED">Suspended</option>
          </select>
          <button className="btn btn-navy" onClick={loadRetailers}>
            Search
          </button>
        </div>

        {error && <div className="alert alert-error">{error}</div>}
        {loading ? (
          <p>Loading retailers...</p>
        ) : retailers.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No retailers match the filter.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Shop & Owner</th>
                  <th>Mobile & City</th>
                  <th>Status</th>
                  <th>Udhaar Credit</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {retailers.map((r) => (
                  <tr key={r._id}>
                    <td data-label="Shop & Owner">
                      <div style={{ fontWeight: 700 }}>{r.shopName}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {r.ownerName} • {r.businessType}
                      </div>
                    </td>
                    <td data-label="Mobile & City">
                      <div>{r.mobile}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {r.city}, {r.state}
                      </div>
                    </td>
                    <td data-label="Status">
                      <span className={`badge ${statusBadge(r.status)}`}>{r.status}</span>
                    </td>
                    <td data-label="Udhaar Credit">
                      {r.creditAccount?.isEnabled ? (
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--navy-900)' }}>
                            Limit: ₹{r.creditAccount.creditLimit.toLocaleString('en-IN')}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--orange-600)' }}>
                            Due: ₹{r.creditAccount.outstandingBalance.toLocaleString('en-IN')}
                          </div>
                        </div>
                      ) : (
                        <span className="badge badge-neutral">Disabled</span>
                      )}
                    </td>
                    <td data-label="Actions">
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, justifyContent: 'flex-end' }}>
                        {r.status !== 'APPROVED' && (
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => handleStatusChange(r._id, 'APPROVED')}
                          >
                            Approve
                          </button>
                        )}
                        {r.status === 'PENDING' && (
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => handleStatusChange(r._id, 'REJECTED')}
                          >
                            Reject
                          </button>
                        )}
                        {r.status === 'APPROVED' && (
                          <>
                            <button
                              className="btn btn-navy btn-sm"
                              onClick={() => openCreditModal(r)}
                            >
                              Credit / Udhaar
                            </button>
                            <button
                              className="btn btn-outline btn-sm"
                              onClick={() => handleStatusChange(r._id, 'SUSPENDED')}
                            >
                              Suspend
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {creditModal && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 4 }}>
              Udhaar Credit Settings
            </h2>
            <p style={{ fontSize: 13, color: 'var(--text-muted)', marginBottom: 16 }}>
              {creditModal.shopName} ({creditModal.ownerName})
            </p>

            <form onSubmit={saveCreditSettings} className="form-grid">
              <div className="form-field full">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={creditForm.isEnabled}
                    onChange={(e) =>
                      setCreditForm((f) => ({ ...f, isEnabled: e.target.checked }))
                    }
                  />
                  Enable Udhaar (Credit) Checkout for this Retailer
                </label>
              </div>

              <div className="form-field">
                <label className="form-label">Credit Limit (₹)</label>
                <input
                  type="number"
                  min={0}
                  required
                  className="input"
                  value={creditForm.creditLimit}
                  onChange={(e) => setCreditForm((f) => ({ ...f, creditLimit: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Account Status</label>
                <select
                  className="select"
                  value={creditForm.status}
                  onChange={(e) => setCreditForm((f) => ({ ...f, status: e.target.value }))}
                >
                  <option value="ACTIVE">ACTIVE</option>
                  <option value="FROZEN">FROZEN</option>
                  <option value="CLOSED">CLOSED</option>
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Payment Due Date</label>
                <input
                  type="date"
                  className="input"
                  value={creditForm.dueDate}
                  onChange={(e) => setCreditForm((f) => ({ ...f, dueDate: e.target.value }))}
                />
              </div>

              <div className="form-field full">
                <label className="form-label">Notes</label>
                <textarea
                  rows={2}
                  className="textarea"
                  value={creditForm.notes}
                  onChange={(e) => setCreditForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>

              <div className="form-field full" style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setCreditModal(null)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Credit Settings'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
