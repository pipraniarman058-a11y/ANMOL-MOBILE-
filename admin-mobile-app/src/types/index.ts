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
}

export interface Product {
  _id: string;
  name: string;
  sku: string;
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
  isActive: boolean;
}

export interface CreditAccount {
  _id: string;
  isEnabled: boolean;
  status: 'ACTIVE' | 'FROZEN' | 'CLOSED';
  creditLimit: number;
  usedCredit: number;
  outstandingBalance: number;
  dueDate?: string | null;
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
  creditAccount?: CreditAccount | null;
}

export interface Order {
  _id: string;
  orderNumber: string;
  retailer: { _id: string; shopName: string; ownerName: string; mobile: string; city: string } | string;
  items: Array<{
    name: string;
    sku: string;
    quantity: number;
    unitPrice: number;
    lineTotal: number;
  }>;
  deliveryAddress: {
    recipientName: string;
    phone: string;
    line1: string;
    city: string;
    state: string;
    pincode: string;
  };
  subtotal: number;
  gstAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: 'RAZORPAY' | 'CASH' | 'UDHAAR';
  paymentStatus: string;
  paidAmount: number;
  orderStatus: 'PENDING' | 'CONFIRMED' | 'PACKED' | 'SHIPPED' | 'DELIVERED' | 'CANCELLED';
  createdAt: string;
}

export interface PaymentRecord {
  _id: string;
  receiptNumber: string;
  retailer: { _id: string; shopName: string; mobile: string } | string;
  order?: { _id: string; orderNumber: string } | string;
  amount: number;
  method: string;
  type: string;
  notes?: string;
  paidAt: string;
}
