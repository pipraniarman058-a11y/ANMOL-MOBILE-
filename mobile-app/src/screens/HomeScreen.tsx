import React, { useCallback, useEffect, useState } from 'react';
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
import { API_BASE_URL, apiRequest, getTokens } from '../api/client';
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
  const { fetchCart, addToCart } = useCart();
  const { subscribeProducts } = useSocket();
  const [data, setData] = useState<HomeData | null>(null);
  const [searchText, setSearchText] = useState('');
  const [activeSlide, setActiveSlide] = useState(0);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [homeRes] = await Promise.all([
        apiRequest<HomeData>('/api/catalog/home'),
        fetchCart().catch(() => undefined),
      ]);
      setData(homeRes);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to load home');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      loadData();
      const timer = setInterval(loadData, 20000);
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
          topSellingProducts: applyProductSyncToList(
            prev.topSellingProducts || [],
            event
          ),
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

      if (result.status !== 200) {
        throw new Error('Failed to download catalog PDF');
      }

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

  const newLaunching = data?.newLaunchingProducts || data?.latestProducts || [];
  const topSelling = data?.topSellingProducts || data?.featuredProducts || [];
  const initialLetter = (retailer?.shopName || retailer?.ownerName || 'A')
    .trim()
    .charAt(0)
    .toUpperCase();

  return (
    <View style={{ flex: 1, backgroundColor: '#F8FAFC' }}>
      {/* Clean White Header matching MAKPOWER reference */}
      <View style={styles.topHeader}>
        <View style={styles.brandRow}>
          <View style={styles.logoDiamond}>
            <Text style={styles.logoText}>A</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline' }}>
            <Text style={styles.brandNavy}>ANMOL </Text>
            <Text style={styles.brandOrange}>MOBILE</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.avatarCircle}
          onPress={() => navigation.navigate('More')}
        >
          <Text style={styles.avatarLetter}>{initialLetter}</Text>
        </TouchableOpacity>
      </View>

      {loading && !data ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <ScrollView
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadData();
              }}
            />
          }
          contentContainerStyle={{ paddingBottom: 28 }}
        >
          {/* Large Pill Search Bar */}
          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <TextInput
                style={styles.searchInput}
                placeholder="Search for products..."
                placeholderTextColor="#94A3B8"
                value={searchText}
                onChangeText={setSearchText}
                returnKeyType="search"
                onSubmitEditing={handleSearchSubmit}
              />
              <TouchableOpacity style={styles.searchIconBtn} onPress={handleSearchSubmit}>
                <Ionicons name="search" size={18} color={COLORS.orange} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Circular Category Icons Strip */}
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

          {/* Promotional Image/Gradient Slider with SHOP NOW */}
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
                    <Text style={styles.shopNowText}>SHOP NOW</Text>
                  </TouchableOpacity>
                  <View style={styles.promoSpecs}>
                    <Ionicons name="shield-checkmark-outline" size={16} color="rgba(255,255,255,0.8)" />
                    <Text style={styles.promoSpecText}>Wholesale Verified</Text>
                  </View>
                </View>
              </LinearGradient>
            ))}
          </ScrollView>

          <View style={styles.dotsRow}>
            {data?.banners.map((_, idx) => (
              <View
                key={idx}
                style={[styles.dot, activeSlide === idx && styles.dotActive]}
              />
            ))}
          </View>

          {/* 3-Card Quick Action Grid (Product PDF | New Launching | Featured) matching MAKPOWER */}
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
                  <Ionicons name="document-text" size={22} color={COLORS.orange} />
                )}
              </View>
              <Text style={styles.quickCardTitle}>Product PDF</Text>
              <Text style={[styles.quickCardLink, { color: COLORS.orange }]}>
                ↓ Download &gt;
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickCard, { backgroundColor: '#FFFBF2' }]}
              onPress={() => navigation.navigate('ProductList')}
            >
              <View style={[styles.quickIconBox, { backgroundColor: '#FDECC8' }]}>
                <Ionicons name="rocket" size={22} color="#D97706" />
              </View>
              <Text style={styles.quickCardTitle}>New Launching</Text>
              <Text style={[styles.quickCardLink, { color: '#D97706' }]}>Explore &gt;</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.quickCard, { backgroundColor: '#FFF5F5' }]}
              onPress={() => navigation.navigate('ProductList', { featuredOnly: true })}
            >
              <View style={[styles.quickIconBox, { backgroundColor: COLORS.orange }]}>
                <Ionicons name="flame" size={22} color={COLORS.white} />
              </View>
              <Text style={styles.quickCardTitle}>Featured SKUs</Text>
              <Text style={[styles.quickCardLink, { color: COLORS.orange }]}>
                View Products &gt;
              </Text>
            </TouchableOpacity>
          </View>

          {/* Top Selling Products */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>Top Selling Products</Text>
            </View>
            <TouchableOpacity onPress={() => navigation.navigate('ProductList')}>
              <Text style={styles.seeAll}>View All →</Text>
            </TouchableOpacity>
          </View>
          <View style={styles.gridTwo}>
            {topSelling.slice(0, 4).map((p) => (
              <View key={p._id} style={{ width: '48.5%' }}>
                <ProductCard
                  product={p}
                  badgeText="TOP SELLER"
                  onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                  onQuickAdd={() => quickAdd(p)}
                />
              </View>
            ))}
          </View>

          {/* New Launching Products */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>New Launching</Text>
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
            {newLaunching.map((p) => (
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

          {/* Featured Products */}
          <View style={styles.sectionHeader}>
            <View style={styles.sectionTitleWrap}>
              <View style={styles.sectionAccentBar} />
              <Text style={styles.sectionTitle}>Featured Products</Text>
            </View>
            <TouchableOpacity
              onPress={() => navigation.navigate('ProductList', { featuredOnly: true })}
            >
              <Text style={styles.seeAll}>See All →</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 14 }}
          >
            {data?.featuredProducts.map((p) => (
              <ProductCard
                key={p._id}
                product={p}
                compact
                onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                onQuickAdd={() => quickAdd(p)}
              />
            ))}
          </ScrollView>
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
    borderBottomColor: '#F1F5F9',
  },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  logoDiamond: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '45deg' }],
  },
  logoText: {
    color: COLORS.white,
    fontWeight: '900',
    fontSize: 16,
    transform: [{ rotate: '-45deg' }],
  },
  brandNavy: { color: COLORS.navy, fontSize: 19, fontWeight: '900', letterSpacing: 0.4 },
  brandOrange: { color: COLORS.orange, fontSize: 19, fontWeight: '900', letterSpacing: 0.4 },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: COLORS.orange,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarLetter: { color: COLORS.white, fontSize: 15, fontWeight: '900' },
  searchContainer: { paddingHorizontal: 14, paddingTop: 12, paddingBottom: 6 },
  searchBar: {
    backgroundColor: COLORS.white,
    borderRadius: 999,
    paddingLeft: 18,
    paddingRight: 8,
    paddingVertical: 6,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  searchInput: { flex: 1, fontSize: 14, color: COLORS.text, paddingVertical: 6 },
  searchIconBtn: {
    backgroundColor: COLORS.orangeSoft,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  circleCatRow: { paddingHorizontal: 14, paddingVertical: 12, gap: 14 },
  circleCatItem: { alignItems: 'center', width: 74 },
  circleIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.08,
    shadowRadius: 6,
  },
  circleCatName: {
    fontSize: 11,
    fontWeight: '700',
    color: COLORS.text,
    marginTop: 6,
    textAlign: 'center',
  },
  promoSlide: {
    borderRadius: 18,
    padding: 18,
    minHeight: 162,
    justifyContent: 'space-between',
  },
  promoBadge: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  promoBadgeText: { color: COLORS.white, fontSize: 10, fontWeight: '800' },
  promoTitle: { color: COLORS.white, fontSize: 18, fontWeight: '900', marginTop: 6 },
  promoSub: { color: 'rgba(255,255,255,0.85)', fontSize: 12, marginTop: 3 },
  promoFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  shopNowBtn: {
    backgroundColor: 'rgba(255,255,255,0.22)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.45)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  shopNowText: { color: COLORS.white, fontWeight: '900', fontSize: 11 },
  promoSpecs: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  promoSpecText: { color: 'rgba(255,255,255,0.82)', fontSize: 11, fontWeight: '600' },
  dotsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginTop: 10,
  },
  dot: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#CBD5E1' },
  dotActive: { width: 22, backgroundColor: COLORS.orange },
  quickCardsRow: {
    flexDirection: 'row',
    paddingHorizontal: 14,
    gap: 10,
    marginTop: 16,
  },
  quickCard: {
    flex: 1,
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F1F5F9',
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.05,
    shadowRadius: 6,
  },
  quickIconBox: {
    width: 44,
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  quickCardTitle: { fontSize: 12, fontWeight: '800', color: COLORS.text, textAlign: 'center' },
  quickCardLink: { fontSize: 11, fontWeight: '800', marginTop: 4 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 14,
    marginTop: 22,
    marginBottom: 10,
  },
  sectionTitleWrap: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionAccentBar: { width: 4, height: 18, borderRadius: 2, backgroundColor: COLORS.orange },
  sectionTitle: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  seeAll: { fontSize: 12, fontWeight: '800', color: COLORS.orange },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    gap: 10,
  },
});
