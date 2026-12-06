import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MapPin, Plus, CreditCard, Banknote, Wallet, CheckCircle2 } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { Address, CreditAccount, Order } from '../types';
import { formatCurrency } from '../utils/categoryVisuals';

export function CheckoutPage() {
  const navigate = useNavigate();
  const { retailer } = useAuth();
  const { cart, refreshCart, showToast } = useCart();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState('');
  const [creditAccount, setCreditAccount] = useState<CreditAccount | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<'RAZORPAY' | 'CASH' | 'UDHAAR'>('CASH');
  const [notes, setNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);
  const [showAddAddress, setShowAddAddress] = useState(false);
  const [addrForm, setAddrForm] = useState({
    label: 'SHOP' as 'SHOP' | 'WAREHOUSE' | 'OTHER',
    recipientName: retailer?.ownerName || '',
    phone: retailer?.mobile || '',
    line1: '',
    city: retailer?.city || '',
    state: retailer?.state || '',
    pincode: '',
  });

  useEffect(() => {
    Promise.all([
      apiRequest<{ addresses: Address[] }>('/api/retailer/addresses'),
      apiRequest<{ creditAccount: CreditAccount }>('/api/retailer/credit'),
    ])
      .then(([addrRes, credRes]) => {
        const list = addrRes.addresses || [];
        setAddresses(list);
        const def = list.find((a) => a.isDefault) || list[0];
        if (def) setSelectedAddressId(def._id);
        setCreditAccount(credRes.creditAccount || null);
      })
      .finally(() => setLoading(false));
  }, []);

  const udhaarEligible = Boolean(
    creditAccount?.isEnabled &&
      creditAccount.status === 'ACTIVE' &&
      (creditAccount.availableCredit ?? 0) >= cart.totalAmount
  );

  async function handleAddAddress(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await apiRequest<{ address: Address }>('/api/retailer/addresses', {
        method: 'POST',
        body: JSON.stringify({ ...addrForm, isDefault: addresses.length === 0 }),
      });
      setAddresses((prev) => [res.address, ...prev]);
      setSelectedAddressId(res.address._id);
      setShowAddAddress(false);
      showToast('Delivery address saved');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save address', 'error');
    }
  }

  async function handlePlaceOrder() {
    if (!selectedAddressId) {
      showToast('Please select a delivery address', 'error');
      return;
    }
    if (cart.items.length === 0) {
      showToast('Your cart is empty', 'error');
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

      if (paymentMethod === 'RAZORPAY' && res.razorpay) {
        if (!window.Razorpay) {
          showToast('Razorpay SDK unavailable; review order under Orders.', 'error');
          await refreshCart();
          navigate(`/orders/${res.order._id}`, { replace: true });
          return;
        }

        const rzp = new window.Razorpay({
          key: res.razorpay.keyId,
          amount: res.razorpay.amount,
          currency: res.razorpay.currency,
          name: 'ANMOL MOBILE',
          description: `Wholesale Order ${res.order.orderNumber}`,
          order_id: res.razorpay.orderId,
          prefill: {
            name: retailer?.ownerName || '',
            contact: retailer?.mobile || '',
            email: retailer?.email || '',
          },
          theme: { color: '#FF5722' },
          handler: async (response) => {
            try {
              const verified = await apiRequest<{
                order: Order;
                whatsappNotification?: { waUrl: string; dispatchedViaApi: boolean };
              }>('/api/orders/verify-razorpay', {
                method: 'POST',
                body: JSON.stringify({
                  orderId: res.order._id,
                  razorpayOrderId: response.razorpay_order_id,
                  razorpayPaymentId: response.razorpay_payment_id,
                  razorpaySignature: response.razorpay_signature,
                }),
              });
              await refreshCart();
              showToast('Payment verified & order confirmed!');
              navigate(`/orders/${res.order._id}`, {
                replace: true,
                state: { justPlaced: true, whatsappUrl: verified.whatsappNotification?.waUrl },
              });
              if (verified.whatsappNotification?.waUrl && !verified.whatsappNotification.dispatchedViaApi) {
                const popup = window.open(verified.whatsappNotification.waUrl, '_blank', 'noopener,noreferrer');
                if (!popup) {
                  window.location.assign(verified.whatsappNotification.waUrl);
                }
              }
            } catch (err) {
              showToast(err instanceof Error ? err.message : 'Payment verification failed', 'error');
              await refreshCart();
              navigate(`/orders/${res.order._id}`, { replace: true });
            }
          },
          modal: {
            ondismiss: async () => {
              showToast('Payment cancelled; order saved as pending.', 'error');
              await refreshCart();
              navigate(`/orders/${res.order._id}`, { replace: true });
            },
          },
        });
        rzp.open();
        setPlacing(false);
        return;
      }

      await refreshCart();
      showToast(`Order ${res.order.orderNumber} placed!`);
      navigate(`/orders/${res.order._id}`, {
        replace: true,
        state: { justPlaced: true, whatsappUrl: res.whatsappNotification?.waUrl },
      });
      if (res.whatsappNotification?.waUrl && !res.whatsappNotification.dispatchedViaApi) {
        const popup = window.open(res.whatsappNotification.waUrl, '_blank', 'noopener,noreferrer');
        if (!popup) {
          window.location.assign(res.whatsappNotification.waUrl);
        }
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to place order', 'error');
    } finally {
      setPlacing(false);
    }
  }

  if (loading) {
    return (
      <div className="card" style={{ padding: 40, textAlign: 'center', color: '#64748b' }}>
        Preparing wholesale checkout...
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 20 }}>
      <h1 className="section-title">
        <span className="section-accent-bar" />
        <span>Wholesale Checkout</span>
      </h1>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: 20,
          alignItems: 'start',
        }}
      >
        <div style={{ display: 'grid', gap: 18 }}>
          {/* Delivery Address */}
          <div className="card" style={{ padding: 20, display: 'grid', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a', display: 'flex', alignItems: 'center', gap: 8 }}>
                <MapPin size={18} color="#ff5722" /> Delivery Address
              </h2>
              <button
                type="button"
                className="btn btn-outline"
                style={{ padding: '6px 12px', fontSize: 12.5 }}
                onClick={() => setShowAddAddress((v) => !v)}
              >
                <Plus size={15} /> Add Address
              </button>
            </div>

            {showAddAddress && (
              <form
                onSubmit={handleAddAddress}
                style={{
                  background: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: 12,
                  padding: 14,
                  display: 'grid',
                  gap: 10,
                }}
              >
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 10 }}>
                  <select
                    className="select"
                    value={addrForm.label}
                    onChange={(e) => setAddrForm((p) => ({ ...p, label: e.target.value as 'SHOP' | 'WAREHOUSE' | 'OTHER' }))}
                  >
                    <option value="SHOP">SHOP</option>
                    <option value="WAREHOUSE">WAREHOUSE</option>
                    <option value="OTHER">OTHER</option>
                  </select>
                  <input
                    className="input"
                    placeholder="Recipient Name"
                    value={addrForm.recipientName}
                    onChange={(e) => setAddrForm((p) => ({ ...p, recipientName: e.target.value }))}
                    required
                  />
                  <input
                    className="input"
                    placeholder="Mobile (10 digits)"
                    maxLength={10}
                    value={addrForm.phone}
                    onChange={(e) => setAddrForm((p) => ({ ...p, phone: e.target.value.replace(/\D/g, '') }))}
                    required
                  />
                </div>
                <input
                  className="input"
                  placeholder="Address Line 1"
                  value={addrForm.line1}
                  onChange={(e) => setAddrForm((p) => ({ ...p, line1: e.target.value }))}
                  required
                />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  <input
                    className="input"
                    placeholder="City"
                    value={addrForm.city}
                    onChange={(e) => setAddrForm((p) => ({ ...p, city: e.target.value }))}
                    required
                  />
                  <input
                    className="input"
                    placeholder="State"
                    value={addrForm.state}
                    onChange={(e) => setAddrForm((p) => ({ ...p, state: e.target.value }))}
                    required
                  />
                  <input
                    className="input"
                    placeholder="Pincode"
                    maxLength={6}
                    value={addrForm.pincode}
                    onChange={(e) => setAddrForm((p) => ({ ...p, pincode: e.target.value.replace(/\D/g, '') }))}
                    required
                  />
                </div>
                <button type="submit" className="btn btn-primary" style={{ justifySelf: 'start' }}>
                  Save Address
                </button>
              </form>
            )}

            <div style={{ display: 'grid', gap: 10 }}>
              {addresses.map((addr) => {
                const selected = addr._id === selectedAddressId;
                return (
                  <button
                    key={addr._id}
                    type="button"
                    onClick={() => setSelectedAddressId(addr._id)}
                    style={{
                      textAlign: 'left',
                      padding: 14,
                      borderRadius: 12,
                      border: selected ? '2px solid #ff5722' : '1px solid #e2e8f0',
                      background: selected ? '#fff1ec' : '#ffffff',
                      cursor: 'pointer',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <strong style={{ color: '#0b1f3a', fontSize: 13.5 }}>
                        {addr.recipientName} ({addr.label})
                      </strong>
                      {selected && <CheckCircle2 size={16} color="#ff5722" />}
                    </div>
                    <div style={{ fontSize: 12.5, color: '#475569', marginTop: 4 }}>
                      {addr.line1}, {addr.city}, {addr.state} - {addr.pincode}
                    </div>
                    <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Ph: {addr.phone}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Payment Method */}
          <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
            <h2 style={{ fontSize: 16, fontWeight: 800, color: '#0b1f3a' }}>Payment Option</h2>

            <button
              type="button"
              onClick={() => setPaymentMethod('CASH')}
              style={{
                textAlign: 'left',
                padding: 14,
                borderRadius: 12,
                border: paymentMethod === 'CASH' ? '2px solid #ff5722' : '1px solid #e2e8f0',
                background: paymentMethod === 'CASH' ? '#fff1ec' : '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
              }}
            >
              <Banknote size={22} color="#16a34a" />
              <div>
                <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 14 }}>Cash on Delivery / Dispatch Cash</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>Pay cash upon wholesale parcel delivery</div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setPaymentMethod('RAZORPAY')}
              style={{
                textAlign: 'left',
                padding: 14,
                borderRadius: 12,
                border: paymentMethod === 'RAZORPAY' ? '2px solid #ff5722' : '1px solid #e2e8f0',
                background: paymentMethod === 'RAZORPAY' ? '#fff1ec' : '#ffffff',
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: 'pointer',
              }}
            >
              <CreditCard size={22} color="#2563eb" />
              <div>
                <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 14 }}>Online Payment (Razorpay)</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>UPI, Netbanking, Cards verified on server</div>
              </div>
            </button>

            <button
              type="button"
              disabled={!udhaarEligible}
              onClick={() => udhaarEligible && setPaymentMethod('UDHAAR')}
              style={{
                textAlign: 'left',
                padding: 14,
                borderRadius: 12,
                border: paymentMethod === 'UDHAAR' ? '2px solid #ff5722' : '1px solid #e2e8f0',
                background: paymentMethod === 'UDHAAR' ? '#fff1ec' : '#ffffff',
                opacity: udhaarEligible ? 1 : 0.6,
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                cursor: udhaarEligible ? 'pointer' : 'not-allowed',
              }}
            >
              <Wallet size={22} color="#ff5722" />
              <div>
                <div style={{ fontWeight: 800, color: '#0b1f3a', fontSize: 14 }}>Udhaar / Credit Facility</div>
                <div style={{ fontSize: 12, color: '#64748b' }}>
                  {creditAccount?.isEnabled
                    ? `Available Credit: ${formatCurrency(creditAccount.availableCredit)} / Limit: ${formatCurrency(
                        creditAccount.creditLimit
                      )}`
                    : 'Udhaar credit limit not activated yet by Admin'}
                </div>
              </div>
            </button>

            <div>
              <label className="field-label">Order Notes / Transport Preference (Optional)</label>
              <textarea
                className="textarea"
                rows={2}
                placeholder="e.g., Send via Maruti Courier / urgent evening dispatch"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>
        </div>

        {/* Summary & Place Order */}
        <div className="card" style={{ padding: 20, display: 'grid', gap: 12 }}>
          <h2 style={{ fontSize: 17, fontWeight: 800, color: '#0b1f3a' }}>Final Order Review</h2>
          <div style={{ fontSize: 13, color: '#64748b' }}>
            {cart.items.length} products ({cart.totalUnits} total units)
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span>Subtotal</span>
            <strong>{formatCurrency(cart.subtotal)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5 }}>
            <span>Freight</span>
            <strong>{cart.shippingFee === 0 ? 'FREE' : formatCurrency(cart.shippingFee)}</strong>
          </div>
          <hr style={{ border: 'none', borderTop: '1px solid #e2e8f0' }} />
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 19, fontWeight: 800, color: '#0b1f3a' }}>
            <span>Grand Total</span>
            <span>{formatCurrency(cart.totalAmount)}</span>
          </div>

          <button
            type="button"
            className="btn btn-primary"
            style={{ width: '100%', padding: '14px 16px', marginTop: 6 }}
            disabled={placing || cart.items.length === 0 || !selectedAddressId}
            onClick={handlePlaceOrder}
          >
            {placing ? 'Placing Order...' : `Confirm Order (${paymentMethod})`}
          </button>
        </div>
      </div>
    </div>
  );
}
