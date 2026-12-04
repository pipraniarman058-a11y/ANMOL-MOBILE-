import React, { useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useCart } from '../context/CartContext';
import { COLORS } from '../theme/colors';

export function CartScreen({ navigation }: { navigation: any }) {
  const { cart, loading, fetchCart, updateQuantity, removeItem } = useCart();

  useEffect(() => {
    fetchCart().catch(() => undefined);
  }, []);

  async function changeQty(productId: string, newQty: number, minQty: number) {
    if (newQty < minQty) {
      Alert.alert(
        'Remove Item?',
        `Minimum order quantity is ${minQty}. Remove this product from cart?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Remove',
            style: 'destructive',
            onPress: () => removeItem(productId).catch((e) => Alert.alert('Error', e.message)),
          },
        ]
      );
      return;
    }

    try {
      await updateQuantity(productId, newQty);
    } catch (err) {
      Alert.alert('Cart Update', err instanceof Error ? err.message : 'Unable to update quantity');
    }
  }

  const remainingForFreeShipping = Math.max(0, 5000 - cart.subtotal);

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      {loading && cart.items.length === 0 ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color={COLORS.orange} />
        </View>
      ) : cart.items.length === 0 ? (
        <View style={styles.center}>
          <Ionicons name="cart-outline" size={64} color={COLORS.textMuted} />
          <Text style={styles.emptyTitle}>Your Wholesale Cart is Empty</Text>
          <Text style={styles.emptySub}>
            Browse ANMOL MOBILE categories and add products meeting MOQ.
          </Text>
          <TouchableOpacity
            style={styles.browseBtn}
            onPress={() => navigation.navigate('MainTabs', { screen: 'Category' })}
          >
            <Text style={styles.browseBtnText}>Browse Catalog</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <>
          <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 }}>
            <View style={styles.shippingBanner}>
              <Ionicons name="car-outline" size={18} color={COLORS.navy} />
              <Text style={styles.shippingText}>
                {remainingForFreeShipping === 0
                  ? 'Free wholesale freight unlocked on this order!'
                  : `Add ₹${remainingForFreeShipping.toLocaleString('en-IN')} more for FREE freight`}
              </Text>
            </View>

            {cart.items.map((item) => (
              <View key={item.product._id} style={styles.itemCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.itemSku}>
                    {item.product.brand} • {item.product.sku}
                  </Text>
                  <Text style={styles.itemName}>{item.product.name}</Text>
                  <Text style={styles.itemPrice}>
                    ₹{item.product.wholesalePrice} / {item.product.unit} (+{item.product.gstPercent}% GST)
                  </Text>
                  <Text style={styles.moqNote}>
                    MOQ: {item.product.minOrderQty} • Line Total: ₹{item.lineTotal.toLocaleString('en-IN')}
                  </Text>
                </View>

                <View style={styles.rightControls}>
                  <TouchableOpacity onPress={() => removeItem(item.product._id)}>
                    <Ionicons name="trash-outline" size={18} color={COLORS.danger} />
                  </TouchableOpacity>
                  <View style={styles.stepper}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() =>
                        changeQty(item.product._id, item.quantity - 1, item.product.minOrderQty)
                      }
                    >
                      <Ionicons name="remove" size={15} color={COLORS.navy} />
                    </TouchableOpacity>
                    <Text style={styles.qtyVal}>{item.quantity}</Text>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() =>
                        changeQty(item.product._id, item.quantity + 1, item.product.minOrderQty)
                      }
                    >
                      <Ionicons name="add" size={15} color={COLORS.navy} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}

            <View style={styles.summaryCard}>
              <Text style={styles.summaryTitle}>Wholesale Bill Summary</Text>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Subtotal ({cart.totalUnits} units)</Text>
                <Text style={styles.summaryValue}>₹{cart.subtotal.toLocaleString('en-IN')}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>GST</Text>
                <Text style={styles.summaryValue}>₹{cart.gstAmount.toLocaleString('en-IN')}</Text>
              </View>
              <View style={styles.summaryRow}>
                <Text style={styles.summaryLabel}>Wholesale Freight</Text>
                <Text style={styles.summaryValue}>
                  {cart.shippingFee === 0 ? 'FREE' : `₹${cart.shippingFee}`}
                </Text>
              </View>
              <View style={[styles.summaryRow, styles.totalRow]}>
                <Text style={styles.totalLabel}>Payable Total</Text>
                <Text style={styles.totalValue}>₹{cart.totalAmount.toLocaleString('en-IN')}</Text>
              </View>
            </View>
          </ScrollView>

          <View style={styles.footerBar}>
            <View>
              <Text style={styles.footerLabel}>Grand Total</Text>
              <Text style={styles.footerAmount}>₹{cart.totalAmount.toLocaleString('en-IN')}</Text>
            </View>
            <TouchableOpacity
              style={[styles.checkoutBtn, cart.hasIssues && { opacity: 0.6 }]}
              disabled={cart.hasIssues}
              onPress={() => navigation.navigate('Checkout')}
            >
              <Text style={styles.checkoutText}>Proceed to Checkout</Text>
              <Ionicons name="arrow-forward" size={18} color={COLORS.white} />
            </TouchableOpacity>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 },
  emptyTitle: { fontSize: 19, fontWeight: '800', color: COLORS.navy },
  emptySub: { fontSize: 13, color: COLORS.textMuted, textAlign: 'center' },
  browseBtn: {
    marginTop: 10,
    backgroundColor: COLORS.orange,
    paddingHorizontal: 22,
    paddingVertical: 12,
    borderRadius: 12,
  },
  browseBtnText: { color: COLORS.white, fontWeight: '800' },
  shippingBanner: {
    backgroundColor: COLORS.infoSoft,
    padding: 12,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 14,
  },
  shippingText: { color: COLORS.navy, fontWeight: '700', fontSize: 13, flex: 1 },
  itemCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    gap: 10,
  },
  itemSku: { fontSize: 10, fontWeight: '700', color: COLORS.textMuted },
  itemName: { fontSize: 14, fontWeight: '800', color: COLORS.text, marginTop: 2 },
  itemPrice: { fontSize: 13, fontWeight: '700', color: COLORS.navy, marginTop: 4 },
  moqNote: { fontSize: 11, color: COLORS.orangeDark, fontWeight: '600', marginTop: 4 },
  rightControls: { justifyContent: 'space-between', alignItems: 'flex-end' },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 9,
    paddingHorizontal: 4,
    paddingVertical: 2,
    gap: 6,
  },
  stepBtn: { padding: 4 },
  qtyVal: { fontSize: 14, fontWeight: '800', color: COLORS.navy, minWidth: 20, textAlign: 'center' },
  summaryCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 16,
    marginTop: 8,
    borderWidth: 1,
    borderColor: COLORS.border,
    gap: 8,
  },
  summaryTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy, marginBottom: 4 },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between' },
  summaryLabel: { color: COLORS.textMuted, fontSize: 13 },
  summaryValue: { color: COLORS.text, fontWeight: '700', fontSize: 13 },
  totalRow: { borderTopWidth: 1, borderTopColor: COLORS.border, paddingTop: 10, marginTop: 4 },
  totalLabel: { fontSize: 15, fontWeight: '800', color: COLORS.navy },
  totalValue: { fontSize: 18, fontWeight: '900', color: COLORS.orangeDark },
  footerBar: {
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
    justifyContent: 'space-between',
  },
  footerLabel: { fontSize: 11, color: COLORS.textMuted, fontWeight: '700' },
  footerAmount: { fontSize: 20, fontWeight: '900', color: COLORS.navy },
  checkoutBtn: {
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingHorizontal: 20,
    paddingVertical: 13,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  checkoutText: { color: COLORS.white, fontWeight: '800', fontSize: 14 },
});
