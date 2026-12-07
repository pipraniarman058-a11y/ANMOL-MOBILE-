import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Edit2 } from 'lucide-react';
import { apiRequest, getAdminCache, setAdminCache } from '../api/client';
import { Category } from '../types';

interface AdminScheme {
  _id: string;
  title: string;
  description: string;
  badge: string;
  startDate: string;
  endDate: string;
  targetQty: number;
  rewardTitle: string;
  rewardDescription: string;
  applicableCategory?: Category | null;
  isActive: boolean;
}

const emptyScheme = {
  title: '',
  description: '',
  badge: 'ACTIVE SCHEME',
  startDate: new Date().toISOString().slice(0, 10),
  endDate: new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10),
  targetQty: '100',
  rewardTitle: '',
  rewardDescription: '',
  applicableCategory: '',
  isActive: true,
};

export function SchemesPage() {
  const cachedSchemes = getAdminCache<AdminScheme[]>('schemes');
  const cachedCats = getAdminCache<Category[]>('categories');
  const [schemes, setSchemes] = useState<AdminScheme[]>(cachedSchemes || []);
  const [categories, setCategories] = useState<Category[]>(cachedCats || []);
  const [loading, setLoading] = useState(!cachedSchemes);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminScheme | null>(null);
  const [form, setForm] = useState(emptyScheme);
  const [saving, setSaving] = useState(false);

  async function loadAll() {
    if (schemes.length === 0) setLoading(true);
    try {
      const [schRes, catRes] = await Promise.all([
        apiRequest<{ schemes: AdminScheme[] }>('/api/admin/schemes'),
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setSchemes(schRes.schemes);
      setCategories(catRes.categories);
      setAdminCache('schemes', schRes.schemes);
      setAdminCache('categories', catRes.categories);
    } catch (err) {
      if (schemes.length === 0) {
        alert(err instanceof Error ? err.message : 'Failed to load schemes');
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAll();
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(emptyScheme);
    setModalOpen(true);
  }

  function openEdit(s: AdminScheme) {
    setEditing(s);
    setForm({
      title: s.title,
      description: s.description,
      badge: s.badge,
      startDate: s.startDate.slice(0, 10),
      endDate: s.endDate.slice(0, 10),
      targetQty: String(s.targetQty),
      rewardTitle: s.rewardTitle,
      rewardDescription: s.rewardDescription,
      applicableCategory: s.applicableCategory?._id || '',
      isActive: s.isActive,
    });
    setModalOpen(true);
  }

  async function saveScheme(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        targetQty: Number(form.targetQty),
        applicableCategory: form.applicableCategory || null,
      };
      if (editing) {
        await apiRequest(`/api/admin/schemes/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/schemes', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to save scheme');
    } finally {
      setSaving(false);
    }
  }

  async function deleteScheme(id: string) {
    if (!window.confirm('Delete this retailer scheme?')) return;
    try {
      await apiRequest(`/api/admin/schemes/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Retailer Target Schemes</h1>
          <p className="page-subtitle">
            Create quantity-based wholesale incentive schemes visible in Retailers' Schemes tab
          </p>
        </div>
        <button className="btn btn-primary" onClick={openCreate}>
          <Plus size={16} />
          <span>Create Scheme</span>
        </button>
      </div>

      <div className="card">
        {loading ? (
          <p>Loading schemes...</p>
        ) : schemes.length === 0 ? (
          <p style={{ color: 'var(--text-muted)' }}>No schemes created yet.</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Scheme</th>
                  <th>Period</th>
                  <th>Target Qty</th>
                  <th>Reward</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {schemes.map((s) => (
                  <tr key={s._id}>
                    <td data-label="Scheme">
                      <div style={{ fontWeight: 700 }}>{s.title}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                        {s.applicableCategory?.name || 'All Categories'}
                      </div>
                    </td>
                    <td data-label="Period">
                      {new Date(s.startDate).toLocaleDateString()} —{' '}
                      {new Date(s.endDate).toLocaleDateString()}
                    </td>
                    <td data-label="Target Qty" style={{ fontWeight: 800 }}>{s.targetQty} pcs</td>
                    <td data-label="Reward">{s.rewardTitle}</td>
                    <td data-label="Status">
                      <span className={`badge ${s.isActive ? 'badge-success' : 'badge-neutral'}`}>
                        {s.isActive ? 'ACTIVE' : 'ENDED'}
                      </span>
                    </td>
                    <td data-label="Actions">
                      <div style={{ display: 'flex', gap: 6 }}>
                        <button className="btn btn-outline btn-sm" onClick={() => openEdit(s)}>
                          <Edit2 size={14} />
                        </button>
                        <button className="btn btn-danger btn-sm" onClick={() => deleteScheme(s._id)}>
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>
              {editing ? 'Edit Scheme' : 'Create Retailer Scheme'}
            </h2>
            <form onSubmit={saveScheme} className="form-grid">
              <div className="form-field full">
                <label className="form-label">Scheme Title</label>
                <input
                  required
                  className="input"
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Badge</label>
                <input
                  className="input"
                  value={form.badge}
                  onChange={(e) => setForm((f) => ({ ...f, badge: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Target Quantity (pcs)</label>
                <input
                  type="number"
                  min={1}
                  required
                  className="input"
                  value={form.targetQty}
                  onChange={(e) => setForm((f) => ({ ...f, targetQty: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Start Date</label>
                <input
                  type="date"
                  required
                  className="input"
                  value={form.startDate}
                  onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">End Date</label>
                <input
                  type="date"
                  required
                  className="input"
                  value={form.endDate}
                  onChange={(e) => setForm((f) => ({ ...f, endDate: e.target.value }))}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Applicable Category (Optional)</label>
                <select
                  className="select"
                  value={form.applicableCategory}
                  onChange={(e) => setForm((f) => ({ ...f, applicableCategory: e.target.value }))}
                >
                  <option value="">All Categories</option>
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-field full">
                <label className="form-label">Reward Title</label>
                <input
                  required
                  className="input"
                  value={form.rewardTitle}
                  onChange={(e) => setForm((f) => ({ ...f, rewardTitle: e.target.value }))}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Reward Description</label>
                <textarea
                  rows={2}
                  required
                  className="textarea"
                  value={form.rewardDescription}
                  onChange={(e) => setForm((f) => ({ ...f, rewardDescription: e.target.value }))}
                />
              </div>
              <div className="form-field full">
                <label className="form-label">Scheme Description</label>
                <textarea
                  rows={2}
                  required
                  className="textarea"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>
              <div className="form-field full">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  />
                  Active Scheme
                </label>
              </div>
              <div
                className="form-field full"
                style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? 'Saving...' : 'Save Scheme'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
