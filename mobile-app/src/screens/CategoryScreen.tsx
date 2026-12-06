import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, getCachedJson, setCachedJson } from '../api/client';
import { Category } from '../types';
import { COLORS } from '../theme/colors';

export function CategoryScreen({ navigation }: { navigation: any }) {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const lastFetchedRef = useRef(0);

  useEffect(() => {
    getCachedJson<Category[]>('categories_data').then((cached) => {
      if (cached && cached.length > 0) {
        setCategories(cached);
        setLoading(false);
      }
    });
  }, []);

  const loadCategories = useCallback(async (force = false) => {
    if (!force && Date.now() - lastFetchedRef.current < 15000) return;
    try {
      const res = await apiRequest<{ categories: Category[] }>('/api/catalog/categories');
      lastFetchedRef.current = Date.now();
      setCategories(res.categories);
      void setCachedJson('categories_data', res.categories);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadCategories(false);
    }, [loadCategories])
  );

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.white }}>
      {/* Clean White Header matching MAKPOWER reference */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.navigate('Home')}
        >
          <Ionicons name="arrow-back" size={22} color={COLORS.navy} />
        </TouchableOpacity>
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>All Categories</Text>
          <Text style={styles.sub}>Explore our wholesale products</Text>
        </View>
        <TouchableOpacity
          style={styles.searchCircle}
          onPress={() => navigation.navigate('ProductList')}
        >
          <Ionicons name="search" size={19} color={COLORS.navy} />
        </TouchableOpacity>
      </View>

      {loading && categories.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={categories}
          numColumns={3}
          initialNumToRender={12}
          maxToRenderPerBatch={12}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          keyExtractor={(item) => item._id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                void loadCategories(true);
              }}
            />
          }
          columnWrapperStyle={styles.row}
          contentContainerStyle={styles.grid}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.tile}
              activeOpacity={0.82}
              onPress={() =>
                navigation.navigate('ProductList', {
                  categorySlug: item.slug,
                  categoryName: item.name,
                })
              }
            >
              <View style={styles.iconCard}>
                <Ionicons
                  name={(item.icon as keyof typeof Ionicons.glyphMap) || 'hardware-chip-outline'}
                  size={34}
                  color={COLORS.navy}
                />
              </View>
              <Text style={styles.catName} numberOfLines={1}>
                {item.name}
              </Text>
            </TouchableOpacity>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    backgroundColor: COLORS.white,
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  backBtn: { padding: 4 },
  title: { color: COLORS.text, fontSize: 18, fontWeight: '800' },
  sub: { color: COLORS.textMuted, fontSize: 12, marginTop: 1 },
  searchCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  grid: { padding: 14, gap: 18 },
  row: { gap: 12 },
  tile: {
    flex: 1,
    maxWidth: '31.5%',
    alignItems: 'center',
  },
  iconCard: {
    width: '100%',
    aspectRatio: 1,
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
  },
  catName: {
    fontSize: 12,
    fontWeight: '700',
    color: COLORS.text,
    textAlign: 'center',
    marginTop: 7,
  },
});
