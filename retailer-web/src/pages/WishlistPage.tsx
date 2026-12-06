import React from 'react';
import { Link } from 'react-router-dom';
import { Heart } from 'lucide-react';
import { useWishlist } from '../context/WishlistContext';
import { ProductCard } from '../components/ProductCard';

export function WishlistPage() {
  const { items } = useWishlist();

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <div className="section-header" style={{ marginBottom: 0 }}>
        <h1 className="section-title">
          <span className="section-accent-bar" />
          <span>Saved Wishlist ({items.length})</span>
        </h1>
      </div>

      {items.length === 0 ? (
        <div
          className="card"
          style={{
            padding: 48,
            textAlign: 'center',
            display: 'grid',
            gap: 12,
            justifyItems: 'center',
          }}
        >
          <div
            className="quick-action-icon"
            style={{ width: 64, height: 64, background: '#fff1ec', color: '#ff5722' }}
          >
            <Heart size={28} />
          </div>
          <h2 style={{ fontSize: 19, fontWeight: 800, color: '#0b1f3a' }}>No Saved Products Yet</h2>
          <p style={{ fontSize: 13.5, color: '#64748b', maxWidth: 420 }}>
            Tap the heart icon on any wholesale mobile accessory to save it for quick bulk ordering.
          </p>
          <Link to="/products" className="btn btn-primary">
            Explore Products
          </Link>
        </div>
      ) : (
        <div className="product-grid">
          {items.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </div>
  );
}
