import mongoose, { Document, Schema, Types } from 'mongoose';

export type OrderStatus =
  | 'PENDING'
  | 'CONFIRMED'
  | 'PACKED'
  | 'SHIPPED'
  | 'DELIVERED'
  | 'CANCELLED';

export type PaymentMethod = 'RAZORPAY' | 'CASH' | 'UDHAAR';
export type OrderPaymentStatus = 'PENDING' | 'PAID' | 'PARTIAL' | 'FAILED' | 'REFUNDED';

export interface IOrderItem {
  product: Types.ObjectId;
  sku: string;
  name: string;
  imageUrl?: string;
  unitPrice: number;
  gstPercent: number;
  quantity: number;
  lineSubtotal: number;
  lineGst: number;
  lineTotal: number;
}

export interface IDeliveryAddressSnapshot {
  addressId?: Types.ObjectId;
  label: string;
  recipientName: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
}

export interface IStatusHistoryEntry {
  status: OrderStatus;
  note?: string;
  updatedByRole: 'RETAILER' | 'ADMIN' | 'SYSTEM';
  updatedBy?: Types.ObjectId;
  timestamp: Date;
}

export interface IOrder extends Document {
  orderNumber: string;
  retailer: Types.ObjectId;
  items: IOrderItem[];
  deliveryAddress: IDeliveryAddressSnapshot;
  subtotal: number;
  gstAmount: number;
  shippingFee: number;
  totalAmount: number;
  paymentMethod: PaymentMethod;
  paymentStatus: OrderPaymentStatus;
  paidAmount: number;
  orderStatus: OrderStatus;
  statusHistory: IStatusHistoryEntry[];
  razorpayOrderId?: string;
  notes?: string;
  cancelledReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<IOrderItem>(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    sku: { type: String, required: true },
    name: { type: String, required: true },
    imageUrl: { type: String },
    unitPrice: { type: Number, required: true, min: 0 },
    gstPercent: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1 },
    lineSubtotal: { type: Number, required: true, min: 0 },
    lineGst: { type: Number, required: true, min: 0 },
    lineTotal: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const deliveryAddressSchema = new Schema<IDeliveryAddressSnapshot>(
  {
    addressId: { type: Schema.Types.ObjectId, ref: 'Address' },
    label: { type: String, required: true },
    recipientName: { type: String, required: true },
    phone: { type: String, required: true },
    line1: { type: String, required: true },
    line2: { type: String },
    landmark: { type: String },
    city: { type: String, required: true },
    state: { type: String, required: true },
    pincode: { type: String, required: true },
  },
  { _id: false }
);

const statusHistorySchema = new Schema<IStatusHistoryEntry>(
  {
    status: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      required: true,
    },
    note: { type: String, trim: true },
    updatedByRole: { type: String, enum: ['RETAILER', 'ADMIN', 'SYSTEM'], required: true },
    updatedBy: { type: Schema.Types.ObjectId },
    timestamp: { type: Date, default: Date.now },
  },
  { _id: false }
);

const orderSchema = new Schema<IOrder>(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    retailer: {
      type: Schema.Types.ObjectId,
      ref: 'Retailer',
      required: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: [(v: IOrderItem[]) => v.length > 0, 'Order must contain at least one item'],
    },
    deliveryAddress: {
      type: deliveryAddressSchema,
      required: true,
    },
    subtotal: { type: Number, required: true, min: 0 },
    gstAmount: { type: Number, required: true, min: 0 },
    shippingFee: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, required: true, min: 0 },
    paymentMethod: {
      type: String,
      enum: ['RAZORPAY', 'CASH', 'UDHAAR'],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ['PENDING', 'PAID', 'PARTIAL', 'FAILED', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    paidAmount: { type: Number, default: 0, min: 0 },
    orderStatus: {
      type: String,
      enum: ['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
    statusHistory: {
      type: [statusHistorySchema],
      default: [],
    },
    razorpayOrderId: { type: String, index: true },
    notes: { type: String, trim: true, maxlength: 500 },
    cancelledReason: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true }
);

orderSchema.index({ retailer: 1, createdAt: -1 });
orderSchema.index({ orderStatus: 1, createdAt: -1 });

export const Order = mongoose.model<IOrder>('Order', orderSchema);
