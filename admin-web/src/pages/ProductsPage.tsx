import React, { useCallback, useEffect, useState } from 'react';
import { Plus, Upload, Trash2, Edit2 } from 'lucide-react';
import { io } from 'socket.io-client';
import {
  apiRequest,
  getAdminCache,
  getStoredTokens,
  resolveImageUrl,
  resolveRawImageUrl,
  setAdminCache,
} from '../api/client';
import { Category, Product } from '../types';

const emptyProductForm = {
  name: '',
  sku: '',
  brand: 'ANMOL',
  category: '',
  description: '',
  wholesalePrice: '',
  mrp: '',
  stock: '100',
  minOrderQty: '5',
  unit: 'pcs',
  isFeatured: false,
  isActive: true,
};

export function ProductsPage() {
  const cachedProducts = getAdminCache<Product[]>('products_ALL');
  const cachedCategories = getAdminCache<Category[]>('categories');
  const [products, setProducts] = useState<Product[]>(cachedProducts || []);
  const [categories, setCategories] = useState<Category[]>(cachedCategories || []);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [catFilter, setCatFilter] = useState('ALL');
  const [loading, setLoading] = useState(!cachedProducts);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [categoryModalOpen, setCategoryModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [form, setForm] = useState(emptyProductForm);
  const [newCategory, setNewCategory] = useState({ name: '', description: '' });
  const [imageFiles, setImageFiles] = useState<FileList | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<string>('');

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedSearch(search.trim()), 280);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadAll = useCallback(async () => {
    if (products.length === 0) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (catFilter !== 'ALL') qs.set('category', catFilter);
      if (debouncedSearch) qs.set('search', debouncedSearch);

      const [prodRes, catRes] = await Promise.all([
        apiRequest<{ products: Product[] }>(`/api/admin/products?${qs.toString()}`),
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
      if (catFilter === 'ALL' && !debouncedSearch) {
        setAdminCache('products_ALL', prodRes.products);
        setAdminCache('categories', catRes.categories);
      }
    } catch (err) {
      if (products.length === 0) {
        alert(err instanceof Error ? err.message : 'Failed to load catalog');
      }
    } finally {
      setLoading(false);
    }
  }, [catFilter, debouncedSearch]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const { accessToken } = getStoredTokens();
    if (!accessToken) return;
    const socket = io(import.meta.env.VITE_API_URL || '/', {
      auth: { token: accessToken },
      transports: ['websocket', 'polling'],
    });
    socket.on('product:created', ({ product }: { product: Product }) => {
      setProducts((prev) => (prev.some((p) => p._id === product._id) ? prev : [product, ...prev]));
    });
    socket.on('product:updated', ({ product }: { product: Product }) => {
      setProducts((prev) => prev.map((p) => (p._id === product._id ? product : p)));
    });
    socket.on('product:deleted', ({ productId }: { productId: string }) => {
      setProducts((prev) => prev.filter((p) => p._id !== productId));
    });
    socket.on('products:cleared', () => {
      setProducts([]);
    });
    return () => {
      socket.disconnect();
    };
  }, []);

  function openCreate() {
    setEditingProduct(null);
    setForm({
      ...emptyProductForm,
      category: categories[0]?._id || '',
    });
    setImageFiles(null);
    setProductModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditingProduct(p);
    setForm({
      name: p.name,
      sku: p.sku,
      brand: p.brand,
      category: typeof p.category === 'object' ? p.category._id : p.category,
      description: p.description,
      wholesalePrice: String(p.wholesalePrice),
      mrp: String(p.mrp),
      stock: String(p.stock),
      minOrderQty: String(p.minOrderQty),
      unit: p.unit,
      isFeatured: p.isFeatured,
      isActive: p.isActive,
    });
    setImageFiles(null);
    setProductModalOpen(true);
  }

  async function saveProduct(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setUploadProgress('Saving product...');
    try {
      const payload = {
        ...form,
        wholesalePrice: Number(form.wholesalePrice),
        mrp: Number(form.mrp),
        gstPercent: 0,
        stock: Number(form.stock),
        minOrderQty: Number(form.minOrderQty),
      };

      let savedProduct: Product;
      if (editingProduct) {
        const res = await apiRequest<{ product: Product }>(`/api/admin/products/${editingProduct._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        savedProduct = res.product;
      } else {
        const res = await apiRequest<{ product: Product }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedProduct = res.product;
        setEditingProduct(savedProduct);
      }

      if (imageFiles && imageFiles.length > 0) {
        const allFiles = Array.from(imageFiles);
        const batchSize = 3;
        for (let i = 0; i < allFiles.length; i += batchSize) {
          const chunk = allFiles.slice(i, i + batchSize);
          setUploadProgress(
            `Uploading images ${i + 1}-${Math.min(allFiles.length, i + chunk.length)} of ${allFiles.length}...`
          );
          const fd = new FormData();
          chunk.forEach((f) => fd.append('images', f));
          await apiRequest(`/api/admin/products/${savedProduct._id}/images`, {
            method: 'POST',
            body: fd,
          });
        }
      }

      setImageFiles(null);
      setProductModalOpen(false);
      await loadAll();
    } catch (err) {
      alert(
        err instanceof Error
          ? `${err.message} (You can safely click Save Product again to retry remaining images.)`
          : 'Failed to save product'
      );
    } finally {
      setUploadProgress('');
      setSaving(false);
    }
  }

  async function deleteProduct(id: string) {
    if (!window.confirm('Delete this wholesale SKU permanently?')) return;
    try {
      await apiRequest(`/api/admin/products/${id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  async function deleteAllProducts() {
    if (
      !window.confirm(
        `Remove ALL ${products.length} products from the catalog? Categories will remain untouched.`
      )
    ) {
      return;
    }
    try {
      await apiRequest('/api/admin/products?confirm=ALL', { method: 'DELETE' });
      setProducts([]);
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to clear products');
    }
  }

  async function createCategory(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify(newCategory),
      });
      setNewCategory({ name: '', description: '' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to create category');
    }
  }

  async function renameCategory(c: Category) {
    const nextName = window.prompt('Edit category name:', c.name);
    if (!nextName || !nextName.trim()) return;
    try {
      await apiRequest(`/api/admin/categories/${c._id}`, {
        method: 'PUT',
        body: JSON.stringify({ name: nextName.trim() }),
      });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Failed to update category');
    }
  }

  async function removeCategory(c: Category) {
    if (!window.confirm(`Delete category "${c.name}"?`)) return;
    try {
      await apiRequest(`/api/admin/categories/${c._id}`, { method: 'DELETE' });
      await loadAll();
    } catch (err) {
      alert(err instanceof Error ? err.message : 'Cannot delete category');
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Wholesale Catalog & Inventory</h1>
          <p className="page-subtitle">
            Manage ANMOL MOBILE categories, wholesale rates, stock levels, and MOQs
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {products.length > 0 && (
            <button
              className="btn btn-outline"
              style={{ color: '#dc2626', borderColor: '#fecaca' }}
              onClick={deleteAllProducts}
            >
              <Trash2 size={15} />
              <span>Remove All Products</span>
            </button>
          )}
          <button className="btn btn-outline" onClick={() => setCategoryModalOpen(true)}>
            Manage Categories
          </button>
          <button className="btn btn-primary" onClick={openCreate}>
            <Plus size={16} />
            <span>Add Product</span>
          </button>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            className="input"
            style={{ flex: 1, minWidth: 220 }}
            placeholder="Search by product name, SKU or brand..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadAll()}
          />
          <select
            className="select"
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
          >
            <option value="ALL">All Categories</option>
            {categories.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <button className="btn btn-navy" onClick={loadAll}>
            Filter
          </button>
        </div>

        {loading ? (
          <p>Loading wholesale products...</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Product</th>
                  <th>Category</th>
                  <th>Wholesale</th>
                  <th>MRP</th>
                  <th>MOQ</th>
                  <th>Stock</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map((p) => {
                  const catName = typeof p.category === 'object' ? p.category.name : '—';
                  return (
                    <tr key={p._id}>
                      <td data-label="Product">
                        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          {p.images[0]?.url ? (
                            <img
                              src={resolveImageUrl(p.images[0].url)}
                              alt={p.name}
                              onError={(e) => {
                                const img = e.currentTarget;
                                if (!img.dataset.retried) {
                                  img.dataset.retried = '1';
                                  const fallback = resolveRawImageUrl(p.images[0].url);
                                  if (fallback) img.src = fallback;
                                } else {
                                  img.style.display = 'none';
                                }
                              }}
                              style={{
                                width: 42,
                                height: 42,
                                borderRadius: 8,
                                objectFit: 'cover',
                                border: '1px solid var(--border)',
                              }}
                            />
                          ) : (
                            <div
                              style={{
                                width: 42,
                                height: 42,
                                borderRadius: 8,
                                background: 'var(--navy-900)',
                                color: '#fff',
                                display: 'grid',
                                placeItems: 'center',
                                fontSize: 11,
                                fontWeight: 800,
                              }}
                            >
                              SKU
                            </div>
                          )}
                          <div>
                            <div style={{ fontWeight: 700 }}>{p.name}</div>
                            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                              {p.sku} • {p.brand}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Category">{catName}</td>
                      <td data-label="Wholesale" style={{ fontWeight: 800, color: 'var(--navy-900)' }}>
                        ₹{p.wholesalePrice}
                      </td>
                      <td data-label="MRP" style={{ color: 'var(--text-muted)' }}>₹{p.mrp}</td>
                      <td data-label="MOQ">
                        {p.minOrderQty} {p.unit}
                      </td>
                      <td data-label="Stock">
                        <span
                          className={`badge ${
                            p.stock <= 10
                              ? 'badge-danger'
                              : p.stock <= 30
                              ? 'badge-warning'
                              : 'badge-success'
                          }`}
                        >
                          {p.stock}
                        </span>
                      </td>
                      <td data-label="Status">
                        <span className={`badge ${p.isActive ? 'badge-success' : 'badge-neutral'}`}>
                          {p.isActive ? 'Active' : 'Hidden'}
                        </span>
                      </td>
                      <td data-label="Actions">
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => openEdit(p)}>
                            <Edit2 size={14} />
                          </button>
                          <button
                            className="btn btn-danger btn-sm"
                            onClick={() => deleteProduct(p._id)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {productModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card">
            <h2 style={{ fontSize: 20, fontWeight: 800, marginBottom: 14 }}>
              {editingProduct ? 'Edit Wholesale Product' : 'Add Wholesale Product'}
            </h2>
            <form onSubmit={saveProduct} className="form-grid">
              <div className="form-field full">
                <label className="form-label">Product Name</label>
                <input
                  required
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">SKU Code</label>
                <input
                  required
                  className="input"
                  value={form.sku}
                  onChange={(e) => setForm((f) => ({ ...f, sku: e.target.value.toUpperCase() }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Brand</label>
                <input
                  required
                  className="input"
                  value={form.brand}
                  onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Category</label>
                <select
                  required
                  className="select"
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                >
                  {categories.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label">Wholesale Price (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="input"
                  value={form.wholesalePrice}
                  onChange={(e) => setForm((f) => ({ ...f, wholesalePrice: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">MRP (₹)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  required
                  className="input"
                  value={form.mrp}
                  onChange={(e) => setForm((f) => ({ ...f, mrp: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Stock Quantity</label>
                <input
                  type="number"
                  min={0}
                  required
                  className="input"
                  value={form.stock}
                  onChange={(e) => setForm((f) => ({ ...f, stock: e.target.value }))}
                />
              </div>

              <div className="form-field">
                <label className="form-label">Minimum Order Qty (MOQ)</label>
                <input
                  type="number"
                  min={1}
                  required
                  className="input"
                  value={form.minOrderQty}
                  onChange={(e) => setForm((f) => ({ ...f, minOrderQty: e.target.value }))}
                />
              </div>

              <div className="form-field full">
                <label className="form-label">Description (Optional)</label>
                <textarea
                  rows={3}
                  placeholder="Optional product highlights or specs..."
                  className="textarea"
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                />
              </div>

              <div className="form-field full">
                <label className="form-label">
                  <Upload size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  Upload Product Images (Cloudinary / Storage)
                </label>
                <input
                  type="file"
                  multiple
                  accept="image/*"
                  className="input"
                  onChange={(e) => setImageFiles(e.target.files)}
                />
              </div>

              <div className="form-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={form.isFeatured}
                    onChange={(e) => setForm((f) => ({ ...f, isFeatured: e.target.checked }))}
                  />
                  Featured on Home
                </label>
              </div>

              <div className="form-field">
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={form.isActive}
                    onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
                  />
                  Active in Catalog
                </label>
              </div>

              <div
                className="form-field full"
                style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10 }}
              >
                <button
                  type="button"
                  className="btn btn-outline"
                  onClick={() => setProductModalOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? uploadProgress || 'Saving...' : 'Save Product'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {categoryModalOpen && (
        <div className="modal-backdrop">
          <div className="modal-card" style={{ maxWidth: 540 }}>
            <h2 style={{ fontSize: 19, fontWeight: 800, marginBottom: 14 }}>Manage Categories</h2>
            <form onSubmit={createCategory} style={{ display: 'flex', flexDirection: 'column', gap: 10, marginBottom: 16 }}>
              <div className="form-field">
                <label className="form-label">New Category Name</label>
                <input
                  required
                  className="input"
                  value={newCategory.name}
                  onChange={(e) => setNewCategory((c) => ({ ...c, name: e.target.value }))}
                />
              </div>
              <div className="form-field">
                <label className="form-label">Description</label>
                <textarea
                  rows={2}
                  className="textarea"
                  value={newCategory.description}
                  onChange={(e) =>
                    setNewCategory((c) => ({ ...c, description: e.target.value }))
                  }
                />
              </div>
              <button type="submit" className="btn btn-primary">
                + Add Category
              </button>
            </form>

            <div className="table-wrap" style={{ maxHeight: 260, overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr>
                    <th>Category</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {categories.map((c) => (
                    <tr key={c._id}>
                      <td style={{ fontWeight: 700 }}>{c.name}</td>
                      <td>
                        <div style={{ display: 'flex', gap: 6 }}>
                          <button className="btn btn-outline btn-sm" onClick={() => renameCategory(c)}>
                            Edit
                          </button>
                          <button className="btn btn-danger btn-sm" onClick={() => removeCategory(c)}>
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 14 }}>
              <button className="btn btn-outline" onClick={() => setCategoryModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
