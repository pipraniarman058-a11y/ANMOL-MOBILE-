import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiRequest } from '../api/client';
import { Category } from '../types';
import { useSocket } from '../context/SocketContext';
import { getCategoryEmoji } from '../utils/categoryVisuals';

export function CategoryPage() {
  const { subscribe } = useSocket();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const loadCategories = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await apiRequest<{ categories: Category[] }>('/api/catalog/categories');
      setCategories(res.categories || []);
    } catch {
      // keep existing state
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCategories();
    const unsub = subscribe((ev) => {
      if (ev.type === 'category:updated') loadCategories(true);
    });
    return unsub;
  }, [loadCategories, subscribe]);

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 800, color: '#0b1f3a' }}>All Categories</h1>
        <p style={{ fontSize: 13, color: '#64748b', marginTop: 2 }}>
          Explore our wholesale mobile accessories categories ({categories.length})
        </p>
      </div>

      {loading ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          Loading categories...
        </div>
      ) : categories.length === 0 ? (
        <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
          No active categories found.
        </div>
      ) : (
        <div className="category-grid">
          {categories.map((cat) => (
            <Link
              key={cat._id}
              to={`/products?category=${encodeURIComponent(cat.slug)}`}
              className="category-tile"
            >
              <div className="category-tile-icon">{getCategoryEmoji(cat.slug || cat.name)}</div>
              <div style={{ fontSize: 13.5, fontWeight: 700, color: '#0b1f3a' }}>{cat.name}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
