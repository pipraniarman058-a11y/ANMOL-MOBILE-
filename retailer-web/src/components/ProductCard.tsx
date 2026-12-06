import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, PackageCheck, Heart } from 'lucide-react';
import { Product } from '../types';
import { resolveImageUrl } from '../api/client';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { formatCurrency } from '../utils/categoryVisuals';

interface ProductCardProps {
  product: Product;
  badgeText?: string;
}

export function ProductCard({ product, badgeText }: ProductCardProps) {
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [adding, setAdding] = useState(false);

  const imgSrc = resolveImageUrl(product.images?.[0]?.url);
  const marginPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const outOfStock = product.stock <= 0;
  const saved = isWishlisted(product._id);

  async function handleAdd(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock || adding) return;
    setAdding(true);
    await addToCart(product, product.minOrderQty || 1);
    setAdding(false);
  }

  function handleWishlist(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(product);
  }

  return (
    <Link to={`/products/${product._id}`} className="product-card">
      <div className="product-thumb">
        {imgSrc ? (
          <img src={imgSrc} alt={product.name} loading="lazy" />
        ) : (
          <div style={{ color: '#94a3b8', fontSize: 12, fontWeight: 700 }}>ANMOL MOBILE</div>
        )}
        {(badgeText || marginPct > 0) && (
          <span
            className="badge badge-orange"
            style={{
              position: 'absolute',
              top: 10,
              left: 10,
              background: badgeText ? '#0b1f3a' : '#ff5722',
              color: '#fff',
            }}
          >
            {badgeText || `${marginPct}% OFF`}
          </span>
        )}
        <button
          type="button"
          onClick={handleWishlist}
          aria-label="Toggle wishlist"
          style={{
            position: 'absolute',
            top: 9,
            right: 9,
            width: 32,
            height: 32,
            borderRadius: 999,
            border: '1px solid #e2e8f0',
            background: 'rgba(255,255,255,0.92)',
            display: 'grid',
            placeItems: 'center',
            cursor: 'pointer',
          }}
        >
          <Heart size={15} color={saved ? '#ef4444' : '#0b1f3a'} fill={saved ? '#ef4444' : 'none'} />
        </button>
      </div>

      <div className="product-body">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>{product.brand}</span>
          <span style={{ fontSize: 10.5, color: '#94a3b8' }}>MOQ: {product.minOrderQty}</span>
        </div>

        <div className="product-title">{product.name}</div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2 }}>
          <strong style={{ fontSize: 17, color: '#0b1f3a', fontWeight: 800 }}>
            {formatCurrency(product.wholesalePrice)}
          </strong>
          {product.mrp > product.wholesalePrice && (
            <span style={{ fontSize: 12, color: '#94a3b8', textDecoration: 'line-through' }}>
              {formatCurrency(product.mrp)}
            </span>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontSize: 11.5,
            fontWeight: 600,
            color: outOfStock ? '#dc2626' : '#16a34a',
          }}
        >
          <PackageCheck size={13} />
          <span>{outOfStock ? 'Out of stock' : `${product.stock} ${product.unit || 'pcs'} ready`}</span>
        </div>

        <button
          type="button"
          className={`btn ${outOfStock ? 'btn-outline' : 'btn-primary'}`}
          style={{ marginTop: 'auto', width: '100%', padding: '9px 10px', fontSize: 12.5 }}
          disabled={outOfStock || adding}
          onClick={handleAdd}
        >
          <ShoppingCart size={14} />
          <span>
            {outOfStock
              ? 'Unavailable'
              : adding
              ? 'Adding...'
              : `Add (${product.minOrderQty || 1}+)`}
          </span>
        </button>
      </div>
    </Link>
  );
}
