import mongoose, { Document, Schema, Types } from 'mongoose';

export interface IProductImage {
  url: string;
  publicId: string;
}

export interface IProduct extends Document {
  name: string;
  sku: string;
  slug: string;
  brand: string;
  category: Types.ObjectId;
  description: string;
  images: IProductImage[];
  wholesalePrice: number;
  mrp: number;
  gstPercent: number;
  stock: number;
  minOrderQty: number;
  unit: string;
  isFeatured: boolean;
  isActive: boolean;
  specifications: Map<string, string>;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
}

const productImageSchema = new Schema<IProductImage>(
  {
    url: { type: String, required: true },
    publicId: { type: String, required: true },
  },
  { _id: false }
);

const productSchema = new Schema<IProduct>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 160,
    },
    sku: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    brand: {
      type: String,
      required: true,
      trim: true,
      default: 'ANMOL',
      maxlength: 80,
    },
    category: {
      type: Schema.Types.ObjectId,
      ref: 'Category',
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: false,
      default: '',
      trim: true,
      maxlength: 2000,
    },
    images: {
      type: [productImageSchema],
      default: [],
    },
    wholesalePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    mrp: {
      type: Number,
      required: true,
      min: 0,
    },
    gstPercent: {
      type: Number,
      default: 0,
      min: 0,
      max: 28,
    },
    stock: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
    },
    minOrderQty: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },
    unit: {
      type: String,
      default: 'pcs',
      trim: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    specifications: {
      type: Map,
      of: String,
      default: {},
    },
    tags: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

productSchema.index({ name: 'text', brand: 'text', sku: 'text', tags: 'text' });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ isActive: 1, stock: -1, wholesalePrice: 1 });
productSchema.index({ category: 1, isActive: 1, wholesalePrice: 1 });
productSchema.index({ isFeatured: 1, isActive: 1, createdAt: -1 });

export const Product = mongoose.model<IProduct>('Product', productSchema);
