import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Product } from '../types';
import { COLORS } from '../theme/colors';
import { resolveImageUrl } from '../api/client';

interface Props {
  product: Product;
  onPress: () => void;
  onQuickAdd?: () => void;
  compact?: boolean;
  badgeText?: string;
}

export function ProductCard({ product, onPress, onQuickAdd, compact, badgeText }: Props) {
  const imageUri = resolveImageUrl(product.images?.[0]?.url);
  const marginPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const outOfStock = product.stock < product.minOrderQty;

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      onPress={onPress}
      style={[styles.card, compact && styles.compactCard]}
    >
      <View style={styles.imageBox}>
        {imageUri ? (
          <Image source={{ uri: imageUri }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={styles.placeholderBox}>
            <Ionicons name="phone-portrait-outline" size={32} color={COLORS.navy} />
            <Text style={styles.placeholderBrand}>{product.brand}</Text>
          </View>
        )}

        {badgeText ? (
          <View style={[styles.marginBadge, { backgroundColor: COLORS.orange }]}>
            <Text style={styles.marginBadgeText}>{badgeText}</Text>
          </View>
        ) : marginPct > 0 ? (
          <View style={styles.marginBadge}>
            <Text style={styles.marginBadgeText}>{marginPct}% OFF MRP</Text>
          </View>
        ) : null}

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
          {product.brand} • {product.sku}
        </Text>
        <Text style={styles.name} numberOfLines={2}>
          {product.name}
        </Text>

        <View style={styles.priceRow}>
          <Text style={styles.wholesalePrice}>₹{product.wholesalePrice}</Text>
          <Text style={styles.mrp}>₹{product.mrp}</Text>
        </View>

        <Text style={styles.moqLine}>
          MOQ: {product.minOrderQty} {product.unit}
        </Text>

        {onQuickAdd && (
          <TouchableOpacity
            style={[styles.addBtn, outOfStock && styles.addBtnDisabled]}
            disabled={outOfStock}
            onPress={onQuickAdd}
          >
            <Ionicons name="cart-outline" size={14} color={COLORS.white} />
            <Text style={styles.addBtnText}>
              {outOfStock ? 'Unavailable' : 'Add to Cart'}
            </Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: COLORS.border,
    overflow: 'hidden',
    elevation: 2,
    shadowColor: COLORS.navyDark,
    shadowOpacity: 0.06,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    flex: 1,
  },
  compactCard: {
    width: 176,
    flex: 0,
    marginRight: 12,
  },
  imageBox: {
    height: 126,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  placeholderBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#EEF2F7',
  },
  placeholderBrand: {
    fontSize: 10,
    fontWeight: '800',
    color: COLORS.navy,
    marginTop: 4,
    letterSpacing: 0.6,
  },
  marginBadge: {
    position: 'absolute',
    top: 7,
    left: 7,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  marginBadgeText: { color: COLORS.white, fontSize: 9, fontWeight: '800' },
  stockChip: {
    position: 'absolute',
    bottom: 6,
    right: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  stockChipText: { fontSize: 9, fontWeight: '800' },
  body: { padding: 10, gap: 4 },
  brand: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  name: { fontSize: 13, fontWeight: '700', color: COLORS.text, minHeight: 34 },
  priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 2 },
  wholesalePrice: { fontSize: 17, fontWeight: '900', color: COLORS.navy },
  mrp: { fontSize: 11, color: COLORS.textMuted, textDecorationLine: 'line-through' },
  moqLine: { fontSize: 10, fontWeight: '700', color: COLORS.orangeDark },
  addBtn: {
    marginTop: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.orange,
    paddingVertical: 7,
    borderRadius: 9,
    gap: 5,
  },
  addBtnDisabled: { backgroundColor: '#94A3B8' },
  addBtnText: { color: COLORS.white, fontSize: 11, fontWeight: '800' },
});
