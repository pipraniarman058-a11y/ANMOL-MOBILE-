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
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import { applyProductSyncToList } from '../utils/productSync';
import { ProductCard } from '../components/ProductCard';
import { Banner, Category, Product } from '../types';
import { COLORS } from '../theme/colors';

interface HomeData {
  banners: Banner[];
  categories: Category[];
  featuredProducts: Product[];
  latestProducts: Product[];
}

export function HomeScreen({ navigation }: { navigation: any }) {
  const { retailer } = useAuth();
  const { cart, fetchCart, addToCart } = useCart();
  const { subscribeProducts } = useSocket();
  const [data, setData] = useState<HomeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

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
      const fallbackTimer = setInterval(loadData, 20000);
      return () => clearInterval(fallbackTimer);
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

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <LinearGradient colors={[COLORS.navyDark, COLORS.navy]} style={styles.topHeader}>
        <View>
          <Text style={styles.brandTitle}>ANMOL MOBILE</Text>
          <Text style={styles.shopGreeting} numberOfLines={1}>
            Welcome, {retailer?.shopName}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.cartIconBtn}
          onPress={() => navigation.navigate('Cart')}
        >
          <Ionicons name="cart-outline" size={24} color={COLORS.white} />
          {cart.items.length > 0 && (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{cart.items.length}</Text>
            </View>
          )}
        </TouchableOpacity>
      </LinearGradient>

      <TouchableOpacity
        style={styles.searchBar}
        activeOpacity={0.8}
        onPress={() => navigation.navigate('Catalog')}
      >
        <Ionicons name="search" size={18} color={COLORS.textMuted} />
        <Text style={styles.searchPlaceholder}>
          Search covers, tempered glass, 33W chargers, neckbands...
        </Text>
      </TouchableOpacity>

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
          {/* Wholesale Banners */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 12, paddingTop: 14 }}
          >
            {data?.banners.map((b) => (
              <TouchableOpacity
                key={b.id}
                activeOpacity={0.9}
                style={[styles.bannerCard, { backgroundColor: b.accentColor }]}
                onPress={() => {
                  if (b.targetScreen === 'Credit') {
                    navigation.navigate('Udhaar');
                  } else if (b.targetCategorySlug) {
                    navigation.navigate('Catalog', { categorySlug: b.targetCategorySlug });
                  }
                }}
              >
                <View style={styles.bannerPill}>
                  <Text style={styles.bannerPillText}>{b.badge}</Text>
                </View>
                <Text style={styles.bannerTitle}>{b.title}</Text>
                <Text style={styles.bannerSub}>{b.subtitle}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          {/* Categories */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Wholesale Categories</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Catalog')}>
              <Text style={styles.seeAll}>All SKUs →</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.categoriesGrid}>
            {data?.categories.map((cat) => (
              <TouchableOpacity
                key={cat._id}
                style={styles.categoryTile}
                onPress={() =>
                  navigation.navigate('Catalog', {
                    categorySlug: cat.slug,
                    categoryName: cat.name,
                  })
                }
              >
                <View style={styles.catIconCircle}>
                  <Ionicons name="hardware-chip-outline" size={20} color={COLORS.navy} />
                </View>
                <Text style={styles.catName} numberOfLines={2}>
                  {cat.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Featured Products */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Featured Wholesale Deals</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Catalog', { featuredOnly: true })}>
              <Text style={styles.seeAll}>See All →</Text>
            </TouchableOpacity>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16 }}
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

          {/* Latest Arrivals */}
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>New Stock Arrivals</Text>
          </View>

          <View style={styles.gridTwo}>
            {data?.latestProducts.slice(0, 6).map((p) => (
              <View key={p._id} style={{ width: '48.5%' }}>
                <ProductCard
                  product={p}
                  onPress={() => navigation.navigate('ProductDetail', { productId: p._id })}
                  onQuickAdd={() => quickAdd(p)}
                />
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  topHeader: {
    paddingTop: 50,
    paddingBottom: 28,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brandTitle: { color: COLORS.white, fontSize: 19, fontWeight: '900', letterSpacing: 1 },
  shopGreeting: { color: 'rgba(255,255,255,0.78)', fontSize: 12, marginTop: 2, maxWidth: 250 },
  cartIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.orange,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: { color: COLORS.white, fontSize: 10, fontWeight: '900' },
  searchBar: {
    marginHorizontal: 16,
    marginTop: -18,
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    elevation: 4,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.08,
    shadowRadius: 8,
  },
  searchPlaceholder: { color: COLORS.textMuted, fontSize: 13, flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  bannerCard: {
    width: 292,
    borderRadius: 16,
    padding: 18,
    justifyContent: 'space-between',
  },
  bannerPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    marginBottom: 8,
  },
  bannerPillText: { color: COLORS.white, fontSize: 10, fontWeight: '800' },
  bannerTitle: { color: COLORS.white, fontSize: 16, fontWeight: '900' },
  bannerSub: { color: 'rgba(255,255,255,0.88)', fontSize: 12, marginTop: 4 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    marginTop: 20,
    marginBottom: 10,
  },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: COLORS.navy },
  seeAll: { fontSize: 13, fontWeight: '700', color: COLORS.orange },
  categoriesGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 14,
    gap: 8,
  },
  categoryTile: {
    width: '23%',
    backgroundColor: COLORS.white,
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 4,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.orangeSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  catName: { fontSize: 11, fontWeight: '700', color: COLORS.text, textAlign: 'center' },
  gridTwo: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 10,
  },
});
