import mongoose, { Document, Schema, Types } from 'mongoose';

export type CreditTxType = 'DEBIT' | 'CREDIT' | 'ADJUSTMENT';

export interface ICreditTransaction extends Document {
  retailer: Types.ObjectId;
  creditAccount: Types.ObjectId;
  order?: Types.ObjectId;
  payment?: Types.ObjectId;
  type: CreditTxType;
  amount: number;
  balanceBefore: number;
  balanceAfter: number;
  description: string;
  dueDate?: Date | null;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const creditTransactionSchema = new Schema<ICreditTransaction>(
  {
    retailer: {
      type: Schema.Types.ObjectId,
      ref: 'Retailer',
      required: true,
      index: true,
    },
    creditAccount: {
      type: Schema.Types.ObjectId,
      ref: 'CreditAccount',
      required: true,
      index: true,
    },
    order: {
      type: Schema.Types.ObjectId,
      ref: 'Order',
    },
    payment: {
      type: Schema.Types.ObjectId,
      ref: 'Payment',
    },
    type: {
      type: String,
      enum: ['DEBIT', 'CREDIT', 'ADJUSTMENT'],
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0,
    },
    balanceBefore: {
      type: Number,
      required: true,
      min: 0,
    },
    balanceAfter: {
      type: Number,
      required: true,
      min: 0,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 300,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  { timestamps: true }
);

creditTransactionSchema.index({ retailer: 1, createdAt: -1 });

export const CreditTransaction = mongoose.model<ICreditTransaction>(
  'CreditTransaction',
  creditTransactionSchema
);
