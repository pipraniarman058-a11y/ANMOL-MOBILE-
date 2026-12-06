import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Modal,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { RazorpayWebView } from '../components/RazorpayWebView';
import { apiRequest } from '../api/client';
import { openAdminWhatsappDirect, shareOrderHistoryPdf } from '../utils/whatsapp';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Address, CreditAccount, Order } from '../types';
import { COLORS } from '../theme/colors';

type PaymentMethod = 'RAZORPAY' | 'CASH' | 'UDHAAR';

export function CheckoutScreen({ navigation }: { navigation: any }) {
  const { retailer } = useAuth();
  const { cart, fetchCart, resetLocalCart } = useCart();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>('');
  const [creditAccount, setCreditAccount] = useState<CreditAccount | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('CASH');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);

  // Add address modal
  const [addrModal, setAddrModal] = useState(false);
  const [newAddr, setNewAddr] = useState({
    label: 'SHOP' as 'SHOP' | 'WAREHOUSE' | 'OTHER',
    recipientName: retailer?.ownerName || '',
    phone: retailer?.mobile || '',
    line1: '',
    city: retailer?.city || '',
    state: retailer?.state || '',
    pincode: '',
  });

  // Razorpay WebView Checkout Modal
  const [rzpSession, setRzpSession] = useState<{
    order: Order;
    razorpay: { orderId: string; amount: number; currency: string; keyId: string };
  } | null>(null);

  async function loadCheckoutData() {
    setLoading(true);
    try {
      const [addrRes, creditRes] = await Promise.all([
        apiRequest<{ addresses: Address[] }>('/api/retailer/addresses'),
        apiRequest<{ creditAccount: CreditAccount }>('/api/retailer/credit'),
        fetchCart(),
      ]);
      setAddresses(addrRes.addresses);
      const def = addrRes.addresses.find((a) => a.isDefault) || addrRes.addresses[0];
      if (def) setSelectedAddressId(def._id);
      setCreditAccount(creditRes.creditAccount);
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to load checkout');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadCheckoutData();
  }, []);

  async function handleSaveAddress() {
    try {
      const res = await apiRequest<{ address: Address }>('/api/retailer/addresses', {
        method: 'POST',
        body: JSON.stringify({ ...newAddr, isDefault: addresses.length === 0 }),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address._id);
      setAddrModal(false);
    } catch (err) {
      Alert.alert('Address Error', err instanceof Error ? err.message : 'Invalid address');
    }
  }

  async function handlePlaceOrder() {
    if (!selectedAddressId) {
      Alert.alert('Delivery Address', 'Please select or add a shop delivery address.');
      return;
    }

    setPlacing(true);
    try {
      const res = await apiRequest<{
        order: Order;
        razorpay?: { orderId: string; amount: number; currency: string; keyId: string };
        whatsappNotification?: {
          adminNumber: string;
          displayPhone: string;
          messageText: string;
          waUrl: string;
          appDeepLink?: string;
          dispatchedViaApi: boolean;
        };
      }>('/api/orders', {
        method: 'POST',
        body: JSON.stringify({
          addressId: selectedAddressId,
          paymentMethod,
          notes: notes.trim() || undefined,
        }),
      });

      resetLocalCart();

      if (paymentMethod === 'RAZORPAY' && res.razorpay) {
        setRzpSession({ order: res.order, razorpay: res.razorpay });
        return;
      }

      const whatsappPayload = res.whatsappNotification || {
        adminNumber: '918487864597',
        displayPhone: '+91-8487864597',
      };

      const sharedPdf = await shareOrderHistoryPdf({
        orderId: res.order._id,
        orderNumber: res.order.orderNumber,
        pdfPath: res.whatsappNotification?.pdfPath,
      });
      if (!sharedPdf) {
        await openAdminWhatsappDirect(whatsappPayload);
      }

      navigation.replace('OrderDetail', {
        orderId: res.order._id,
        justPlaced: true,
        whatsappNotification: res.whatsappNotification,
      });
    } catch (err) {
      Alert.alert('Order Failed', err instanceof Error ? err.message : 'Unable to place order');
    } finally {
      setPlacing(false);
    }
  }

  async function handleRazorpayWebViewMessage(eventData: string) {
    if (!rzpSession) return;
    try {
      const payload = JSON.parse(eventData);
      if (payload.type === 'SUCCESS') {
        const verified = await apiRequest<{
          order: Order;
          whatsappNotification?: {
            adminNumber: string;
            displayPhone: string;
            messageText: string;
            waUrl: string;
            appDeepLink?: string;
            dispatchedViaApi: boolean;
          };
        }>('/api/orders/verify-razorpay', {
          method: 'POST',
          body: JSON.stringify({
            orderId: rzpSession.order._id,
            razorpayOrderId: payload.razorpay_order_id,
            razorpayPaymentId: payload.razorpay_payment_id,
            razorpaySignature: payload.razorpay_signature,
          }),
        });
        setRzpSession(null);
        const sharedPdf = await shareOrderHistoryPdf({
          orderId: verified.order._id,
          orderNumber: verified.order.orderNumber,
          pdfPath: verified.whatsappNotification?.pdfPath,
        });
        if (!sharedPdf) {
          await openAdminWhatsappDirect(
            verified.whatsappNotification || {
              adminNumber: '918487864597',
              displayPhone: '+91-8487864597',
            }
          );
        }
        navigation.replace('OrderDetail', {
          orderId: verified.order._id,
          justPlaced: true,
          whatsappNotification: verified.whatsappNotification,
        });
      } else if (payload.type === 'DISMISSED' || payload.type === 'FAILED') {
        const orderId = rzpSession.order._id;
        setRzpSession(null);
        Alert.alert(
          'Payment Incomplete',
          payload.message || 'Payment was cancelled. You can review the order status in Orders.'
        );
        navigation.replace('OrderDetail', { orderId });
      }
    } catch (err) {
      setRzpSession(null);
      Alert.alert(
        'Payment Verification Error',
        err instanceof Error ? err.message : 'Could not verify payment on server.'
      );
    }
  }

  const udhaarEligible =
    creditAccount?.isEnabled &&
    creditAccount.status === 'ACTIVE' &&
    (creditAccount.availableCredit ?? 0) >= cart.totalAmount;

  const rzpCheckoutHtml = rzpSession
    ? `<!DOCTYPE html>
      <html>
        <head>
          <meta name="viewport" content="width=device-width, initial-scale=1.0" />
          <script src="https://checkout.razorpay.com/v1/checkout.js"></script>
        </head>
        <body style="background:#0B1F3A;color:#fff;font-family:sans-serif;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;">
          <p>Opening ANMOL MOBILE Secure Checkout...</p>
          <script>
            var options = {
              key: "${rzpSession.razorpay.keyId}",
              amount: "${rzpSession.razorpay.amount}",
              currency: "${rzpSession.razorpay.currency}",
              name: "ANMOL MOBILE",
              description: "Wholesale Order ${rzpSession.order.orderNumber}",
              order_id: "${rzpSession.razorpay.orderId}",
              prefill: {
                name: "${retailer?.ownerName || ''}",
                contact: "${retailer?.mobile || ''}",
                email: "${retailer?.email || ''}"
              },
              theme: { color: "#FF6B1A" },
              handler: function (response) {
                window.ReactNativeWebView.postMessage(JSON.stringify({
                  type: "SUCCESS",
                  razorpay_payment_id: response.razorpay_payment_id,
                  razorpay_order_id: response.razorpay_order_id,
                  razorpay_signature: response.razorpay_signature
                }));
              },
              modal: {
                ondismiss: function () {
                  window.ReactNativeWebView.postMessage(JSON.stringify({ type: "DISMISSED" }));
                }
              }
            };
            var rzp = new Razorpay(options);
            rzp.on('payment.failed', function (resp) {
              window.ReactNativeWebView.postMessage(JSON.stringify({
                type: "FAILED",
                message: resp.error && resp.error.description
              }));
            });
            rzp.open();
          </script>
        </body>
      </html>`
    : '';

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={COLORS.orange} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: COLORS.bg }}>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 110 }}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Delivery Address</Text>
          <TouchableOpacity onPress={() => setAddrModal(true)}>
            <Text style={styles.addLink}>+ Add Address</Text>
          </TouchableOpacity>
        </View>

        {addresses.map((addr) => {
          const selected = addr._id === selectedAddressId;
          return (
            <TouchableOpacity
              key={addr._id}
              style={[styles.optionCard, selected && styles.optionSelected]}
              onPress={() => setSelectedAddressId(addr._id)}
            >
              <View style={styles.optionTop}>
                <Text style={styles.addrLabel}>{addr.label}</Text>
                <Ionicons
                  name={selected ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={selected ? COLORS.orange : COLORS.textMuted}
                />
              </View>
              <Text style={styles.addrName}>
                {addr.recipientName} • {addr.phone}
              </Text>
              <Text style={styles.addrText}>
                {addr.line1}, {addr.city}, {addr.state} - {addr.pincode}
              </Text>
            </TouchableOpacity>
          );
        })}

        <Text style={[styles.sectionTitle, { marginTop: 18, marginBottom: 10 }]}>
          Select Payment Method
        </Text>

        {/* Cash */}
        <TouchableOpacity
          style={[styles.optionCard, paymentMethod === 'CASH' && styles.optionSelected]}
          onPress={() => setPaymentMethod('CASH')}
        >
          <View style={styles.optionTop}>
            <Text style={styles.payTitle}>Cash on Delivery / Counter Settlement</Text>
            <Ionicons
              name={paymentMethod === 'CASH' ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={paymentMethod === 'CASH' ? COLORS.orange : COLORS.textMuted}
            />
          </View>
          <Text style={styles.paySub}>Pay cash upon wholesale goods delivery</Text>
        </TouchableOpacity>

        {/* Razorpay Online */}
        <TouchableOpacity
          style={[styles.optionCard, paymentMethod === 'RAZORPAY' && styles.optionSelected]}
          onPress={() => setPaymentMethod('RAZORPAY')}
        >
          <View style={styles.optionTop}>
            <Text style={styles.payTitle}>Online Payment (UPI / Cards / NetBanking)</Text>
            <Ionicons
              name={paymentMethod === 'RAZORPAY' ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={paymentMethod === 'RAZORPAY' ? COLORS.orange : COLORS.textMuted}
            />
          </View>
          <Text style={styles.paySub}>
            Secured by Razorpay with server-side signature verification
          </Text>
        </TouchableOpacity>

        {/* Udhaar */}
        <TouchableOpacity
          style={[
            styles.optionCard,
            paymentMethod === 'UDHAAR' && styles.optionSelected,
            !udhaarEligible && { opacity: 0.6 },
          ]}
          onPress={() => {
            if (!udhaarEligible) {
              Alert.alert(
                'Udhaar Unavailable',
                creditAccount?.isEnabled
                  ? `Available credit ₹${creditAccount.availableCredit} is less than ₹${cart.totalAmount}.`
                  : 'Udhaar credit is not enabled for your shop. Contact ANMOL MOBILE Admin.'
              );
              return;
            }
            setPaymentMethod('UDHAAR');
          }}
        >
          <View style={styles.optionTop}>
            <Text style={styles.payTitle}>ANMOL Udhaar (Approved Credit)</Text>
            <Ionicons
              name={paymentMethod === 'UDHAAR' ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={paymentMethod === 'UDHAAR' ? COLORS.orange : COLORS.textMuted}
            />
          </View>
          <Text style={styles.paySub}>
            {creditAccount?.isEnabled
              ? `Available Credit: ₹${(creditAccount.availableCredit ?? 0).toLocaleString('en-IN')} / Limit ₹${creditAccount.creditLimit.toLocaleString('en-IN')}`
              : 'Not enabled by admin yet'}
          </Text>
        </TouchableOpacity>

        <Text style={[styles.sectionTitle, { marginTop: 14, marginBottom: 6 }]}>
          Order Instructions (Optional)
        </Text>
        <TextInput
          style={styles.notesInput}
          placeholder="Transport preference, color mix request, or delivery timing..."
          value={notes}
          onChangeText={setNotes}
        />
      </ScrollView>

      <View style={styles.footer}>
        <View>
          <Text style={{ fontSize: 11, color: COLORS.textMuted }}>Total Payable</Text>
          <Text style={{ fontSize: 20, fontWeight: '900', color: COLORS.navy }}>
            ₹{cart.totalAmount.toLocaleString('en-IN')}
          </Text>
        </View>
        <TouchableOpacity
          style={[styles.placeBtn, placing && { opacity: 0.6 }]}
          disabled={placing}
          onPress={handlePlaceOrder}
        >
          {placing ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.placeBtnText}>Place Wholesale Order</Text>
          )}
        </TouchableOpacity>
      </View>

      {/* Add New Address Modal */}
      <Modal visible={addrModal} animationType="slide" transparent>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>Add Delivery Address</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Recipient Name"
              value={newAddr.recipientName}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, recipientName: v }))}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="10-digit Mobile"
              keyboardType="number-pad"
              value={newAddr.phone}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, phone: v }))}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Shop / Warehouse Address Line 1"
              value={newAddr.line1}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, line1: v }))}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="City"
              value={newAddr.city}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, city: v }))}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="State"
              value={newAddr.state}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, state: v }))}
            />
            <TextInput
              style={styles.modalInput}
              placeholder="6-digit Pincode"
              keyboardType="number-pad"
              maxLength={6}
              value={newAddr.pincode}
              onChangeText={(v) => setNewAddr((a) => ({ ...a, pincode: v }))}
            />
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: '#E2E8F0' }]}
                onPress={() => setAddrModal(false)}
              >
                <Text style={{ fontWeight: '700', color: COLORS.text }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalBtn, { backgroundColor: COLORS.orange }]}
                onPress={handleSaveAddress}
              >
                <Text style={{ fontWeight: '800', color: COLORS.white }}>Save Address</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Razorpay WebView Modal */}
      <Modal visible={Boolean(rzpSession)} animationType="slide">
        <View style={{ flex: 1, backgroundColor: COLORS.navy }}>
          <View style={styles.rzpBar}>
            <Text style={{ color: COLORS.white, fontWeight: '800' }}>
              ANMOL MOBILE — Razorpay Checkout
            </Text>
            <TouchableOpacity onPress={() => setRzpSession(null)}>
              <Ionicons name="close" size={24} color={COLORS.white} />
            </TouchableOpacity>
          </View>
          {rzpSession && (
            <RazorpayWebView
              html={rzpCheckoutHtml}
              onMessage={handleRazorpayWebViewMessage}
            />
          )}
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  sectionTitle: { fontSize: 16, fontWeight: '800', color: COLORS.navy },
  addLink: { fontSize: 13, fontWeight: '800', color: COLORS.orange },
  optionCard: {
    backgroundColor: COLORS.white,
    borderRadius: 14,
    padding: 14,
    borderWidth: 1.5,
    borderColor: COLORS.border,
    marginBottom: 10,
  },
  optionSelected: { borderColor: COLORS.orange, backgroundColor: '#FFFBF8' },
  optionTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: COLORS.navy,
    backgroundColor: '#E2E8F0',
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  addrName: { fontWeight: '700', color: COLORS.text, marginTop: 6 },
  addrText: { fontSize: 13, color: COLORS.textMuted, marginTop: 2 },
  payTitle: { fontSize: 14, fontWeight: '800', color: COLORS.navy },
  paySub: { fontSize: 12, color: COLORS.textMuted, marginTop: 4 },
  notesInput: {
    backgroundColor: COLORS.white,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 12,
    fontSize: 14,
  },
  footer: {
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
  placeBtn: {
    backgroundColor: COLORS.orange,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 14,
  },
  placeBtnText: { color: COLORS.white, fontWeight: '800', fontSize: 15 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(6,19,38,0.58)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: { backgroundColor: COLORS.white, borderRadius: 16, padding: 18, gap: 10 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: COLORS.navy, marginBottom: 4 },
  modalInput: {
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 10,
    padding: 10,
    fontSize: 14,
  },
  modalBtn: { flex: 1, padding: 12, borderRadius: 10, alignItems: 'center' },
  rzpBar: {
    paddingTop: 48,
    paddingBottom: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
