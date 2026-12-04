import mongoose, { Document, Schema, Types } from 'mongoose';

export type RetailerStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'SUSPENDED';
export type BusinessType = 'PROPRIETORSHIP' | 'PARTNERSHIP' | 'PVT_LTD' | 'LLP' | 'OTHER';

export interface IRetailer extends Document {
  ownerName: string;
  shopName: string;
  mobile: string;
  email?: string;
  gstin?: string;
  businessType: BusinessType;
  yearsInBusiness?: number;
  monthlyTurnoverEstimate?: string;
  businessNotes?: string;
  city: string;
  state: string;
  status: RetailerStatus;
  rejectionReason?: string;
  approvedBy?: Types.ObjectId;
  approvedAt?: Date;
  defaultAddress?: Types.ObjectId;
  refreshTokenHash?: string | null;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const retailerSchema = new Schema<IRetailer>(
  {
    ownerName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    shopName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    mobile: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: [/^[6-9]\d{9}$/, 'Invalid 10-digit Indian mobile number'],
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Invalid email address'],
    },
    gstin: {
      type: String,
      trim: true,
      uppercase: true,
      match: [
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/,
        'Invalid GSTIN format',
      ],
    },
    businessType: {
      type: String,
      enum: ['PROPRIETORSHIP', 'PARTNERSHIP', 'PVT_LTD', 'LLP', 'OTHER'],
      default: 'PROPRIETORSHIP',
    },
    yearsInBusiness: {
      type: Number,
      min: 0,
      max: 100,
    },
    monthlyTurnoverEstimate: {
      type: String,
      trim: true,
      maxlength: 80,
    },
    businessNotes: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    city: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    state: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED', 'SUSPENDED'],
      default: 'PENDING',
      index: true,
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    approvedBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
    },
    approvedAt: {
      type: Date,
    },
    defaultAddress: {
      type: Schema.Types.ObjectId,
      ref: 'Address',
    },
    refreshTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    lastLoginAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

retailerSchema.index({ shopName: 'text', ownerName: 'text', city: 'text', mobile: 'text' });
retailerSchema.index({ status: 1, createdAt: -1 });

export const Retailer = mongoose.model<IRetailer>('Retailer', retailerSchema);
