import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  Modal,
  ScrollView,
  Switch,
  RefreshControl,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { Category, Product } from '../types';
import { COLORS } from '../theme/colors';

export function ProductsScreen() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState({
    name: '',
    sku: '',
    brand: 'ANMOL',
    category: '',
    description: '',
    wholesalePrice: '',
    mrp: '',
    stock: '100',
    minOrderQty: '5',
    isFeatured: false,
    isActive: true,
  });
  const [saving, setSaving] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      const qs = search.trim() ? `?search=${encodeURIComponent(search.trim())}` : '';
      const [prodRes, catRes] = await Promise.all([
        apiRequest<{ products: Product[] }>(`/api/admin/products${qs}`),
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load products');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openAdd() {
    setEditing(null);
    setForm({
      name: '',
      sku: '',
      brand: 'ANMOL',
      category: categories[0]?._id || '',
      description: '',
      wholesalePrice: '',
      mrp: '',
      stock: '100',
      minOrderQty: '5',
      isFeatured: false,
      isActive: true,
    });
    setModalOpen(true);
  }

  function openEdit(p: Product) {
    setEditing(p);
    setForm({
      name: p.name,
      sku: p.sku,
      brand: p.brand,
      category: typeof p.category === 'object' ? p.category._id : p.category,
      description: p.description,
      wholesalePrice: String(p.wholesalePrice),
      mrp: String(p.mrp),
      stock: String(p.stock),
      minOrderQty: String(p.minOrderQty),
      isFeatured: p.isFeatured,
      isActive: p.isActive,
    });
    setModalOpen(true);
  }

  async function saveProduct() {
    if (!form.name.trim() || !form.sku.trim() || !form.category) {
      Alert.alert('Required', 'Name, SKU, and Category are required.');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        brand: form.brand.trim() || 'ANMOL',
        category: form.category,
        description: form.description.trim() || `${form.name.trim()} wholesale pack`,
        wholesalePrice: Number(form.wholesalePrice) || 0,
        mrp: Number(form.mrp) || 0,
        stock: Number(form.stock) || 0,
        minOrderQty: Math.max(1, Number(form.minOrderQty) || 1),
        isFeatured: form.isFeatured,
        isActive: form.isActive,
      };
      if (editing) {
        await apiRequest(`/api/admin/products/${editing._id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        await apiRequest('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
      }
      setModalOpen(false);
      await loadAll();
    } catch (err) {
      Alert.alert('Save Error', err instanceof Error ? err.message : 'Unable to save product');
    } finally {
      setSaving(false);
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Catalog & Stock</Text>
          <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
            <Ionicons name="add" size={18} color={COLORS.white} />
            <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 13 }}>Add SKU</Text>
          </TouchableOpacity>
        </View>
        <TextInput
          style={styles.searchInput}
          placeholder="Search product name, SKU, brand..."
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={loadAll}
        />
      </View>

      {loading && products.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : (
        <FlatList
          data={products}
          keyExtractor={(item) => item._id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadAll();
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          renderItem={({ item }) => {
            const cat = typeof item.category === 'object' ? item.category.name : '';
            return (
              <TouchableOpacity style={styles.card} onPress={() => openEdit(item)}>
                <View style={styles.rowBetween}>
                  <Text style={styles.name} numberOfLines={2}>
                    {item.name}
                  </Text>
                  <Text style={styles.price}>₹{item.wholesalePrice}</Text>
                </View>
                <Text style={styles.meta}>
                  {item.sku} • {cat} • MRP ₹{item.mrp}
                </Text>
                <View style={[styles.rowBetween, { marginTop: 8 }]}>
                  <Text style={styles.stockText}>
                    Stock: {item.stock} • MOQ: {item.minOrderQty} {item.unit}
                  </Text>
                  <Text style={{ color: COLORS.orange, fontWeight: '800', fontSize: 12 }}>
                    Edit →
                  </Text>
                </View>
              </TouchableOpacity>
            );
          }}
        />
      )}

      <Modal visible={modalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <ScrollView contentContainerStyle={styles.modalCard}>
            <Text style={styles.modalTitle}>
              {editing ? 'Edit Wholesale Product' : 'Add Wholesale Product'}
            </Text>

            <Text style={styles.label}>Product Name</Text>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
            />

            <Text style={styles.label}>SKU</Text>
            <TextInput
              style={styles.input}
              autoCapitalize="characters"
              value={form.sku}
              onChangeText={(v) => setForm((f) => ({ ...f, sku: v }))}
            />

            <Text style={styles.label}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {categories.map((c) => (
                <TouchableOpacity
                  key={c._id}
                  style={[styles.catChip, form.category === c._id && styles.catChipActive]}
                  onPress={() => setForm((f) => ({ ...f, category: c._id }))}
                >
                  <Text
                    style={{
                      fontSize: 11,
                      fontWeight: '700',
                      color: form.category === c._id ? COLORS.white : COLORS.text,
                    }}
                  >
                    {c.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Wholesale ₹</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={form.wholesalePrice}
                  onChangeText={(v) => setForm((f) => ({ ...f, wholesalePrice: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>MRP ₹</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={form.mrp}
                  onChangeText={(v) => setForm((f) => ({ ...f, mrp: v }))}
                />
              </View>
            </View>

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Stock</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={form.stock}
                  onChangeText={(v) => setForm((f) => ({ ...f, stock: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Min Order Qty</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={form.minOrderQty}
                  onChangeText={(v) => setForm((f) => ({ ...f, minOrderQty: v }))}
                />
              </View>
            </View>

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={styles.input}
              multiline
              value={form.description}
              onChangeText={(v) => setForm((f) => ({ ...f, description: v }))}
            />

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Featured on Home</Text>
              <Switch
                value={form.isFeatured}
                onValueChange={(v) => setForm((f) => ({ ...f, isFeatured: v }))}
              />
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Active in Catalog</Text>
              <Switch
                value={form.isActive}
                onValueChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
              />
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 10 }}>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setModalOpen(false)}
              >
                <Text style={{ fontWeight: '700' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.mBtn, { backgroundColor: COLORS.orange }]}
                disabled={saving}
                onPress={saveProduct}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>
                  {saving ? 'Saving...' : 'Save Product'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { backgroundColor: COLORS.navy, paddingTop: 48, paddingBottom: 14, paddingHorizontal: 14, gap: 10 },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  title: { color: COLORS.white, fontSize: 20, fontWeight: '900' },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: COLORS.orange,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 9,
  },
  searchInput: { backgroundColor: COLORS.white, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  name: { fontSize: 14, fontWeight: '800', color: COLORS.navy, flex: 1, paddingRight: 10 },
  price: { fontSize: 17, fontWeight: '900', color: COLORS.orangeDark },
  meta: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  stockText: { fontSize: 12, fontWeight: '700', color: COLORS.text },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.6)',
    justifyContent: 'center',
    padding: 16,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 8 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy, marginBottom: 4 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 4 },
  input: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
  },
  catChip: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  catChipActive: { backgroundColor: COLORS.navy, borderColor: COLORS.navy },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
