export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  icon: string;
  sortOrder: number;
  isActive?: boolean;
}

export interface Product {
  _id: string;
  name: string;
  sku: string;
  slug: string;
  brand: string;
  category: Category | string;
  description: string;
  images: Array<{ url: string; publicId: string }>;
  wholesalePrice: number;
  mrp: number;
  gstPercent: number;
  stock: number;
  minOrderQty: number;
  unit: string;
  isFeatured: boolean;
  isActive?: boolean;
  specifications?: Record<string, string>;
  tags: string[];
}

export interface Address {
  _id: string;
  label: 'SHOP' | 'WAREHOUSE' | 'OTHER';
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  isDefault: boolean;
}

export interface Retailer {
  _id: string;
  ownerName: string;
  shopName: string;
  mobile: string;
  email?: string;
  gstin?: string;
  businessType: string;
  yearsInBusiness?: number;
  monthlyTurnoverEstimate?: string;
  businessNotes?: string;
  city: string;
  state: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  rejectionReason?: string;
  defaultAddress?: Address | string;
}

export interface SupportInfo {
  businessName: string;
  phone: string;
  whatsapp: string;
  email: string;
  hours: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
  lineSubtotal: number;
  lineGst: number;
  lineTotal: number;
  moqMet: boolean;
  inStock: boolean;
  isSchemeProduct?: boolean;
}

export interface CartSummary {
  items: CartItem[];
  subtotal: number;
  gstAmount: number;
  shippingFee: number;
  totalAmount: number;
  totalUnits: number;
  freeShippingThreshold?: number;
  hasIssues: boolean;
}

export interface Order {
  _id: string;
  orderNumber: string;
  items: Array<{
    product: string;
    sku: string;
    name: string;
    imageUrl?: string;
    unitPrice: number;
    gstPercent: number;
    quantity: number;
    lineSubtotal: number;
    lineGst: number;
    lineTotal: number;
  }>;
  deliveryAddress: {
    label: string;
    recipientName: string;
    phone: string;
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
  subtotal: number;
  gstAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: 'RAZORPAY' | 'CASH' | 'UDHAAR';
  paymentStatus: 'PENDING' | 'PAID' | 'PARTIAL' | 'FAILED' | 'REFUNDED';
  paidAmount: number;
  orderStatus: 'PENDING' | 'CONFIRMED' | 'PACKED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  statusHistory: Array<{
    status: string;
    note?: string;
    updatedByRole: string;
    timestamp: string;
  }>;
  razorpayOrderId?: string;
  notes?: string;
  cancelledReason?: string;
  createdAt: string;
}

export interface CreditAccount {
  _id: string;
  isEnabled: boolean;
  status: 'ACTIVE' | 'FROZEN' | 'CLOSED';
  creditLimit: number;
  usedCredit: number;
  outstandingBalance: number;
  availableCredit: number;
  dueDate?: string | null;
  graceDays: number;
  notes?: string;
}

export interface CreditTransaction {
  _id: string;
  type: 'DEBIT' | 'CREDIT' | 'ADJUSTMENT';
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  dueDate?: string | null;
  createdAt: string;
  order?: { orderNumber: string };
  payment?: { receiptNumber: string; method: string };
}

export interface PaymentRecord {
  _id: string;
  receiptNumber: string;
  amount: number;
  method: string;
  type: string;
  status: string;
  verifiedByServer: boolean;
  notes?: string;
  paidAt: string;
  order?: { orderNumber: string; totalAmount: number };
}

export interface Banner {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accentColor: string;
  targetCategorySlug?: string;
  targetScreen?: string;
}

export interface RetailerScheme {
  _id: string;
  title: string;
  description: string;
  badge: string;
  startDate: string;
  endDate: string;
  targetQty: number;
  achievedQty: number;
  remainingQty: number;
  progressPct: number;
  rewardTitle: string;
  rewardDescription: string;
  applicableCategory?: { _id: string; name: string; slug: string } | null;
  applicableProducts?: Product[];
  isActive: boolean;
  bucket: 'CURRENT' | 'HISTORY';
  statusLabel: 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'UPCOMING';
}
