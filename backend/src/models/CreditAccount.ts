import mongoose, { Document, Schema, Types } from 'mongoose';

export type CreditAccountStatus = 'ACTIVE' | 'FROZEN' | 'CLOSED';

export interface ICreditAccount extends Document {
  retailer: Types.ObjectId;
  isEnabled: boolean;
  status: CreditAccountStatus;
  creditLimit: number;
  usedCredit: number;
  outstandingBalance: number;
  dueDate?: Date | null;
  graceDays: number;
  updatedBy?: Types.ObjectId;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const creditAccountSchema = new Schema<ICreditAccount>(
  {
    retailer: {
      type: Schema.Types.ObjectId,
      ref: 'Retailer',
      required: true,
      unique: true,
    },
    isEnabled: {
      type: Boolean,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'FROZEN', 'CLOSED'],
      default: 'ACTIVE',
    },
    creditLimit: {
      type: Number,
      default: 0,
      min: 0,
    },
    usedCredit: {
      type: Number,
      default: 0,
      min: 0,
    },
    outstandingBalance: {
      type: Number,
      default: 0,
      min: 0,
    },
    dueDate: {
      type: Date,
      default: null,
    },
    graceDays: {
      type: Number,
      default: 0,
      min: 0,
    },
    updatedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  { timestamps: true }
);

creditAccountSchema.virtual('availableCredit').get(function (this: ICreditAccount) {
  if (!this.isEnabled || this.status !== 'ACTIVE') return 0;
  return Math.max(0, Number((this.creditLimit - this.usedCredit).toFixed(2)));
});

creditAccountSchema.set('toJSON', { virtuals: true });
creditAccountSchema.set('toObject', { virtuals: true });

export const CreditAccount = mongoose.model<ICreditAccount>('CreditAccount', creditAccountSchema);
