import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  Alert,
  TextInput,
  Platform,
  Dimensions,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { API_BASE_URL, apiRequest, getCachedJson, getTokens, setCachedJson } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import { applyProductSyncToList } from '../utils/productSync';
import { ProductCard } from '../components/ProductCard';
import { Banner, Category, Product } from '../types';
import { COLORS } from '../theme/colors';

const SCREEN_WIDTH = Dimensions.get('window').width;

interface HomeData {
  banners: Banner[];
  categories: Category[];
  featuredProducts: Product[];
  latestProducts: Product[];
  newLaunchingProducts?: Product[];
  topSellingProducts?: Product[];
  activeSchemesCount?: number;
}

export function HomeScreen({ navigation }: { navigation: any }) {
  const { retailer } = useAuth();
  const { cart, fetchCart, addToCart } = useCart();
  const { subscribeProducts } = useSocket();
  const [data, setData] = useState<HomeData | null>(null);
  const [searchText, setSearchText] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const lastFetchedRef = useRef(0);

  useEffect(() => {
    getCachedJson<HomeData>('home_data').then((cached) => {
      if (cached) {
        setData(cached);
        setLoading(false);
      }
    });
  }, []);

  const loadData = useCallback(async (force = false) => {
    if (!force && Date.now() - lastFetchedRef.current < 15000) {
      return;
    }
    try {
      const [homeRes] = await Promise.all([
        apiRequest<HomeData>('/api/catalog/home'),
        fetchCart().catch(() => undefined),
      ]);
      lastFetchedRef.current = Date.now();
      setData(homeRes);
      void setCachedJson('home_data', homeRes);
    } catch (err) {
      if (!data) {
        Alert.alert('Notice', err instanceof Error ? err.message : 'Unable to load home');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [data, fetchCart]);

  useFocusEffect(
    useCallback(() => {
      void loadData(false);
      const timer = setInterval(() => void loadData(true), 30000);
      return () => clearInterval(timer);
    }, [loadData])
  );

  useEffect(() => {
    return subscribeProducts((event) => {
      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          featuredProducts: applyProductSyncToList(prev.featuredProducts, event, {
            prependIfNew: true,
            onlyFeatured: true,
          }),
          latestProducts: applyProductSyncToList(prev.latestProducts, event, {
            prependIfNew: true,
          }),
          newLaunchingProducts: applyProductSyncToList(
            prev.newLaunchingProducts || prev.latestProducts,
            event,
            { prependIfNew: true }
          ),
          topSellingProducts: applyProductSyncToList(prev.topSellingProducts || [], event),
        };
      });
    });
  }, [subscribeProducts]);

  async function quickAdd(product: Product) {
    try {
      await addToCart(product._id, product.minOrderQty);
      Alert.alert(
        'Added to Cart',
        `${product.minOrderQty} ${product.unit} of ${product.name} added.`
      );
    } catch (err) {
      Alert.alert('Cannot Add', err instanceof Error ? err.message : 'Failed to add to cart');
    }
  }

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      const { accessToken } = await getTokens();
      if (!accessToken) {
        Alert.alert('Auth Required', 'Please sign in again to download the price list.');
        return;
      }

      if (Platform.OS === 'web') {
        const res = await fetch(`${API_BASE_URL}/api/catalog/pdf`, {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        if (!res.ok) throw new Error('Unable to generate catalog PDF');
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'ANMOL-MOBILE-Wholesale-Catalog.pdf';
        a.click();
        window.URL.revokeObjectURL(url);
        return;
      }

      const fileUri = `${FileSystem.documentDirectory}ANMOL-MOBILE-Wholesale-Catalog.pdf`;
      const result = await FileSystem.downloadAsync(`${API_BASE_URL}/api/catalog/pdf`, fileUri, {
        headers: { Authorization: `Bearer ${accessToken}` },
      });
      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(result.uri, {
          mimeType: 'application/pdf',
          dialogTitle: 'ANMOL MOBILE Wholesale Catalog PDF',
        });
      } else {
        Alert.alert('PDF Saved', `Catalog saved to: ${result.uri}`);
      }
    } catch (err) {
      Alert.alert('PDF Download', err instanceof Error ? err.message : 'Download failed');
    } finally {
      setDownloadingPdf(false);
    }
  }

  function handleSearchSubmit() {
    navigation.navigate('ProductList', {
      initialSearch: searchText.trim(),
    });
  }

  const trending = data?.topSellingProducts?.slice(0, 6) || data?.featuredProducts || [];
  const newArrivals = data?.newLaunchingProducts || data?.latestProducts || [];
  const bestSelling = data?.topSellingProducts || data?.featuredProducts || [];
  const specialDeals = [...(data?.featuredProducts || [])].sort(
    (a, b) => (b.mrp - b.wholesalePrice) - (a.mrp - a.wholesalePrice)
  );
  const recentlyAdded = data?.latestProducts || [];
  const initialLetter = (retailer?.shopName || retailer?.ownerName || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <View style={{ flex: 1, backgroundColor: '#F4F7FC' }}>
      {/* Premium Header */}
      <View style={styles.topHeader}>
        <View style={styles.brandRow}>
          <View style={styles.logoMark}>
            <Text style={styles.logoText}>AM</Text>
          </View>
          <View>
            <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
              <Text style={styles.brandNavy}>ANMOL </Text>
              <Text style={styles.brandOrange}>MOBILE</Text>
            </View>
            <Text style={styles.brandTag}>DIRECT B2B WHOLESALE</Text>
          </View>
        </View>

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.navigate('Cart')}>
            <Ionicons name="cart-outline" size={20} color={COLORS.navy} />
            {cart.items.length > 0 && (
              <View style={styles.cartBadge}>
                <Text style={styles.cartBadgeText}>{cart.items.length}</Text>
              </View>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.avatarCircle}
            onPress={() => navigation.navigate('Account')}
          >
            <Text style={styles.avatarLetter}>{initialLetter}</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
          <Text style={{ marginTop: 10, color: COLORS.textMuted, fontWeight: '600' }}>
            Loading ANMOL MOBILE catalog...
          </Text>
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadData(true);
              }}
            />
          }
          contentContainerStyle={{ paddingBottom: 32 }}
        >
          {/* Modern Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Ionicons name="search-outline" size={19} color="#64748B" style={{ marginLeft: 4 }} />
              <TextInput
                style={styles.searchInput}
                placeholder="Search earbuds, covers, chargers, SKU..."
                placeholderTextColor="#94A3B8"
                value={searchText}
                onChangeText={setSearchText}
                returnKeyType="search"
                onSubmitEditing={handleSearchSubmit}
              />
              <TouchableOpacity style={styles.searchIconBtn} onPress={handleSearchSubmit}>
                <Ionicons name="arrow-forward" size={17} color={COLORS.white} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Promotional Banner Carousel */}
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / (SCREEN_WIDTH - 28));
              setActiveSlide(idx);
            }}
            contentContainerStyle={{ paddingHorizontal: 14, gap: 12 }}
          >
            {data?.banners.map((b) => (
              <LinearGradient
                key={b.id}
                colors={[COLORS.navyDark, b.accentColor || COLORS.navyLight]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[styles.promoSlide, { width: SCREEN_WIDTH - 28 }]}
              >
                <View style={styles.promoBadge}>
                  <Text style={styles.promoBadgeText}>{b.badge}</Text>
                </View>
                <Text style={styles.promoTitle}>{b.title}</Text>
                <Text style={styles.promoSub}>{b.subtitle}</Text>
                <View style={styles.promoFooterRow}>
                  <TouchableOpacity
                    style={styles.shopNowBtn}
                    onPress={() => {
                      if (b.targetScreen === 'Schemes') {
                        navigation.navigate('Schemes');
                      } else if (b.targetCategorySlug) {
                        navigation.navigate('ProductList', { categorySlug: b.targetCategorySlug });
                      } else {
                        navigation.navigate('ProductList');
                      }
                    }}
                  >
                    <Text style={styles.shopNowText}>SHOP NOW →</Text>
                  </TouchableOpacity>
                  <View style={styles.promoSpecs}>
                    <Ionicons name="shield-checkmark-outline" size={16} color="rgba(255,255,255,0.85)" />
                    <Text style={styles.promoSpecText}>Wholesale Verified</Text>
                  </View>
                </View>
              </LinearGradient>
            ))}
          </ScrollView>

          <View style={styles.dotsRow}>
            {data?.banners.map((_, idx) => (
              <View key={idx} style={[styles.dot, activeSlide === idx && styles.dotActive]} />
            ))}
          </View>

          {/* Categories Strip */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>Accessory Categories</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('Categories')}>
              <Text style={styles.seeAll}>All Categories →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.circleCatRow}
          >
            {data?.categories.map((cat) => (
              <TouchableOpacity
                key={cat._id}
                style={styles.circleCatItem}
                onPress={() =>
                  navigation.navigate('ProductList', {
                    categorySlug: cat.slug,
                    categoryName: cat.name,
                  })
                }
              >
                <View style={styles.circleIcon}>
                  <Ionicons
                    name={(cat.icon as keyof typeof Ionicons.glyphMap) || 'cube-outline'}
                    size={26}
                    color={COLORS.navy}
                  />
                </View>
                <Text style={styles.circleCatName} numberOfLines={1}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Quick Wholesale Shortcuts (Catalog PDF + Schemes + Deals) */}
          <View style={styles.quickCardsRow}>
            <TouchableOpacity
              style={[styles.quickCard, { backgroundColor: '#FFF7F5' }]}
              onPress={handleDownloadPdf}
              disabled={downloadingPdf}
            >
              <View style={[styles.quickIconBox, { backgroundColor: '#FEE8E4' }]}>
                {downloadingPdf ? (
                  <ActivityIndicator size="small" color={COLORS.orange} />
                ) : (
                  <Ionicons name="document-text" size={21} color={COLORS.orange} />
                )}
              </View>
              <Text style={styles.quickCardTitle}>Price List PDF</Text>
              <Text style={[styles.quickCardLink, { color: COLORS.orange }]}>Download &gt;</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickCard, { backgroundColor: '#FFFBF2' }]}
              onPress={() => navigation.navigate('Schemes')}
            >
              <View style={[styles.quickIconBox, { backgroundColor: '#FDECC8' }]}>
                <Ionicons name="gift" size={21} color="#D97706" />
              </View>
              <Text style={styles.quickCardTitle}>Schemes</Text>
              <Text style={[styles.quickCardLink, { color: '#D97706' }]}>
                {data?.activeSchemesCount || 0} Active &gt;
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickCard, { backgroundColor: '#EEF4FF' }]}
              onPress={() => navigation.navigate('CreditDashboard')}
            >
              <View style={[styles.quickIconBox, { backgroundColor: COLORS.navy }]}>
                <Ionicons name="wallet" size={21} color={COLORS.white} />
              </View>
              <Text style={styles.quickCardTitle}>Udhaar Limit</Text>
              <Text style={[styles.quickCardLink, { color: COLORS.navy }]}>View Ledger &gt;</Text>
            </TouchableOpacity>
          </View>

          {trending.length === 0 &&
            newArrivals.length === 0 &&
            bestSelling.length === 0 &&
            specialDeals.length === 0 &&
            recentlyAdded.length === 0 && (
              <View
                style={{
                  marginHorizontal: 14,
                  marginTop: 18,
                  padding: 24,
                  backgroundColor: COLORS.white,
                  borderRadius: 16,
                  alignItems: 'center',
                  borderWidth: 1,
                  borderColor: COLORS.border,
                }}
              >
                <Ionicons name="cube-outline" size={38} color={COLORS.navy} />
                <Text style={{ fontSize: 16, fontWeight: '800', color: COLORS.navy, marginTop: 10 }}>
                  No Products Added Yet
                </Text>
                <Text
                  style={{
                    fontSize: 13,
                    color: COLORS.textMuted,
                    textAlign: 'center',
                    marginTop: 6,
                    lineHeight: 19,
                  }}
                >
                  Wholesale inventory added by ANMOL MOBILE Admin will appear here live.
                </Text>
              </View>
            )}

          {/* Trending Products */}
          {trending.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <View style={styles.sectionAccentBar} />
                  <Text style={styles.sectionTitle}>Trending Products</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('ProductList')}>
                  <Text style={styles.seeAll}>View All →</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 14 }}
              >
                {trending.map((p) => (
                  <ProductCard
                    key={p._id}
                    product={p}
                    compact
                    badgeText="TRENDING"
                    onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                    onQuickAdd={() => quickAdd(p)}
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* New Arrivals */}
          {newArrivals.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <View style={styles.sectionAccentBar} />
                  <Text style={styles.sectionTitle}>New Arrivals</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('ProductList')}>
                  <Text style={styles.seeAll}>Explore →</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 14 }}
              >
                {newArrivals.map((p) => (
                  <ProductCard
                    key={p._id}
                    product={p}
                    compact
                    badgeText="NEW"
                    onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                    onQuickAdd={() => quickAdd(p)}
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Best-Selling Products (2-Column HD Grid) */}
          {bestSelling.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <View style={styles.sectionAccentBar} />
                  <Text style={styles.sectionTitle}>Best-Selling Products</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('ProductList')}>
                  <Text style={styles.seeAll}>See All →</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.gridTwo}>
                {bestSelling.slice(0, 4).map((p) => (
                  <View key={p._id} style={{ width: '48.5%' }}>
                    <ProductCard
                      product={p}
                      badgeText="BESTSELLER"
                      onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                      onQuickAdd={() => quickAdd(p)}
                    />
                  </View>
                ))}
              </View>
            </>
          )}

          {/* Special Wholesale Deals */}
          {specialDeals.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <View style={styles.sectionAccentBar} />
                  <Text style={styles.sectionTitle}>Special Wholesale Deals</Text>
                </View>
                <TouchableOpacity
                  onPress={() => navigation.navigate('ProductList', { featuredOnly: true })}
                >
                  <Text style={styles.seeAll}>Hot Deals →</Text>
                </TouchableOpacity>
              </View>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={{ paddingHorizontal: 14 }}
              >
                {specialDeals.map((p) => (
                  <ProductCard
                    key={p._id}
                    product={p}
                    compact
                    onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                    onQuickAdd={() => quickAdd(p)}
                  />
                ))}
              </ScrollView>
            </>
          )}

          {/* Recently Added Products */}
          {recentlyAdded.length > 0 && (
            <>
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWrap}>
                  <View style={styles.sectionAccentBar} />
                  <Text style={styles.sectionTitle}>Recently Added</Text>
                </View>
                <TouchableOpacity onPress={() => navigation.navigate('ProductList')}>
                  <Text style={styles.seeAll}>All SKUs →</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.gridTwo}>
                {recentlyAdded.slice(0, 4).map((p) => (
                  <View key={p._id} style={{ width: '48.5%' }}>
                    <ProductCard
                      product={p}
                      onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                      onQuickAdd={() => quickAdd(p)}
                    />
                  </View>
                ))}
              </View>
            </>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    backgroundColor: COLORS.white,
    paddingTop: 46,
    paddingBottom: 12,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#E8EEF5',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoMark: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
  },
  logoText: { color: COLORS.white, fontWeight: '900', fontSize: 15 },
  brandNavy: { color: COLORS.navy, fontSize: 18, fontWeight: '900', letterSpacing: 0.4 },
  brandOrange: { color: COLORS.orange, fontSize: 18, fontWeight: '900', letterSpacing: 0.4 },
  brandTag: { fontSize: 9.5, fontWeight: '800', color: COLORS.textMuted, letterSpacing: 0.8 },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  cartBadge: {
    position: 'absolute',
    top: -2,
    right: -2,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  cartBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '900' },
  avatarCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  searchContainer: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 12 },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: 16,
    paddingLeft: 14,
    paddingRight: 6,
    height: 50,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 3,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.text, marginLeft: 8 },
  searchIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSlide: {
    borderRadius: 20,
    padding: 20,
    minHeight: 168,
    justifyContent: 'space-between',
    elevation: 5,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
  },
  promoBadge: {
    alignSelf: 'flex-start',
    backgroundColor: COLORS.orange,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  promoBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '900', letterSpacing: 0.6 },
  promoTitle: { color: COLORS.white, fontSize: 20, fontWeight: '900', marginTop: 8 },
  promoSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12.5, marginTop: 4, lineHeight: 18 },
  promoFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 14,
  },
  shopNowBtn: {
    backgroundColor: COLORS.white,
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 10,
  },
  shopNowText: { color: COLORS.navy, fontWeight: '900', fontSize: 12 },
  promoSpecs: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  promoSpecText: { color: 'rgba(255,255,255,0.88)', fontSize: 11, fontWeight: '700' },
  dotsRow: { flexDirection: 'row', justifyContent: 'center', gap: 6, marginTop: 10, marginBottom: 4 },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CBD5E1' },
  dotActive: { width: 20, backgroundColor: COLORS.orange },
  circleCatRow: { paddingHorizontal: 14, gap: 14, paddingBottom: 8 },
  circleCatItem: { alignItems: 'center', width: 72 },
  circleIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.05,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  circleCatName: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.navy,
    marginTop: 6,
    textAlign: 'center',
  },
  quickCardsRow: {
    flexDirection: 'row',
    gap: 10,
    paddingHorizontal: 14,
    marginTop: 12,
  },
  quickCard: {
    flex: 1,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E8EEF5',
    elevation: 2,
  },
  quickIconBox: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickCardTitle: { fontSize: 12, fontWeight: '800', color: COLORS.navy },
  quickCardLink: { fontSize: 11, fontWeight: '800', marginTop: 3 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginTop: 22,
    marginBottom: 12,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionAccentBar: { width: 4, height: 18, borderRadius: 2, backgroundColor: COLORS.orange },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  seeAll: { fontSize: 12.5, fontWeight: '800', color: COLORS.orange },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    paddingHorizontal: 14,
    justifyContent: 'space-between',
  },
});
