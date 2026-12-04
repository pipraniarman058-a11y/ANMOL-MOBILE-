import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Image,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest, resolveImageUrl } from '../api/client';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import { Product } from '../types';
import { COLORS } from '../theme/colors';

export function ProductDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const { productId } = route.params;
  const { addToCart } = useCart();
  const { subscribeProducts } = useSocket();

  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    apiRequest<{ product: Product }>(`/api/catalog/products/${productId}`)
      .then((res) => {
        setProduct(res.product);
        setQty(res.product.minOrderQty || 1);
      })
      .catch((err) => Alert.alert('Error', err instanceof Error ? err.message : 'Not found'))
      .finally(() => setLoading(false));
  }, [productId]);

  useEffect(() => {
    return subscribeProducts((event) => {
      if (event.type === 'deleted' && event.productId === productId) {
        setProduct(null);
        return;
      }
      if (event.type === 'updated' && event.product._id === productId) {
        if (event.product.isActive === false) {
          setProduct(null);
        } else {
          setProduct(event.product);
          setQty((q) => Math.max(event.product.minOrderQty || 1, q));
        }
      }
    });
  }, [subscribeProducts, productId]);

  async function handleAdd() {
    if (!product) return;
    setAdding(true);
    try {
      await addToCart(product._id, qty);
      Alert.alert('Added to Cart', `${qty} ${product.unit} added to your wholesale cart.`, [
        { text: 'Continue Shopping', style: 'cancel' },
        { text: 'Go to Cart', onPress: () => navigation.navigate('Cart') },
      ]);
    } catch (err) {
      Alert.alert('Cannot Add', err instanceof Error ? err.message : 'Failed');
    } finally {
      setAdding(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.orange} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.center}>
        <Text>Product unavailable.</Text>
      </View>
    );
  }

  const catName = typeof product.category === 'object' ? product.category.name : 'Accessory';
  const specs = product.specifications ? Object.entries(product.specifications) : [];

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 100 }}>
        <View style={styles.imageGallery}>
          {product.images.length > 0 ? (
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false}>
              {product.images.map((img, idx) => (
                <Image
                  key={idx}
                  source={{ uri: resolveImageUrl(img.url) }}
                  style={styles.heroImage}
                  resizeMode="cover"
                />
              ))}
            </ScrollView>
          ) : (
            <View style={styles.placeholderHero}>
              <Ionicons name="phone-portrait-outline" size={64} color={COLORS.navy} />
              <Text style={styles.placeholderLabel}>{product.brand}</Text>
            </View>
          )}
        </View>

        <View style={styles.card}>
          <View style={styles.topRow}>
            <Text style={styles.catBadge}>{catName}</Text>
            <Text style={styles.sku}>SKU: {product.sku}</Text>
          </View>

          <Text style={styles.name}>{product.name}</Text>
          <Text style={styles.brand}>Brand: {product.brand}</Text>

          <View style={styles.priceBox}>
            <View>
              <Text style={styles.priceLabel}>Wholesale Rate (Excl. GST)</Text>
              <Text style={styles.wholesalePrice}>
                ₹{product.wholesalePrice} <Text style={styles.unit}>/ {product.unit}</Text>
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.mrp}>MRP ₹{product.mrp}</Text>
              <Text style={styles.gst}>GST: {product.gstPercent}%</Text>
            </View>
          </View>

          <View style={styles.badgesRow}>
            <View style={styles.infoPill}>
              <Ionicons name="layers-outline" size={15} color={COLORS.orange} />
              <Text style={styles.infoPillText}>
                Min Order: {product.minOrderQty} {product.unit}
              </Text>
            </View>
            <View
              style={[
                styles.infoPill,
                { backgroundColor: product.stock > 0 ? COLORS.successSoft : COLORS.dangerSoft },
              ]}
            >
              <Ionicons
                name="cube-outline"
                size={15}
                color={product.stock > 0 ? COLORS.success : COLORS.danger}
              />
              <Text
                style={[
                  styles.infoPillText,
                  { color: product.stock > 0 ? COLORS.success : COLORS.danger },
                ]}
              >
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of Stock'}
              </Text>
            </View>
          </View>

          <Text style={styles.sectionHeading}>Product Overview</Text>
          <Text style={styles.desc}>{product.description}</Text>

          {specs.length > 0 && (
            <>
              <Text style={styles.sectionHeading}>Specifications</Text>
              <View style={styles.specsTable}>
                {specs.map(([k, v]) => (
                  <View key={k} style={styles.specRow}>
                    <Text style={styles.specKey}>{k}</Text>
                    <Text style={styles.specVal}>{v}</Text>
                  </View>
                ))}
              </View>
            </>
          )}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <View style={styles.stepper}>
          <TouchableOpacity
            style={styles.stepBtn}
            onPress={() => setQty((q) => Math.max(product.minOrderQty, q - 1))}
          >
            <Ionicons name="remove" size={18} color={COLORS.navy} />
          </TouchableOpacity>
          <Text style={styles.qtyText}>{qty}</Text>
          <TouchableOpacity
            style={styles.stepBtn}
            onPress={() => setQty((q) => Math.min(product.stock, q + 1))}
          >
            <Ionicons name="add" size={18} color={COLORS.navy} />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={[
            styles.addCartBtn,
            (adding || product.stock < product.minOrderQty) && { opacity: 0.6 },
          ]}
          disabled={adding || product.stock < product.minOrderQty}
          onPress={handleAdd}
        >
          <Ionicons name="cart" size={18} color={COLORS.white} />
          <Text style={styles.addCartText}>
            Add ₹{(product.wholesalePrice * qty).toLocaleString('en-IN')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imageGallery: { height: 260, backgroundColor: '#E2E8F0' },
  heroImage: { width: 380, height: 260 },
  placeholderHero: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF2F7' },
  placeholderLabel: { fontSize: 13, fontWeight: '800', color: COLORS.navy, marginTop: 8 },
  card: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    marginTop: -18,
    padding: 18,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catBadge: {
    backgroundColor: COLORS.navy,
    color: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
    fontSize: 11,
    fontWeight: '800',
  },
  sku: { fontSize: 12, color: COLORS.textMuted, fontWeight: '700' },
  name: { fontSize: 20, fontWeight: '800', color: COLORS.text, marginTop: 10 },
  brand: { fontSize: 13, color: COLORS.textMuted, marginTop: 3 },
  priceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 14,
    padding: 14,
    marginTop: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  priceLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  wholesalePrice: { fontSize: 24, fontWeight: '900', color: COLORS.navy },
  unit: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  mrp: { fontSize: 13, color: COLORS.textMuted, textDecorationLine: 'line-through' },
  gst: { fontSize: 12, fontWeight: '700', color: COLORS.navy, marginTop: 2 },
  badgesRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
  },
  infoPillText: { fontSize: 12, fontWeight: '700', color: COLORS.orangeDark },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy, marginTop: 18, marginBottom: 6 },
  desc: { fontSize: 14, color: COLORS.textMuted, lineHeight: 20 },
  specsTable: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 10,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  specKey: { fontSize: 13, fontWeight: '700', color: COLORS.textMuted },
  specVal: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  bottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: COLORS.white,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 10,
  },
  stepBtn: { padding: 6 },
  qtyText: { fontSize: 16, fontWeight: '800', color: COLORS.navy, minWidth: 28, textAlign: 'center' },
  addCartBtn: {
    flex: 1,
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  addCartText: { color: COLORS.white, fontSize: 15, fontWeight: '800' },
});
