import React, { memo, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { COLORS } from '../theme/colors';
import { resolveImageUrl } from '../api/client';
import { useWishlist } from '../context/WishlistContext';

interface Props {
  product: Product;
  onPress: () => void;
  onQuickAdd?: () => Promise<void> | void;
  compact?: boolean;
  badgeText?: string;
}

export const ProductCard = memo(function ProductCard({
  product,
  onPress,
  onQuickAdd,
  compact,
  badgeText,
}: Props) {
  const { isWishlisted, toggleWishlist } = useWishlist();
  const [adding, setAdding] = useState(false);
  const saved = isWishlisted(product._id);

  const imageUri = resolveImageUrl(product.images?.[0]?.url, 480);
  const marginPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const outOfStock = product.stock < product.minOrderQty;

  async function handleQuickAddPress() {
    if (!onQuickAdd || outOfStock || adding) return;
    setAdding(true);
    try {
      await onQuickAdd();
    } finally {
      setAdding(false);
    }
  }

  return (
    <TouchableOpacity
      activeOpacity={0.9}
      onPress={onPress}
      style={[styles.card, compact && styles.compactCard]}
    >
      <View style={styles.imageBox}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderBox}>
            <Ionicons name="phone-portrait-outline" size={34} color={COLORS.navy} />
            <Text style={styles.placeholderBrand}>{product.brand}</Text>
          </View>
        )}

        {badgeText ? (
          <View style={[styles.discountBadge, { backgroundColor: COLORS.orange }]}>
            <Text style={styles.discountText}>{badgeText}</Text>
          </View>
        ) : marginPct > 0 ? (
          <View style={styles.discountBadge}>
            <Text style={styles.discountText}>{marginPct}% OFF</Text>
          </View>
        ) : null}

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.heartBtn}
          onPress={(e) => {
            e.stopPropagation();
            toggleWishlist(product);
          }}
        >
          <Ionicons
            name={saved ? 'heart' : 'heart-outline'}
            size={17}
            color={saved ? '#EF4444' : COLORS.navy}
          />
        </TouchableOpacity>

        <View
          style={[
            styles.stockChip,
            { backgroundColor: outOfStock ? COLORS.dangerSoft : COLORS.successSoft },
          ]}
        >
          <Text
            style={[
              styles.stockChipText,
              { color: outOfStock ? COLORS.danger : COLORS.success },
            ]}
          >
            {outOfStock ? 'OUT OF STOCK' : `Stock: ${product.stock}`}
          </Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={styles.brand} numberOfLines={1}>
          {product.brand}
        </Text>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>

        <View style={styles.priceRow}>
          <Text style={styles.wholesalePrice}>₹{product.wholesalePrice}</Text>
          {product.mrp > product.wholesalePrice && (
            <Text style={styles.mrp}>₹{product.mrp}</Text>
          )}
        </View>

        <Text style={styles.moqLine}>
          MOQ: {product.minOrderQty} {product.unit}
        </Text>

        {onQuickAdd && (
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.addBtn, (outOfStock || adding) && styles.addBtnDisabled]}
            disabled={outOfStock || adding}
            onPress={(e) => {
              e.stopPropagation();
              void handleQuickAddPress();
            }}
          >
            <Ionicons name="cart-outline" size={14} color={COLORS.white} />
            <Text style={styles.addBtnText}>
              {outOfStock ? 'Unavailable' : adding ? 'Adding...' : 'Add to Cart'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: '#E8EEF5',
    overflow: 'hidden',
    elevation: 4,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.08,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    flex: 1,
  },
  compactCard: {
    width: 182,
    flex: 0,
    marginRight: 12,
  },
  imageBox: {
    height: 152,
    backgroundColor: '#F8FAFC',
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  placeholderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF3F9',
  },
  placeholderBrand: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.navy,
    marginTop: 5,
    letterSpacing: 0.8,
  },
  discountBadge: {
    position: 'absolute',
    top: 9,
    left: 9,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  discountText: {
    color: COLORS.white,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  heartBtn: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  stockChip: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  stockChipText: { fontSize: 10, fontWeight: '800' },
  body: { padding: 12, gap: 3, flex: 1 },
  brand: {
    fontSize: 10.5,
    fontWeight: '800',
    color: COLORS.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  name: { fontSize: 13.5, fontWeight: '800', color: COLORS.navy, minHeight: 36 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 7, marginTop: 3 },
  wholesalePrice: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  mrp: {
    fontSize: 12,
    color: '#94A3B8',
    textDecorationLine: 'line-through',
    fontWeight: '600',
  },
  moqLine: { fontSize: 11, color: COLORS.orangeDark, fontWeight: '700', marginBottom: 6 },
  addBtn: {
    marginTop: 'auto',
    backgroundColor: COLORS.orange,
    borderRadius: 11,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  addBtnDisabled: { backgroundColor: '#CBD5E1' },
  addBtnText: { color: COLORS.white, fontSize: 12, fontWeight: '800' },
});
