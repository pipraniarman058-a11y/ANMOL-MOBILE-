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
  Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../api/client';
import { SmartImage } from '../components/SmartImage';
import { useCart } from '../context/CartContext';
import { useSocket } from '../context/SocketContext';
import { useWishlist } from '../context/WishlistContext';
import { Product } from '../types';
import { COLORS } from '../theme/colors';

const SCREEN_WIDTH = Dimensions.get('window').width;

export function ProductDetailScreen({ route, navigation }: { route: any; navigation: any }) {
  const { productId } = route.params as { productId: string };
  const { addToCart } = useCart();
  const { subscribeProducts } = useSocket();
  const { isWishlisted, toggleWishlist } = useWishlist();

  const [product, setProduct] = useState<Product | null>(null);
  const [qty, setQty] = useState(1);
  const [slideIdx, setSlideIdx] = useState(0);
  const [loading, setLoading] = useState(true);
  const [adding, setAdding] = useState(false);

  useEffect(() => {
    apiRequest<{ product: Product }>(`/api/catalog/products/${productId}`)
      .then((res) => {
        setProduct(res.product);
        setQty(Math.max(1, res.product.minOrderQty || 1));
      })
      .catch((err) => Alert.alert('Error', err instanceof Error ? err.message : 'Not found'))
      .finally(() => setLoading(false));
  }, [productId]);

  useEffect(() => {
    return subscribeProducts((event) => {
      if (event.type === 'cleared' || (event.type === 'deleted' && event.productId === productId)) {
        Alert.alert('Removed', 'This product is no longer available.');
        navigation.goBack();
      } else if (event.type === 'updated' && event.product._id === productId) {
        if (event.product.isActive === false) {
          Alert.alert('Unavailable', 'This product is currently unavailable.');
          navigation.goBack();
          return;
        }
        setProduct(event.product);
        setQty((current) => Math.max(event.product.minOrderQty || 1, current));
      }
    });
  }, [navigation, productId, subscribeProducts]);

  async function handleAction(goCheckout = false) {
    if (!product) return;
    setAdding(true);
    try {
      await addToCart(product._id, qty);
      if (goCheckout) {
        navigation.navigate('Cart');
      } else {
        Alert.alert('Added to Cart', `${qty} ${product.unit} of ${product.name} added to cart.`, [
          { text: 'Continue Shopping' },
          { text: 'View Cart', onPress: () => navigation.navigate('Cart') },
        ]);
      }
    } catch (err) {
      Alert.alert('Cart Error', err instanceof Error ? err.message : 'Could not add item');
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
        <Text style={{ fontWeight: '700', color: COLORS.navy }}>Product unavailable.</Text>
      </View>
    );
  }

  const catName = typeof product.category === 'object' ? product.category.name : 'Accessory';
  const specs = product.specifications ? Object.entries(product.specifications) : [];
  const saved = isWishlisted(product._id);
  const discountPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const outOfStock = product.stock < product.minOrderQty;

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 112 }}>
        <View style={styles.imageGallery}>
          {product.images.length > 0 ? (
            <ScrollView
              horizontal
              pagingEnabled
              showsHorizontalScrollIndicator={false}
              onMomentumScrollEnd={(e) => {
                setSlideIdx(Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH));
              }}
            >
              {product.images.map((img, idx) => (
                <View key={idx} style={{ width: SCREEN_WIDTH, height: 300, backgroundColor: COLORS.white }}>
                  <SmartImage
                    src={img.url}
                    widthHint={1080}
                    style={styles.heroImage}
                    resizeMode="contain"
                    fallbackBrand={product.brand}
                    iconSize={72}
                  />
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.placeholderHero}>
              <Ionicons name="phone-portrait-outline" size={72} color={COLORS.navy} />
              <Text style={styles.placeholderLabel}>{product.brand}</Text>
            </View>
          )}

          {discountPct > 0 && (
            <View style={styles.discountChip}>
              <Text style={styles.discountChipText}>{discountPct}% OFF MRP</Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.wishlistBtn}
            onPress={() => toggleWishlist(product)}
          >
            <Ionicons
              name={saved ? 'heart' : 'heart-outline'}
              size={22}
              color={saved ? '#EF4444' : COLORS.navy}
            />
          </TouchableOpacity>

          {product.images.length > 1 && (
            <View style={styles.galleryDots}>
              {product.images.map((_, i) => (
                <View key={i} style={[styles.gDot, slideIdx === i && styles.gDotActive]} />
              ))}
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
              <Text style={styles.priceLabel}>Wholesale Selling Price</Text>
              <Text style={styles.wholesalePrice}>
                ₹{product.wholesalePrice}{' '}
                <Text style={styles.unit}>/ {product.unit}</Text>
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              {product.mrp > product.wholesalePrice && (
                <Text style={styles.mrp}>MRP ₹{product.mrp}</Text>
              )}
              {discountPct > 0 && (
                <Text style={styles.saveText}>Save {discountPct}% Margin</Text>
              )}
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

          <View style={styles.qtySection}>
            <Text style={styles.qtyTitle}>Order Quantity</Text>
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
                onPress={() => setQty((q) => Math.min(Math.max(product.minOrderQty, product.stock), q + 1))}
              >
                <Ionicons name="add" size={18} color={COLORS.navy} />
              </TouchableOpacity>
            </View>
          </View>

          {Boolean(product.description?.trim()) && (
            <>
              <Text style={styles.sectionHeading}>Product Highlights</Text>
              <Text style={styles.desc}>{product.description}</Text>
            </>
          )}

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
        <TouchableOpacity
          style={[styles.addCartBtn, (adding || outOfStock) && { opacity: 0.55 }]}
          disabled={adding || outOfStock}
          onPress={() => handleAction(false)}
        >
          <Ionicons name="cart-outline" size={18} color={COLORS.white} />
          <Text style={styles.addCartText}>Add to Cart</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.buyNowBtn, (adding || outOfStock) && { opacity: 0.55 }]}
          disabled={adding || outOfStock}
          onPress={() => handleAction(true)}
        >
          <Ionicons name="flash" size={18} color={COLORS.white} />
          <Text style={styles.addCartText}>
            Buy ₹{(product.wholesalePrice * qty).toLocaleString('en-IN')}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  imageGallery: { height: 300, backgroundColor: COLORS.white, position: 'relative' },
  heroImage: { width: '100%', height: 300 },
  placeholderHero: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EDF2F7' },
  placeholderLabel: { fontSize: 13, fontWeight: '800', color: COLORS.navy, marginTop: 8 },
  discountChip: {
    position: 'absolute',
    top: 14,
    left: 14,
    backgroundColor: COLORS.orange,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  discountChipText: { color: COLORS.white, fontSize: 11, fontWeight: '900' },
  wishlistBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
  },
  galleryDots: {
    position: 'absolute',
    bottom: 26,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 6,
  },
  gDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: 'rgba(11,31,58,0.25)' },
  gDotActive: { width: 20, backgroundColor: COLORS.orange },
  card: {
    backgroundColor: COLORS.white,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    marginTop: -18,
    padding: 18,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  catBadge: {
    backgroundColor: COLORS.navy,
    color: COLORS.white,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    fontSize: 11,
    fontWeight: '800',
  },
  sku: { fontSize: 12, color: COLORS.textMuted, fontWeight: '700' },
  name: { fontSize: 21, fontWeight: '900', color: COLORS.navy, marginTop: 10, lineHeight: 27 },
  brand: { fontSize: 13, color: COLORS.textMuted, marginTop: 3, fontWeight: '600' },
  priceBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#F8FAFC',
    borderRadius: 16,
    padding: 15,
    marginTop: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  priceLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  wholesalePrice: { fontSize: 26, fontWeight: '900', color: COLORS.navy },
  unit: { fontSize: 13, fontWeight: '600', color: COLORS.textMuted },
  mrp: { fontSize: 14, color: '#94A3B8', textDecorationLine: 'line-through', fontWeight: '600' },
  saveText: { fontSize: 12, fontWeight: '800', color: COLORS.success, marginTop: 2 },
  badgesRow: { flexDirection: 'row', gap: 10, marginTop: 14, flexWrap: 'wrap' },
  infoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  infoPillText: { fontSize: 12, fontWeight: '700', color: COLORS.orangeDark },
  qtySection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 16,
    padding: 12,
    borderRadius: 14,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  qtyTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 4,
    gap: 12,
  },
  stepBtn: { padding: 6 },
  qtyText: { fontSize: 16, fontWeight: '900', color: COLORS.navy, minWidth: 28, textAlign: 'center' },
  sectionHeading: { fontSize: 15, fontWeight: '800', color: COLORS.navy, marginTop: 18, marginBottom: 6 },
  desc: { fontSize: 14, color: COLORS.textMuted, lineHeight: 20 },
  specsTable: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 14,
    overflow: 'hidden',
  },
  specRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 11,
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
    gap: 10,
    elevation: 10,
  },
  addCartBtn: {
    flex: 1,
    backgroundColor: COLORS.navy,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  buyNowBtn: {
    flex: 1,
    backgroundColor: COLORS.orange,
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  addCartText: { color: COLORS.white, fontSize: 14.5, fontWeight: '800' },
});
