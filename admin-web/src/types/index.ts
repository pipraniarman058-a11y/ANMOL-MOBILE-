export interface AdminUser {
  _id: string;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN';
}

export interface Category {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  icon: string;
  sortOrder: number;
  isActive: boolean;
}

export interface ProductImage {
  url: string;
  publicId: string;
}

export interface Product {
  _id: string;
  name: string;
  sku: string;
  slug: string;
  brand: string;
  category: Category | string;
  description: string;
  images: ProductImage[];
  wholesalePrice: number;
  mrp: number;
  gstPercent: number;
  stock: number;
  minOrderQty: number;
  unit: string;
  isFeatured: boolean;
  isActive: boolean;
  tags: string[];
}

export interface CreditAccount {
  _id: string;
  retailer: string | Retailer;
  isEnabled: boolean;
  status: 'ACTIVE' | 'FROZEN' | 'CLOSED';
  creditLimit: number;
  usedCredit: number;
  outstandingBalance: number;
  availableCredit?: number;
  dueDate?: string | null;
  graceDays: number;
  notes?: string;
}

export interface Retailer {
  _id: string;
  ownerName: string;
  shopName: string;
  mobile: string;
  email?: string;
  gstin?: string;
  businessType: string;
  city: string;
  state: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
  rejectionReason?: string;
  createdAt: string;
  creditAccount?: CreditAccount | null;
  defaultAddress?: {
    line1: string;
    line2?: string;
    city: string;
    state: string;
    pincode: string;
  };
}

export interface Order {
  _id: string;
  orderNumber: string;
  retailer: Retailer | string;
  items: Array<{
    product: string;
    sku: string;
    name: string;
    unitPrice: number;
    gstPercent: number;
    quantity: number;
    lineSubtotal: number;
    lineGst: number;
    lineTotal: number;
  }>;
  deliveryAddress: {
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
  notes?: string;
  createdAt: string;
}

export interface PaymentRecord {
  _id: string;
  receiptNumber: string;
  order?: { _id: string; orderNumber: string; totalAmount: number } | string;
  retailer: { _id: string; shopName: string; ownerName: string; mobile: string } | string;
  amount: number;
  method: string;
  type: string;
  status: string;
  verifiedByServer: boolean;
  notes?: string;
  paidAt: string;
}
