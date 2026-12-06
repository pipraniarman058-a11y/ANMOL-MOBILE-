import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FileDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Gift,
  Wallet,
} from 'lucide-react';
import { apiRequest, downloadCatalogPdf, getWebCache, setWebCache } from '../api/client';
import { Banner, Category, Product } from '../types';
import { useSocket } from '../context/SocketContext';
import { useCart } from '../context/CartContext';
import { ProductCard } from '../components/ProductCard';
import { getCategoryEmoji } from '../utils/categoryVisuals';

interface HomeData {
  banners: Banner[];
  categories: Category[];
  featuredProducts: Product[];
  latestProducts: Product[];
  newLaunchingProducts?: Product[];
  topSellingProducts?: Product[];
  activeSchemesCount: number;
}

export function HomePage() {
  const navigate = useNavigate();
  const { subscribe } = useSocket();
  const { showToast } = useCart();

  const cachedHome = getWebCache<HomeData>('home_data');
  const [home, setHome] = useState<HomeData | null>(cachedHome);
  const [loading, setLoading] = useState(!cachedHome);
  const [bannerIdx, setBannerIdx] = useState(0);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const loadHome = useCallback(async (silent = false) => {
    if (!silent && !home) setLoading(true);
    try {
      const data = await apiRequest<HomeData>('/api/catalog/home');
      setHome(data);
      setWebCache('home_data', data);
    } catch {
      // ignore transient refresh issues
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHome();
    const timer = window.setInterval(() => loadHome(true), 20000);
    const unsub = subscribe(() => {
      loadHome(true);
    });
    return () => {
      window.clearInterval(timer);
      unsub();
    };
  }, [loadHome, subscribe]);

  useEffect(() => {
    const count = home?.banners?.length || 0;
    if (count <= 1) return;
    const t = window.setInterval(() => {
      setBannerIdx((i) => (i + 1) % count);
    }, 5500);
    return () => window.clearInterval(t);
  }, [home?.banners?.length]);

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      await downloadCatalogPdf();
      showToast('Wholesale Catalog PDF downloaded');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'PDF download failed', 'error');
    } finally {
      setDownloadingPdf(false);
    }
  }

  if (loading || !home) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Loading ANMOL MOBILE Wholesale Catalog...
      </div>
    );
  }

  const banners = home.banners || [];
  const activeBanner = banners[bannerIdx % Math.max(1, banners.length)];
  const trending = (home.topSellingProducts || home.featuredProducts || []).slice(0, 8);
  const newArrivals = home.newLaunchingProducts || home.latestProducts || [];
  const bestSelling = home.topSellingProducts || home.featuredProducts || [];
  const specialDeals = [...(home.featuredProducts || [])].sort(
    (a, b) => (b.mrp - b.wholesalePrice) - (a.mrp - a.wholesalePrice)
  );
  const recentlyAdded = home.latestProducts || [];

  return (
    <div className="home-stack">
      {/* Circular Category Icons Strip */}
      <section>
        <div className="category-strip">
          {home.categories.map((cat) => (
            <button
              key={cat._id}
              type="button"
              className="cat-circle-item"
              style={{ background: 'none', border: 'none' }}
              onClick={() => navigate(`/products?category=${encodeURIComponent(cat.slug)}`)}
            >
              <div className="cat-circle-avatar">{getCategoryEmoji(cat.slug || cat.name)}</div>
              <span className="cat-circle-name">{cat.name}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Promotional Slider */}
      {activeBanner && (
        <section>
          <div
            className="hero-slider"
            style={{
              background: `linear-gradient(125deg, #061326 0%, ${activeBanner.accentColor || '#ff5722'} 100%)`,
            }}
          >
            <div style={{ maxWidth: 680 }}>
              <span
                className="badge"
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  color: '#fff',
                  marginBottom: 12,
                }}
              >
                {activeBanner.badge}
              </span>
              <h2 style={{ fontSize: 'clamp(22px, 3vw, 32px)', fontWeight: 800, lineHeight: 1.15 }}>
                {activeBanner.title}
              </h2>
              <p style={{ fontSize: 14, color: 'rgba(255,255,255,0.88)', marginTop: 8 }}>
                {activeBanner.subtitle}
              </p>
            </div>

            <div className="slider-controls">
              <button
                type="button"
                className="btn"
                style={{ background: '#ffffff', color: '#0b1f3a', padding: '10px 18px' }}
                onClick={() => {
                  if (activeBanner.targetScreen === 'Schemes') {
                    navigate('/schemes');
                  } else if (activeBanner.targetCategorySlug) {
                    navigate(`/products?category=${encodeURIComponent(activeBanner.targetCategorySlug)}`);
                  } else {
                    navigate('/products');
                  }
                }}
              >
                <span>SHOP NOW</span>
                <ArrowRight size={16} />
              </button>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <div className="slider-dots">
                  {banners.map((b, idx) => (
                    <button
                      key={b.id}
                      type="button"
                      className={`slider-dot ${idx === bannerIdx ? 'active' : ''}`}
                      onClick={() => setBannerIdx(idx)}
                      aria-label={`Slide ${idx + 1}`}
                    />
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="btn"
                    style={{
                      padding: 7,
                      background: 'rgba(255,255,255,0.18)',
                      color: '#fff',
                      borderRadius: 999,
                    }}
                    onClick={() => setBannerIdx((i) => (i - 1 + banners.length) % banners.length)}
                    aria-label="Previous slide"
                  >
                    <ChevronLeft size={16} />
                  </button>
                  <button
                    type="button"
                    className="btn"
                    style={{
                      padding: 7,
                      background: 'rgba(255,255,255,0.18)',
                      color: '#fff',
                      borderRadius: 999,
                    }}
                    onClick={() => setBannerIdx((i) => (i + 1) % banners.length)}
                    aria-label="Next slide"
                  >
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Quick Wholesale Actions */}
      <section className="quick-actions-grid">
        <button
          type="button"
          className="quick-action-card"
          onClick={handleDownloadPdf}
          disabled={downloadingPdf}
        >
          <div className="quick-action-icon" style={{ background: '#fff1ec', color: '#ff5722' }}>
            <FileDown size={22} />
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, color: '#0b1f3a' }}>Product PDF</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#ff5722' }}>
            {downloadingPdf ? 'Preparing...' : 'Download >'}
          </div>
        </button>

        <Link to="/schemes" className="quick-action-card">
          <div className="quick-action-icon" style={{ background: '#fef3c7', color: '#d97706' }}>
            <Gift size={22} />
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, color: '#0b1f3a' }}>Target Schemes</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#d97706' }}>
            {home.activeSchemesCount} Active &gt;
          </div>
        </Link>

        <Link to="/credit" className="quick-action-card">
          <div className="quick-action-icon" style={{ background: '#0b1f3a', color: '#ffffff' }}>
            <Wallet size={22} />
          </div>
          <div style={{ fontWeight: 800, fontSize: 14, color: '#0b1f3a' }}>Udhaar Credit</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: '#0b1f3a' }}>View Limit &gt;</div>
        </Link>
      </section>

      {trending.length === 0 &&
        newArrivals.length === 0 &&
        bestSelling.length === 0 &&
        specialDeals.length === 0 &&
        recentlyAdded.length === 0 && (
          <section className="card" style={{ padding: 28, textAlign: 'center' }}>
            <h2 style={{ fontSize: 18, fontWeight: 800, color: '#0b1f3a', marginBottom: 6 }}>
              No Products Added Yet
            </h2>
            <p style={{ color: '#64748b', fontSize: 14 }}>
              New wholesale products added by ANMOL MOBILE Admin will appear here live.
            </p>
          </section>
        )}

      {/* Trending Products */}
      {trending.length > 0 && (
        <section>
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-accent-bar" />
              <span>Trending Products</span>
            </h2>
            <Link to="/products?sort=popular" style={{ fontSize: 13, fontWeight: 700, color: '#ff5722' }}>
              View All &gt;
            </Link>
          </div>
          <div className="product-grid">
            {trending.map((product) => (
              <ProductCard key={product._id} product={product} badgeText="TRENDING" />
            ))}
          </div>
        </section>
      )}

      {/* New Arrivals */}
      {newArrivals.length > 0 && (
        <section>
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-accent-bar" />
              <span>New Arrivals</span>
            </h2>
            <Link to="/products?sort=newest" style={{ fontSize: 13, fontWeight: 700, color: '#ff5722' }}>
              Explore All &gt;
            </Link>
          </div>
          <div className="product-grid">
            {newArrivals.map((product) => (
              <ProductCard key={product._id} product={product} badgeText="NEW" />
            ))}
          </div>
        </section>
      )}

      {/* Best-Selling Products */}
      {bestSelling.length > 0 && (
        <section>
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-accent-bar" />
              <span>Best-Selling Products</span>
            </h2>
            <Link to="/products?sort=popular" style={{ fontSize: 13, fontWeight: 700, color: '#ff5722' }}>
              See All &gt;
            </Link>
          </div>
          <div className="product-grid">
            {bestSelling.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Special Wholesale Deals */}
      {specialDeals.length > 0 && (
        <section>
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-accent-bar" />
              <span>Special Wholesale Deals</span>
            </h2>
            <Link to="/products?featured=true" style={{ fontSize: 13, fontWeight: 700, color: '#ff5722' }}>
              Hot Deals &gt;
            </Link>
          </div>
          <div className="product-grid">
            {specialDeals.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* Recently Added */}
      {recentlyAdded.length > 0 && (
        <section>
          <div className="section-header">
            <h2 className="section-title">
              <span className="section-accent-bar" />
              <span>Recently Added</span>
            </h2>
            <Link to="/products?sort=newest" style={{ fontSize: 13, fontWeight: 700, color: '#ff5722' }}>
              Browse Catalog &gt;
            </Link>
          </div>
          <div className="product-grid">
            {recentlyAdded.map((product) => (
              <ProductCard key={product._id} product={product} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
