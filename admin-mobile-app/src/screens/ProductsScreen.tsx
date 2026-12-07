import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  Image,
  Platform,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { io } from 'socket.io-client';
import {
  API_BASE_URL,
  apiRequest,
  getAdminSession,
  getMemoryCache,
  resolveImageUrl,
  resolveRawImageUrl,
  setMemoryCache,
} from '../api/client';
import { Category, Product } from '../types';
import { COLORS } from '../theme/colors';

function ProductThumb({ url }: { url?: string }) {
  const optimized = resolveImageUrl(url, 480);
  const raw = resolveRawImageUrl(url);
  const [src, setSrc] = useState<string | undefined>(optimized);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setSrc(resolveImageUrl(url, 480));
    setFailed(false);
  }, [url]);

  if (!src || failed) {
    return (
      <View style={styles.thumbPlaceholder}>
        <Ionicons name="cube-outline" size={22} color={COLORS.navy} />
      </View>
    );
  }

  return (
    <Image
      source={{ uri: src }}
      style={styles.thumb}
      onError={() => {
        if (raw && src !== raw) {
          setSrc(raw);
        } else {
          setFailed(true);
        }
      }}
    />
  );
}

interface CachedCatalog {
  products: Product[];
  categories: Category[];
}

export function ProductsScreen() {
  const initialCache = getMemoryCache<CachedCatalog>('products_ALL');
  const [products, setProducts] = useState<Product[]>(initialCache?.products ?? []);
  const [categories, setCategories] = useState<Category[]>(initialCache?.categories ?? []);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(!initialCache);
  const [refreshing, setRefreshing] = useState(false);
  const lastQueryRef = useRef<{ key: string; ts: number }>({ key: '', ts: 0 });

  const [modalOpen, setModalOpen] = useState(false);
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catNameInput, setCatNameInput] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [editing, setEditing] = useState<Product | null>(null);
  const [selectedImages, setSelectedImages] = useState<ImagePicker.ImagePickerAsset[]>([]);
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
  const [uploadStatus, setUploadStatus] = useState('');

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 280);
    return () => clearTimeout(timer);
  }, [search]);

  const loadAll = useCallback(async (force = false) => {
    const cacheKey = debouncedSearch || 'ALL';
    const cached = !debouncedSearch ? getMemoryCache<CachedCatalog>('products_ALL') : null;
    if (cached) {
      setProducts(cached.products);
      setCategories(cached.categories);
      setLoading(false);
    }
    if (
      !force &&
      lastQueryRef.current.key === cacheKey &&
      Date.now() - lastQueryRef.current.ts < 15_000
    ) {
      setLoading(false);
      setRefreshing(false);
      return;
    }
    try {
      const qs = debouncedSearch ? `?search=${encodeURIComponent(debouncedSearch)}` : '';
      const [prodRes, catRes] = await Promise.all([
        apiRequest<{ products: Product[] }>(`/api/admin/products${qs}`),
        apiRequest<{ categories: Category[] }>('/api/admin/categories'),
      ]);
      setProducts(prodRes.products);
      setCategories(catRes.categories);
      if (!debouncedSearch) {
        setMemoryCache<CachedCatalog>('products_ALL', {
          products: prodRes.products,
          categories: catRes.categories,
        });
      }
      lastQueryRef.current = { key: cacheKey, ts: Date.now() };
    } catch (err) {
      if (!cached) {
        Alert.alert('Error', err instanceof Error ? err.message : 'Failed to load products');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [debouncedSearch]);

  useFocusEffect(
    useCallback(() => {
      loadAll(false);
    }, [loadAll])
  );

  // Real-time Socket.IO listener so stock & product edits sync live
  useEffect(() => {
    let active = true;
    let socketInstance: ReturnType<typeof io> | null = null;

    getAdminSession().then((session) => {
      const accessToken = session?.accessToken;
      if (!active || !accessToken) return;
      socketInstance = io(API_BASE_URL, {
        auth: { token: accessToken },
        transports: ['websocket', 'polling'],
      });

      socketInstance.on('product:created', ({ product }: { product: Product }) => {
        setProducts((prev) =>
          prev.some((p) => p._id === product._id) ? prev : [product, ...prev]
        );
      });

      socketInstance.on('product:updated', ({ product }: { product: Product }) => {
        setProducts((prev) =>
          prev.map((p) => (p._id === product._id ? product : p))
        );
      });

      socketInstance.on('product:deleted', ({ productId }: { productId: string }) => {
        setProducts((prev) => prev.filter((p) => p._id !== productId));
      });

      socketInstance.on('products:cleared', () => {
        setProducts([]);
      });
    });

    return () => {
      active = false;
      socketInstance?.disconnect();
    };
  }, []);

  function openAdd() {
    setEditing(null);
    setSelectedImages([]);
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
    setSelectedImages([]);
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

  async function pickImages() {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission Required', 'Allow photo gallery access to upload product images.');
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsMultipleSelection: true,
      quality: 0.78,
      selectionLimit: 12,
    });
    if (!result.canceled && result.assets.length > 0) {
      setSelectedImages((prev) => [...prev, ...result.assets].slice(0, 12));
    }
  }

  async function removeExistingImage(productId: string, publicId: string) {
    try {
      const res = await apiRequest<{ product: Product }>(
        `/api/admin/products/${productId}/images`,
        {
          method: 'DELETE',
          body: JSON.stringify({ publicId }),
        }
      );
      setEditing(res.product);
      setProducts((prev) => prev.map((p) => (p._id === res.product._id ? res.product : p)));
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Failed to remove image');
    }
  }

  async function saveProduct() {
    if (saving) return;
    if (!form.name.trim() || !form.sku.trim() || !form.category) {
      Alert.alert('Required', 'Name, SKU, and Category are required.');
      return;
    }
    setSaving(true);
    setUploadStatus('Saving product details...');
    try {
      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim().toUpperCase(),
        brand: form.brand.trim() || 'ANMOL',
        category: form.category,
        description: form.description.trim() || `${form.name.trim()} wholesale pack`,
        wholesalePrice: Number(form.wholesalePrice) || 0,
        mrp: Number(form.mrp) || 0,
        gstPercent: 0,
        stock: Number(form.stock) || 0,
        minOrderQty: Math.max(1, Number(form.minOrderQty) || 1),
        isFeatured: form.isFeatured,
        isActive: form.isActive,
      };

      let savedProduct: Product;
      if (editing) {
        const res = await apiRequest<{ product: Product }>(`/api/admin/products/${editing._id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        savedProduct = res.product;
      } else {
        const res = await apiRequest<{ product: Product }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        savedProduct = res.product;
        setEditing(savedProduct);
      }

      if (selectedImages.length > 0) {
        const remaining = [...selectedImages];
        const batchSize = 3;
        let uploadedCount = 0;
        const total = remaining.length;

        while (remaining.length > 0) {
          const chunk = remaining.slice(0, batchSize);
          setUploadStatus(
            `Uploading images ${uploadedCount + 1}-${uploadedCount + chunk.length} of ${total}...`
          );
          const fd = new FormData();
          chunk.forEach((asset, idx) => {
            const ext = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
            const mime = asset.mimeType || (ext === 'png' ? 'image/png' : 'image/jpeg');
            fd.append('images', {
              uri: asset.uri,
              name: asset.fileName || `product-${Date.now()}-${uploadedCount + idx}.${ext}`,
              type: mime,
            } as unknown as Blob);
          });
          await apiRequest(`/api/admin/products/${savedProduct._id}/images`, {
            method: 'POST',
            body: fd,
          });
          uploadedCount += chunk.length;
          remaining.splice(0, chunk.length);
          setSelectedImages([...remaining]);
        }
      }

      setModalOpen(false);
      await loadAll(true);
    } catch (err) {
      Alert.alert(
        'Upload / Save Notice',
        err instanceof Error
          ? `${err.message}. Product is saved — tap Save & Sync Live again to retry remaining images.`
          : 'Unable to save product'
      );
    } finally {
      setUploadStatus('');
      setSaving(false);
    }
  }

  async function toggleActive(p: Product) {
    try {
      await apiRequest(`/api/admin/products/${p._id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: !p.isActive }),
      });
      await loadAll(true);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update status');
    }
  }

  function confirmDelete(p: Product) {
    Alert.alert('Delete Product?', `Permanently delete "${p.name}" (${p.sku})?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          try {
            await apiRequest(`/api/admin/products/${p._id}`, { method: 'DELETE' });
            setModalOpen(false);
            await loadAll(true);
          } catch (err) {
            Alert.alert('Error', err instanceof Error ? err.message : 'Delete failed');
          }
        },
      },
    ]);
  }

  function confirmDeleteAll() {
    Alert.alert(
      'Remove All Products?',
      `Permanently remove all ${products.length} products? Categories and retailers will stay intact.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove All',
          style: 'destructive',
          onPress: async () => {
            try {
              await apiRequest('/api/admin/products?confirm=ALL', { method: 'DELETE' });
              setProducts([]);
              setMemoryCache<CachedCatalog>('products_ALL', { products: [], categories });
            } catch (err) {
              Alert.alert('Error', err instanceof Error ? err.message : 'Failed to clear products');
            }
          },
        },
      ]
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <View style={styles.header}>
        <View style={styles.rowBetween}>
          <Text style={styles.title}>Catalog & Stock</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {products.length > 0 && (
              <TouchableOpacity
                style={[styles.addBtn, { backgroundColor: '#DC2626' }]}
                onPress={confirmDeleteAll}
              >
                <Ionicons name="trash-outline" size={16} color={COLORS.white} />
                <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 12 }}>Clear All</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={[styles.addBtn, { backgroundColor: 'rgba(255,255,255,0.16)' }]}
              onPress={() => {
                setEditingCat(null);
                setCatNameInput('');
                setCatModalOpen(true);
              }}
            >
              <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 12 }}>Categories</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.addBtn} onPress={openAdd}>
              <Ionicons name="add" size={18} color={COLORS.white} />
              <Text style={{ color: COLORS.white, fontWeight: '800', fontSize: 13 }}>Add SKU</Text>
            </TouchableOpacity>
          </View>
        </View>
        <TextInput
          style={styles.searchInput}
          placeholder="Search product name, SKU, brand..."
          placeholderTextColor="#94A3B8"
          value={search}
          onChangeText={setSearch}
          onSubmitEditing={() => loadAll(true)}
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
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={7}
          removeClippedSubviews={Platform.OS === 'android'}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadAll(true);
              }}
            />
          }
          contentContainerStyle={{ padding: 14, gap: 10 }}
          ListEmptyComponent={
            <Text style={{ textAlign: 'center', color: COLORS.textMuted, marginTop: 40 }}>
              No wholesale products found. Tap "Add SKU" to publish one.
            </Text>
          }
          renderItem={({ item }) => {
            const cat = typeof item.category === 'object' ? item.category.name : '';
            return (
              <View style={[styles.card, !item.isActive && { opacity: 0.65 }]}>
                <TouchableOpacity style={{ flexDirection: 'row', gap: 10 }} onPress={() => openEdit(item)}>
                  <ProductThumb url={item.images?.[0]?.url} />
                  <View style={{ flex: 1 }}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.name} numberOfLines={2}>
                        {item.name}
                      </Text>
                      <Text style={styles.price}>₹{item.wholesalePrice}</Text>
                    </View>
                    <Text style={styles.meta}>
                      {item.sku} • {item.brand} • {cat} • MRP ₹{item.mrp}
                    </Text>
                    <Text style={styles.stockText}>
                      Stock: {item.stock} • MOQ: {item.minOrderQty} {item.unit} •{' '}
                      {item.isActive ? 'Published' : 'Hidden'}
                    </Text>
                  </View>
                </TouchableOpacity>

                <View style={styles.cardActions}>
                  <TouchableOpacity
                    style={[styles.miniBtn, { backgroundColor: COLORS.navy }]}
                    onPress={() => openEdit(item)}
                  >
                    <Text style={styles.miniBtnText}>Edit / Image</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[
                      styles.miniBtn,
                      { backgroundColor: item.isActive ? COLORS.warning : COLORS.success },
                    ]}
                    onPress={() => toggleActive(item)}
                  >
                    <Text style={styles.miniBtnText}>
                      {item.isActive ? 'Deactivate' : 'Activate'}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.miniBtn, { backgroundColor: COLORS.danger }]}
                    onPress={() => confirmDelete(item)}
                  >
                    <Text style={styles.miniBtnText}>Delete</Text>
                  </TouchableOpacity>
                </View>
              </View>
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

            <Text style={styles.label}>Product Name *</Text>
            <TextInput
              style={styles.input}
              value={form.name}
              onChangeText={(v) => setForm((f) => ({ ...f, name: v }))}
            />

            <View style={{ flexDirection: 'row', gap: 10 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>SKU *</Text>
                <TextInput
                  style={styles.input}
                  autoCapitalize="characters"
                  value={form.sku}
                  onChangeText={(v) => setForm((f) => ({ ...f, sku: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Brand *</Text>
                <TextInput
                  style={styles.input}
                  value={form.brand}
                  onChangeText={(v) => setForm((f) => ({ ...f, brand: v }))}
                />
              </View>
            </View>

            <Text style={styles.label}>Category *</Text>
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
                <Text style={styles.label}>Wholesale ₹ *</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="numeric"
                  value={form.wholesalePrice}
                  onChangeText={(v) => setForm((f) => ({ ...f, wholesalePrice: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>MRP ₹ *</Text>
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
                <Text style={styles.label}>Stock *</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="number-pad"
                  value={form.stock}
                  onChangeText={(v) => setForm((f) => ({ ...f, stock: v }))}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Min Order Qty *</Text>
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

            <Text style={styles.label}>Product Images</Text>
            <TouchableOpacity style={styles.uploadBtn} onPress={pickImages}>
              <Ionicons name="images-outline" size={18} color={COLORS.navy} />
              <Text style={{ fontWeight: '700', color: COLORS.navy }}>
                Pick Product Images from Gallery
              </Text>
            </TouchableOpacity>

            {(editing?.images?.length || 0) > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
                {editing!.images.map((img) => (
                  <View key={img.publicId} style={{ position: 'relative' }}>
                    <Image source={{ uri: resolveImageUrl(img.url) }} style={styles.previewImg} />
                    <TouchableOpacity
                      style={styles.removeImgBtn}
                      onPress={() => removeExistingImage(editing!._id, img.publicId)}
                    >
                      <Ionicons name="close" size={12} color={COLORS.white} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            {selectedImages.length > 0 && (
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, marginTop: 6 }}>
                {selectedImages.map((img, i) => (
                  <View key={i} style={{ position: 'relative' }}>
                    <Image source={{ uri: img.uri }} style={styles.previewImg} />
                    <TouchableOpacity
                      style={styles.removeImgBtn}
                      onPress={() =>
                        setSelectedImages((prev) => prev.filter((_, idx) => idx !== i))
                      }
                    >
                      <Ionicons name="close" size={12} color={COLORS.white} />
                    </TouchableOpacity>
                  </View>
                ))}
              </ScrollView>
            )}

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Featured on Home</Text>
              <Switch
                value={form.isFeatured}
                onValueChange={(v) => setForm((f) => ({ ...f, isFeatured: v }))}
              />
            </View>

            <View style={styles.rowBetween}>
              <Text style={styles.label}>Active (Visible to Retailers)</Text>
              <Switch
                value={form.isActive}
                onValueChange={(v) => setForm((f) => ({ ...f, isActive: v }))}
              />
            </View>

            {Boolean(uploadStatus) && (
              <Text style={{ fontSize: 12, fontWeight: '800', color: COLORS.orange, marginTop: 6 }}>
                {uploadStatus}
              </Text>
            )}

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
                  {saving ? 'Saving...' : 'Save & Sync Live'}
                </Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </View>
      </Modal>

      {/* Category Manager Modal (Add / Edit / Delete) */}
      <Modal visible={catModalOpen} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={[styles.modalCard, { maxHeight: '85%' }]}>
            <Text style={styles.modalTitle}>Manage Categories</Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                style={[styles.input, { flex: 1 }]}
                placeholder={editingCat ? 'Rename category...' : 'New category name...'}
                value={catNameInput}
                onChangeText={setCatNameInput}
              />
              <TouchableOpacity
                style={[styles.addBtn, { paddingHorizontal: 14 }]}
                onPress={async () => {
                  if (!catNameInput.trim()) return;
                  try {
                    if (editingCat) {
                      await apiRequest(`/api/admin/categories/${editingCat._id}`, {
                        method: 'PUT',
                        body: JSON.stringify({ name: catNameInput.trim() }),
                      });
                    } else {
                      await apiRequest('/api/admin/categories', {
                        method: 'POST',
                        body: JSON.stringify({ name: catNameInput.trim() }),
                      });
                    }
                    setEditingCat(null);
                    setCatNameInput('');
                    await loadAll(true);
                  } catch (err) {
                    Alert.alert('Category Error', err instanceof Error ? err.message : 'Failed');
                  }
                }}
              >
                <Text style={{ color: COLORS.white, fontWeight: '800' }}>
                  {editingCat ? 'Save' : 'Add'}
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView style={{ marginTop: 8 }}>
              {categories.map((c) => (
                <View
                  key={c._id}
                  style={[
                    styles.rowBetween,
                    { paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
                  ]}
                >
                  <Text style={{ fontWeight: '700', color: COLORS.navy, flex: 1 }}>{c.name}</Text>
                  <View style={{ flexDirection: 'row', gap: 6 }}>
                    <TouchableOpacity
                      style={[styles.miniBtn, { backgroundColor: COLORS.navy }]}
                      onPress={() => {
                        setEditingCat(c);
                        setCatNameInput(c.name);
                      }}
                    >
                      <Text style={styles.miniBtnText}>Edit</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[styles.miniBtn, { backgroundColor: COLORS.danger }]}
                      onPress={async () => {
                        try {
                          await apiRequest(`/api/admin/categories/${c._id}`, { method: 'DELETE' });
                          await loadAll(true);
                        } catch (err) {
                          Alert.alert('Cannot Delete', err instanceof Error ? err.message : 'Error');
                        }
                      }}
                    >
                      <Text style={styles.miniBtnText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))}
            </ScrollView>

            <TouchableOpacity
              style={[styles.mBtn, { backgroundColor: '#E2E8F0', flex: 0, marginTop: 8 }]}
              onPress={() => setCatModalOpen(false)}
            >
              <Text style={{ fontWeight: '700' }}>Close</Text>
            </TouchableOpacity>
          </View>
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
    padding: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  thumb: { width: 58, height: 58, borderRadius: 10, backgroundColor: '#F1F5F9' },
  thumbPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 10,
    backgroundColor: '#EEF2F7',
    alignItems: 'center',
    justifyContent: 'center',
  },
  name: { fontSize: 14, fontWeight: '800', color: COLORS.navy, flex: 1, paddingRight: 10 },
  price: { fontSize: 16, fontWeight: '900', color: COLORS.orangeDark },
  meta: { fontSize: 11, color: COLORS.textMuted, marginTop: 3 },
  stockText: { fontSize: 12, fontWeight: '700', color: COLORS.text, marginTop: 4 },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  miniBtn: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  miniBtnText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.6)',
    justifyContent: 'center',
    padding: 14,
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
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: COLORS.navy,
    borderRadius: 10,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
  },
  previewImg: { width: 64, height: 64, borderRadius: 8 },
  removeImgBtn: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: COLORS.danger,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
});
