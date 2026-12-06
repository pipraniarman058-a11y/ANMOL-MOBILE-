import { z } from 'zod';
import { Cart } from '../models/Cart';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { deleteUploadedImage, uploadProductImage } from '../config/cloudinary';
import {
  emitProductCreated,
  emitProductDeleted,
  emitProductsCleared,
  emitProductUpdated,
} from '../config/socket';
import { slugify } from '../utils/jwt';
import { logAudit } from '../utils/audit';
import { AppError } from '../utils/errors';

export const productInputSchema = z.object({
  name: z.string().trim().min(2, 'Product name must be at least 2 characters').max(160),
  sku: z.string().trim().min(1, 'SKU code is required').max(50).toUpperCase(),
  brand: z.string().trim().min(1, 'Brand is required').max(80).default('ANMOL'),
  category: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Please select a valid category'),
  description: z.string().trim().max(2000).optional().default(''),
  wholesalePrice: z.coerce.number().min(0),
  mrp: z.coerce.number().min(0),
  gstPercent: z.coerce.number().min(0).max(28).default(0),
  stock: z.coerce.number().int().min(0),
  minOrderQty: z.coerce.number().int().min(1).default(1),
  unit: z.string().trim().min(1).max(20).default('pcs'),
  isFeatured: z.boolean().default(false),
  isActive: z.boolean().default(true),
  tags: z.array(z.string().trim()).optional(),
  specifications: z.record(z.string()).optional(),
});

export async function createProductService(
  body: z.infer<typeof productInputSchema>,
  adminId: string
) {
  const category = await Category.findById(body.category);
  if (!category) {
    throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
  }
  const slug = `${slugify(body.name)}-${body.sku.toLowerCase()}`;
  const product = await Product.create({ ...body, slug });
  const populated = await product.populate('category', 'name slug');

  await logAudit({
    actorRole: 'ADMIN',
    actorId: adminId,
    action: 'CREATE_PRODUCT',
    targetModel: 'Product',
    targetId: product._id.toString(),
    metadata: { sku: product.sku, wholesalePrice: product.wholesalePrice },
  });

  emitProductCreated(populated.toObject());
  return populated;
}

export async function updateProductService(
  productId: string,
  body: Partial<z.infer<typeof productInputSchema>>,
  adminId: string
) {
  if (body.category) {
    const category = await Category.findById(body.category);
    if (!category) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
  }

  const product = await Product.findByIdAndUpdate(productId, body, {
    new: true,
    runValidators: true,
  }).populate('category', 'name slug');

  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  await logAudit({
    actorRole: 'ADMIN',
    actorId: adminId,
    action: 'UPDATE_PRODUCT',
    targetModel: 'Product',
    targetId: product._id.toString(),
    metadata: { wholesalePrice: product.wholesalePrice, stock: product.stock, isActive: product.isActive },
  });

  emitProductUpdated(product.toObject());
  return product;
}

export async function deleteProductService(productId: string, adminId: string) {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }

  for (const img of product.images) {
    await deleteUploadedImage(img.publicId);
  }
  await product.deleteOne();
  await Cart.updateMany({}, { $pull: { items: { product: product._id } } });

  await logAudit({
    actorRole: 'ADMIN',
    actorId: adminId,
    action: 'DELETE_PRODUCT',
    targetModel: 'Product',
    targetId: productId,
    metadata: { sku: product.sku },
  });

  emitProductDeleted(productId);
}

export async function deleteAllProductsService(adminId: string): Promise<number> {
  const products = await Product.find({}, { _id: 1, images: 1 }).lean();
  const publicIds = products.flatMap((p) => (p.images || []).map((img) => img.publicId).filter(Boolean));
  if (publicIds.length > 0) {
    await Promise.allSettled(publicIds.map((publicId) => deleteUploadedImage(publicId)));
  }

  const result = await Product.deleteMany({});
  await Cart.updateMany({}, { $set: { items: [] } });

  await logAudit({
    actorRole: 'ADMIN',
    actorId: adminId,
    action: 'DELETE_ALL_PRODUCTS',
    targetModel: 'Product',
    targetId: 'ALL',
    metadata: { deletedCount: result.deletedCount },
  });

  emitProductsCleared();
  return result.deletedCount || 0;
}

export async function uploadProductImagesService(
  productId: string,
  files: Express.Multer.File[] | undefined
) {
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  if (!files || files.length === 0) {
    throw new AppError('Please upload at least one image', 400, 'NO_FILES_UPLOADED');
  }

  const uploaded = await Promise.all(
    files.map((f) => uploadProductImage(f.buffer, f.originalname))
  );
  product.images.push(...uploaded);
  await product.save();
  const populated = await product.populate('category', 'name slug');

  emitProductUpdated(populated.toObject());
  return populated;
}

export async function deleteProductImageService(productId: string, publicId: string) {
  if (!publicId) {
    throw new AppError('publicId is required', 400, 'INVALID_REQUEST');
  }
  const product = await Product.findById(productId);
  if (!product) {
    throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
  }
  product.images = product.images.filter((i) => i.publicId !== publicId);
  await product.save();
  await deleteUploadedImage(publicId);

  const populated = await product.populate('category', 'name slug');
  emitProductUpdated(populated.toObject());
  return populated;
}
