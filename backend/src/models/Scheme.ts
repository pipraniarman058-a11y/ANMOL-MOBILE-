import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IScheme extends Document {
  title: string;
  description: string;
  badge: string;
  startDate: Date;
  endDate: Date;
  targetQty: number;
  rewardTitle: string;
  rewardDescription: string;
  applicableCategory?: Types.ObjectId | null;
  applicableProducts: Types.ObjectId[];
  isActive: boolean;
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const schemeSchema = new Schema<IScheme>(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    badge: {
      type: String,
      trim: true,
      default: 'WHOLESALE BONUS',
      maxlength: 40,
    },
    startDate: {
      type: Date,
      required: true,
      index: true,
    },
    endDate: {
      type: Date,
      required: true,
      index: true,
    },
    targetQty: {
      type: Number,
      required: true,
      min: 1,
    },
    rewardTitle: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    rewardDescription: {
      type: String,
      required: true,
      trim: true,
      maxlength: 400,
    },
    applicableCategory: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    applicableProducts: {
      type: [{ type: Schema.Types.ObjectId, ref: 'Product' }],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: 'Admin',
    },
  },
  { timestamps: true }
);

schemeSchema.index({ isActive: 1, endDate: -1 });

export const Scheme = mongoose.model<IScheme>('Scheme', schemeSchema);
