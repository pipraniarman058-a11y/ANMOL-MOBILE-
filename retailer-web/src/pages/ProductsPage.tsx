import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { Category, Product } from '../types';
import { useSocket } from '../context/SocketContext';
import { ProductCard } from '../components/ProductCard';

interface ProductsResponse {
  products: Product[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export function ProductsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { subscribe } = useSocket();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const search = searchParams.get('search') || '';
  const category = searchParams.get('category') || '';
  const sort = searchParams.get('sort') || 'newest';
  const featured = searchParams.get('featured') || '';
  const inStock = searchParams.get('inStock') || '';
  const page = Number(searchParams.get('page') || '1') || 1;

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(key, value);
    else next.delete(key);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  useEffect(() => {
    apiRequest<{ categories: Category[] }>('/api/catalog/categories')
      .then((res) => setCategories(res.categories || []))
      .catch(() => undefined);
  }, []);

  const loadProducts = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const qs = new URLSearchParams();
        if (search) qs.set('search', search);
        if (category) qs.set('category', category);
        if (sort) qs.set('sort', sort);
        if (featured === 'true') qs.set('featured', 'true');
        if (inStock === 'true') qs.set('inStock', 'true');
        qs.set('page', String(page));
        qs.set('limit', '24');

        const res = await apiRequest<ProductsResponse>(`/api/catalog/products?${qs.toString()}`);
        setProducts(res.products || []);
        setTotal(res.pagination?.total || 0);
        setTotalPages(Math.max(1, res.pagination?.totalPages || 1));
      } catch {
        // retain list on transient error
      } finally {
        setLoading(false);
      }
    },
    [search, category, sort, featured, inStock, page]
  );

  useEffect(() => {
    loadProducts();
    const poll = window.setInterval(() => loadProducts(true), 20000);
    const unsub = subscribe((ev) => {
      if (ev.type === 'product:created') {
        loadProducts(true);
      } else if (ev.type === 'product:updated') {
        if (ev.product.isActive === false) {
          setProducts((prev) => prev.filter((p) => p._id !== ev.product._id));
        } else {
          setProducts((prev) => {
            const exists = prev.some((p) => p._id === ev.product._id);
            return exists ? prev.map((p) => (p._id === ev.product._id ? ev.product : p)) : prev;
          });
        }
      } else if (ev.type === 'product:deleted') {
        setProducts((prev) => prev.filter((p) => p._id !== ev.productId));
      }
    });
    return () => {
      window.clearInterval(poll);
      unsub();
    };
  }, [loadProducts, subscribe]);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="card" style={{ padding: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
        <div style={{ flex: '1 1 200px' }}>
          <h1 style={{ fontSize: 19, fontWeight: 800, color: '#0b1f3a' }}>
            Wholesale Product Catalog
          </h1>
          <div style={{ fontSize: 12.5, color: '#64748b' }}>
            {total} active wholesale SKU{total === 1 ? '' : 's'} found
            {search ? ` for "${search}"` : ''}
          </div>
        </div>

        <select
          className="select"
          style={{ width: 'auto', minWidth: 180 }}
          value={category}
          onChange={(e) => updateParam('category', e.target.value)}
        >
          <option value="">All Categories</option>
          {categories.map((c) => (
            <option key={c._id} value={c.slug}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          className="select"
          style={{ width: 'auto', minWidth: 165 }}
          value={sort}
          onChange={(e) => updateParam('sort', e.target.value)}
        >
          <option value="newest">Newest Launching</option>
          <option value="popular">Popular & Featured</option>
          <option value="price_asc">Wholesale Price: Low to High</option>
          <option value="price_desc">Wholesale Price: High to Low</option>
          <option value="name_asc">Name: A to Z</option>
        </select>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={inStock === 'true'}
            onChange={(e) => updateParam('inStock', e.target.checked ? 'true' : '')}
          />
          In Stock Only
        </label>

        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 600 }}>
          <input
            type="checkbox"
            checked={featured === 'true'}
            onChange={(e) => updateParam('featured', e.target.checked ? 'true' : '')}
          />
          Featured Only
        </label>

        {(search || category || featured || inStock) && (
          <button
            type="button"
            className="btn btn-outline"
            style={{ padding: '8px 12px', fontSize: 12.5 }}
            onClick={() => setSearchParams({})}
          >
            Reset Filters
          </button>
        )}
      </div>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          Loading wholesale products...
        </div>
      ) : products.length === 0 ? (
        <div className="card" style={{ padding: 44, textAlign: 'center', color: '#64748b' }}>
          No active products match your filters.
        </div>
      ) : (
        <div className="product-grid">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 10 }}>
          <button
            type="button"
            className="btn btn-outline"
            disabled={page <= 1}
            onClick={() => updateParam('page', String(page - 1))}
          >
            Previous
          </button>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#0b1f3a' }}>
            Page {page} of {totalPages}
          </span>
          <button
            type="button"
            className="btn btn-outline"
            disabled={page >= totalPages}
            onClick={() => updateParam('page', String(page + 1))}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
