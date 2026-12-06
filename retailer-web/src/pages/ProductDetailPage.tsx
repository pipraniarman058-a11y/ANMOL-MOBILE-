import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ShoppingCart, Zap, PackageCheck, ShieldCheck, Heart } from 'lucide-react';
import { apiRequest, resolveImageUrl } from '../api/client';
import { Product } from '../types';
import { useCart } from '../context/CartContext';
import { useWishlist } from '../context/WishlistContext';
import { useSocket } from '../context/SocketContext';
import { formatCurrency } from '../utils/categoryVisuals';

export function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { addToCart } = useCart();
  const { isWishlisted, toggleWishlist } = useWishlist();
  const { subscribe } = useSocket();

  const [product, setProduct] = useState<Product | null>(null);
  const [selectedImgIdx, setSelectedImgIdx] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    apiRequest<{ product: Product }>(`/api/catalog/products/${id}`)
      .then((res) => {
        setProduct(res.product);
        setQuantity(Math.max(1, res.product.minOrderQty || 1));
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));

    const unsub = subscribe((ev) => {
      if (ev.type === 'product:updated' && ev.product._id === id) {
        if (ev.product.isActive === false) setProduct(null);
        else setProduct(ev.product);
      } else if (ev.type === 'product:deleted' && ev.productId === id) {
        setProduct(null);
      }
    });
    return unsub;
  }, [id, subscribe]);

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading product details...
      </div>
    );
  }

  if (!product) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center' }}>
        <div style={{ fontWeight: 700, color: '#0b1f3a', marginBottom: 12 }}>
          This product is no longer active or available.
        </div>
        <button type="button" className="btn btn-primary" onClick={() => navigate('/products')}>
          Browse Products
        </button>
      </div>
    );
  }

  const images = product.images?.length ? product.images : [{ url: '', publicId: '' }];
  const activeUrl = resolveImageUrl(images[selectedImgIdx]?.url);
  const moq = Math.max(1, product.minOrderQty || 1);
  const outOfStock = product.stock <= 0;
  const marginPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const categoryName =
    typeof product.category === 'object' ? product.category?.name : '';

  async function handleAdd(goCheckout = false) {
    if (!product || outOfStock) return;
    setBusy(true);
    const ok = await addToCart(product, quantity);
    setBusy(false);
    if (ok && goCheckout) navigate('/cart');
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      <button
        type="button"
        className="btn btn-outline"
        style={{ justifySelf: 'start', padding: '8px 14px' }}
        onClick={() => navigate(-1)}
      >
        <ArrowLeft size={16} /> Back
      </button>

      <div
        className="card"
        style={{
          padding: 24,
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))',
          gap: 28,
        }}
      >
        {/* Left: Product Visual */}
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div
            style={{
              height: 360,
              borderRadius: 16,
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              overflow: 'hidden',
              display: 'grid',
              placeItems: 'center',
            }}
          >
            {activeUrl ? (
              <img
                src={activeUrl}
                alt={product.name}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            ) : (
              <span style={{ color: '#94a3b8', fontWeight: 700 }}>ANMOL MOBILE</span>
            )}
          </div>

          {images.length > 1 && (
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {images.map((img, i) => {
                const thumb = resolveImageUrl(img.url);
                return (
                  <button
                    key={img.publicId || i}
                    type="button"
                    onClick={() => setSelectedImgIdx(i)}
                    style={{
                      width: 64,
                      height: 64,
                      borderRadius: 10,
                      overflow: 'hidden',
                      border: i === selectedImgIdx ? '2px solid #ff5722' : '1px solid #cbd5e1',
                      background: '#fff',
                      cursor: 'pointer',
                    }}
                  >
                    {thumb && (
                      <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Wholesale Specs & Ordering */}
        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <span className="badge badge-info">{product.brand}</span>
            {categoryName && <span className="badge badge-orange">{categoryName}</span>}
            <span className="badge" style={{ background: '#f1f5f9', color: '#475569' }}>
              SKU: {product.sku}
            </span>
          </div>

          <h1 style={{ fontSize: 24, fontWeight: 800, color: '#0b1f3a', lineHeight: 1.25 }}>
            {product.name}
          </h1>

          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: 14,
              padding: 16,
              display: 'flex',
              alignItems: 'baseline',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>WHOLESALE RATE</div>
              <div style={{ fontSize: 28, fontWeight: 800, color: '#0b1f3a' }}>
                {formatCurrency(product.wholesalePrice)}
              </div>
            </div>
            {product.mrp > product.wholesalePrice && (
              <div>
                <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>MRP</div>
                <div style={{ fontSize: 16, color: '#94a3b8', textDecoration: 'line-through' }}>
                  {formatCurrency(product.mrp)}
                </div>
              </div>
            )}
            {marginPct > 0 && <span className="badge badge-success">{marginPct}% Retailer Margin</span>}
            <button
              type="button"
              className="btn btn-outline"
              style={{ marginLeft: 'auto', padding: '7px 12px', fontSize: 12.5 }}
              onClick={() => toggleWishlist(product)}
            >
              <Heart
                size={15}
                color={isWishlisted(product._id) ? '#ef4444' : '#0b1f3a'}
                fill={isWishlisted(product._id) ? '#ef4444' : 'none'}
              />
              <span>{isWishlisted(product._id) ? 'Wishlisted' : 'Save'}</span>
            </button>
          </div>

          <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontSize: 13.5, fontWeight: 700 }}>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: outOfStock ? '#dc2626' : '#16a34a' }}>
              <PackageCheck size={16} />
              {outOfStock ? 'Out of stock' : `${product.stock} ${product.unit || 'pcs'} in stock`}
            </span>
            <span style={{ color: '#0b1f3a' }}>
              MOQ: {moq} {product.unit || 'pcs'}
            </span>
          </div>

          <p style={{ fontSize: 14, color: '#475569' }}>{product.description}</p>

          {/* Quantity Stepper */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap', marginTop: 4 }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                border: '1.5px solid #cbd5e1',
                borderRadius: 12,
                overflow: 'hidden',
              }}
            >
              <button
                type="button"
                style={{ width: 40, height: 42, border: 'none', background: '#f8fafc', fontWeight: 800, cursor: 'pointer' }}
                onClick={() => setQuantity((q) => Math.max(moq, q - 1))}
              >
                -
              </button>
              <input
                type="number"
                min={moq}
                max={Math.max(moq, product.stock)}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(moq, Number(e.target.value) || moq))}
                style={{
                  width: 64,
                  height: 42,
                  border: 'none',
                  textAlign: 'center',
                  fontWeight: 800,
                  outline: 'none',
                }}
              />
              <button
                type="button"
                style={{ width: 40, height: 42, border: 'none', background: '#f8fafc', fontWeight: 800, cursor: 'pointer' }}
                onClick={() => setQuantity((q) => Math.min(Math.max(moq, product.stock), q + 1))}
              >
                +
              </button>
            </div>

            <div style={{ fontSize: 13, color: '#475569' }}>
              Line Subtotal:{' '}
              <strong style={{ color: '#0b1f3a', fontSize: 15 }}>
                {formatCurrency(product.wholesalePrice * quantity)}
              </strong>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1, minWidth: 160, padding: '13px 18px' }}
              disabled={outOfStock || busy}
              onClick={() => handleAdd(false)}
            >
              <ShoppingCart size={17} />
              <span>{outOfStock ? 'Out of Stock' : 'Add to Cart'}</span>
            </button>
            <button
              type="button"
              className="btn btn-navy"
              style={{ flex: 1, minWidth: 160, padding: '13px 18px' }}
              disabled={outOfStock || busy}
              onClick={() => handleAdd(true)}
            >
              <Zap size={17} />
              <span>Buy Now</span>
            </button>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: '#64748b',
              marginTop: 4,
            }}
          >
            <ShieldCheck size={16} color="#16a34a" />
            <span>Direct wholesale supply • Free freight on orders above ₹5,000</span>
          </div>

          {product.specifications && Object.keys(product.specifications).length > 0 && (
            <div style={{ marginTop: 10 }}>
              <h3 style={{ fontSize: 14, fontWeight: 800, color: '#0b1f3a', marginBottom: 8 }}>
                Product Specifications
              </h3>
              <div style={{ border: '1px solid #e2e8f0', borderRadius: 12, overflow: 'hidden' }}>
                {Object.entries(product.specifications).map(([k, v]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      padding: '9px 14px',
                      fontSize: 13,
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <span style={{ color: '#64748b', fontWeight: 600 }}>{k}</span>
                    <span style={{ color: '#0b1f3a', fontWeight: 700 }}>{v}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
