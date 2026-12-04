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
}

export function ProductCard({ product, onPress, onQuickAdd, compact }: Props) {
  const imageUri = resolveImageUrl(product.images?.[0]?.url);
  const marginPct =
    product.mrp > product.wholesalePrice
      ? Math.round(((product.mrp - product.wholesalePrice) / product.mrp) * 100)
      : 0;
  const outOfStock = product.stock < product.minOrderQty;

  return (
    <TouchableOpacity
      activeOpacity={0.85}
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

        {marginPct > 0 && (
          <View style={styles.marginBadge}>
            <Text style={styles.marginBadgeText}>{marginPct}% MARGIN</Text>
          </View>
        )}

        {outOfStock && (
          <View style={styles.oosOverlay}>
            <Text style={styles.oosText}>OUT OF STOCK</Text>
          </View>
        )}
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
          <Text style={styles.mrp}>MRP ₹{product.mrp}</Text>
        </View>

        <View style={styles.footerRow}>
          <View style={styles.moqPill}>
            <Text style={styles.moqText}>
              MOQ: {product.minOrderQty} {product.unit}
            </Text>
          </View>

          {onQuickAdd && !outOfStock && (
            <TouchableOpacity style={styles.addBtn} onPress={onQuickAdd}>
              <Ionicons name="add" size={16} color={COLORS.white} />
              <Text style={styles.addBtnText}>Add</Text>
            </TouchableOpacity>
          )}
        </View>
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
    width: 185,
    flex: 0,
    marginRight: 12,
  },
  imageBox: {
    height: 132,
    backgroundColor: '#F1F5F9',
    position: 'relative',
  },
  image: {
    width: '100%',
    height: '100%',
  },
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
    top: 8,
    left: 8,
    backgroundColor: COLORS.navy,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  marginBadgeText: {
    color: COLORS.white,
    fontSize: 9,
    fontWeight: '800',
  },
  oosOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15,23,42,0.62)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  oosText: {
    color: COLORS.white,
    fontWeight: '800',
    fontSize: 11,
  },
  body: {
    padding: 10,
    gap: 4,
  },
  brand: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.textMuted,
  },
  name: {
    fontSize: 13,
    fontWeight: '700',
    color: COLORS.text,
    minHeight: 34,
  },
  priceRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    marginTop: 2,
  },
  wholesalePrice: {
    fontSize: 17,
    fontWeight: '800',
    color: COLORS.navy,
  },
  mrp: {
    fontSize: 11,
    color: COLORS.textMuted,
    textDecorationLine: 'line-through',
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
  },
  moqPill: {
    backgroundColor: COLORS.orangeSoft,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  moqText: {
    fontSize: 10,
    fontWeight: '700',
    color: COLORS.orangeDark,
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.orange,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
    gap: 2,
  },
  addBtnText: {
    color: COLORS.white,
    fontSize: 12,
    fontWeight: '800',
  },
});
