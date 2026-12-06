import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  ActivityIndicator,
  Alert,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getCachedJson, setCachedJson } from '../api/client';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import { applyProductSyncToList } from '../utils/productSync';
import { ProductCard } from '../components/ProductCard';
import { Category, Product } from '../types';
import { COLORS } from '../theme/colors';

const PAGE_LIMIT = 20;

const SORTS = [
  { key: 'newest', label: 'Newest' },
  { key: 'price_asc', label: 'Price: Low → High' },
  { key: 'price_desc', label: 'Price: High → Low' },
  { key: 'name_asc', label: 'Name A–Z' },
];

export function ProductListScreen({ route, navigation }: { route: any; navigation: any }) {
  const initialSlug = route?.params?.categorySlug || '';
  const initialSearch = route?.params?.initialSearch || '';
  const featuredOnly = Boolean(route?.params?.featuredOnly);
  const { addToCart } = useCart();
  const { subscribeProducts } = useSocket();

  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedCategory, setSelectedCategory] = useState<string>(initialSlug);
  const [search, setSearch] = useState(initialSearch);
  const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
  const [sort, setSort] = useState('newest');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (route?.params?.categorySlug !== undefined) {
      setSelectedCategory(route.params.categorySlug || '');
    }
    if (route?.params?.initialSearch !== undefined) {
      setSearch(route.params.initialSearch || '');
      setDebouncedSearch(route.params.initialSearch || '');
    }
  }, [route?.params?.categorySlug, route?.params?.initialSearch]);

  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    getCachedJson<Category[]>('categories_data').then((cached) => {
      if (cached?.length) setCategories(cached);
    });
  }, []);

  const fetchProducts = useCallback(
    async (targetPage = 1, append = false) => {
      if (append) {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
      } else {
        setLoading(true);
      }

      try {
        const qs = new URLSearchParams();
        if (selectedCategory) qs.set('category', selectedCategory);
        if (featuredOnly) qs.set('featured', 'true');
        if (debouncedSearch) qs.set('search', debouncedSearch);
        if (inStockOnly) qs.set('inStock', 'true');
        qs.set('sort', sort);
        qs.set('page', String(targetPage));
        qs.set('limit', String(PAGE_LIMIT));

        const [prodRes, catRes] = await Promise.all([
          apiRequest<{
            products: Product[];
            pagination?: { page: number; totalPages: number };
          }>(`/api/catalog/products?${qs.toString()}`),
          categories.length === 0
            ? apiRequest<{ categories: Category[] }>('/api/catalog/categories')
            : Promise.resolve(null),
        ]);

        const fetched = prodRes.products || [];
        setProducts((prev) => {
          if (!append) return fetched;
          const seen = new Set(prev.map((p) => p._id));
          return [...prev, ...fetched.filter((p) => !seen.has(p._id))];
        });
        const totalPages = prodRes.pagination?.totalPages || 1;
        setPage(targetPage);
        setHasMore(targetPage < totalPages);

        if (catRes) {
          setCategories(catRes.categories);
          void setCachedJson('categories_data', catRes.categories);
        }
      } catch (err) {
        if (!append) {
          Alert.alert('Notice', err instanceof Error ? err.message : 'Failed to load products');
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [selectedCategory, featuredOnly, debouncedSearch, sort, inStockOnly, categories.length, loadingMore, hasMore]
  );

  useEffect(() => {
    void fetchProducts(1, false);
  }, [selectedCategory, featuredOnly, debouncedSearch, sort, inStockOnly]);

  useEffect(() => {
    return subscribeProducts((event) => {
      setProducts((prev) => {
        if (event.type === 'cleared') {
          return [];
        }
        if (event.type === 'deleted') {
          return prev.filter((p) => p._id !== event.productId);
        }
        const incoming = event.product;
        const catSlug =
          typeof incoming.category === 'object' ? incoming.category.slug : undefined;
        const matchesCat =
          !selectedCategory ||
          catSlug === selectedCategory ||
          incoming.category === selectedCategory;
        const matchesStock = !inStockOnly || incoming.stock > 0;
        const matchesSearch =
          !debouncedSearch ||
          `${incoming.name} ${incoming.brand} ${incoming.sku}`
            .toLowerCase()
            .includes(debouncedSearch.toLowerCase());

        if (!matchesCat || !matchesStock || !matchesSearch) {
          return prev.filter((p) => p._id !== incoming._id);
        }
        return applyProductSyncToList(prev, event, { prependIfNew: true });
      });
    });
  }, [subscribeProducts, selectedCategory, inStockOnly, debouncedSearch]);

  async function handleQuickAdd(p: Product) {
    try {
      await addToCart(p._id, p.minOrderQty);
      Alert.alert('Added', `${p.minOrderQty} ${p.unit} of ${p.name} added to cart.`);
    } catch (err) {
      Alert.alert('Cart Notice', err instanceof Error ? err.message : 'Could not add item');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <Text style={styles.title}>Wholesale Catalog</Text>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={18} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search SKU, brand, model..."
            placeholderTextColor="#94A3B8"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
            onSubmitEditing={() => setDebouncedSearch(search.trim())}
          />
          {search.length > 0 && (
            <TouchableOpacity
              onPress={() => {
                setSearch('');
                setDebouncedSearch('');
              }}
            >
              <Ionicons name="close-circle" size={18} color={COLORS.textMuted} />
            </TouchableOpacity>
          )}
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipsRow}
        >
          <TouchableOpacity
            style={[styles.chip, selectedCategory === '' && styles.chipActive]}
            onPress={() => setSelectedCategory('')}
          >
            <Text style={[styles.chipText, selectedCategory === '' && styles.chipTextActive]}>
              All
            </Text>
          </TouchableOpacity>
          {categories.map((c) => (
            <TouchableOpacity
              key={c._id}
              style={[styles.chip, selectedCategory === c.slug && styles.chipActive]}
              onPress={() => setSelectedCategory(c.slug)}
            >
              <Text style={[styles.chipText, selectedCategory === c.slug && styles.chipTextActive]}>
                {c.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <View style={styles.filterRow}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            <TouchableOpacity
              style={[styles.sortPill, inStockOnly && styles.sortPillActive]}
              onPress={() => setInStockOnly((v) => !v)}
            >
              <Text style={[styles.sortText, inStockOnly && styles.sortTextActive]}>
                In Stock Only
              </Text>
            </TouchableOpacity>
            {SORTS.map((s) => (
              <TouchableOpacity
                key={s.key}
                style={[styles.sortPill, sort === s.key && styles.sortPillActive]}
                onPress={() => setSort(s.key)}
              >
                <Text style={[styles.sortText, sort === s.key && styles.sortTextActive]}>
                  {s.label}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
      </View>

      {loading && products.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : products.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="cube-outline" size={44} color={COLORS.textMuted} />
          <Text style={styles.emptyText}>No wholesale products found</Text>
        </View>
      ) : (
        <FlatList
          data={products}
          numColumns={2}
          keyExtractor={(item) => item._id}
          initialNumToRender={8}
          maxToRenderPerBatch={8}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          onEndReached={() => {
            if (hasMore && !loadingMore) void fetchProducts(page + 1, true);
          }}
          onEndReachedThreshold={0.4}
          columnWrapperStyle={{ gap: 10, paddingHorizontal: 14 }}
          contentContainerStyle={{ gap: 10, paddingVertical: 14 }}
          ListFooterComponent={
            loadingMore ? (
              <View style={{ paddingVertical: 14, alignItems: 'center' }}>
                <ActivityIndicator size="small" color={COLORS.orange} />
              </View>
            ) : null
          }
          renderItem={({ item }) => (
            <View style={{ flex: 1 }}>
              <ProductCard
                product={item}
                onPress={() => navigation.navigate('ProductDetail', { productId: item._id })}
                onQuickAdd={() => handleQuickAdd(item)}
              />
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.navy,
    paddingTop: 48,
    paddingBottom: 12,
    paddingHorizontal: 14,
  },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '800', marginBottom: 10 },
  searchBox: {
    backgroundColor: COLORS.white,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 14, color: COLORS.text },
  chipsRow: { gap: 8, paddingTop: 12 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  chipActive: { backgroundColor: COLORS.orange },
  chipText: { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '700' },
  chipTextActive: { color: COLORS.white },
  filterRow: { marginTop: 10 },
  sortPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.22)',
  },
  sortPillActive: { backgroundColor: COLORS.white, borderColor: COLORS.white },
  sortText: { fontSize: 11, fontWeight: '700', color: 'rgba(255,255,255,0.85)' },
  sortTextActive: { color: COLORS.navy },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8 },
  emptyText: { fontSize: 15, fontWeight: '700', color: COLORS.textMuted },
});
