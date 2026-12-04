import mongoose, { Document, Schema, Types } from 'mongoose';

export type PaymentChannel = 'RAZORPAY' | 'CASH' | 'UDHAAR' | 'BANK_TRANSFER' | 'UPI';
export type PaymentType = 'ORDER_PAYMENT' | 'UDHAAR_REPAYMENT' | 'REFUND';
export type PaymentState = 'PENDING' | 'COMPLETED' | 'FAILED' | 'REFUNDED';

export interface IPayment extends Document {
  receiptNumber: string;
  order?: Types.ObjectId;
  retailer: Types.ObjectId;
  amount: number;
  method: PaymentChannel;
  type: PaymentType;
  status: PaymentState;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  verifiedByServer: boolean;
  recordedBy?: Types.ObjectId;
  notes?: string;
  paidAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    receiptNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
      index: true,
    },
    retailer: {
      type: Schema.Types.ObjectId,
      ref: 'Retailer',
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    method: {
      type: String,
      enum: ['RAZORPAY', 'CASH', 'UDHAAR', 'BANK_TRANSFER', 'UPI'],
      required: true,
    },
    type: {
      type: String,
      enum: ['ORDER_PAYMENT', 'UDHAAR_REPAYMENT', 'REFUND'],
      required: true,
    },
    status: {
      type: String,
      enum: ['PENDING', 'COMPLETED', 'FAILED', 'REFUNDED'],
      default: 'PENDING',
      index: true,
    },
    gatewayOrderId: { type: String, index: true },
    gatewayPaymentId: { type: String, index: true },
    gatewaySignature: { type: String },
    verifiedByServer: { type: Boolean, default: false },
    recordedBy: { type: Schema.Types.ObjectId, ref: 'Admin' },
    notes: { type: String, trim: true, maxlength: 500 },
    paidAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

paymentSchema.index({ retailer: 1, createdAt: -1 });
paymentSchema.index({ gatewayOrderId: 1, gatewayPaymentId: 1 });

export const Payment = mongoose.model<IPayment>('Payment', paymentSchema);
