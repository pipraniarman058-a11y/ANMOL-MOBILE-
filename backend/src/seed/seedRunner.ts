import bcrypt from 'bcryptjs';
import { Admin } from '../models/Admin';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { Scheme } from '../models/Scheme';
import { INITIAL_CATEGORIES, SAMPLE_PRODUCTS, SAMPLE_SCHEMES } from './seedData';
import { slugify } from '../utils/jwt';

export async function seedDatabase(params: {
  adminName: string;
  adminEmail: string;
  adminPassword: string;
  includeSampleProducts?: boolean;
}): Promise<{
  categoriesCount: number;
  productsCreated: number;
  schemesCreated: number;
  adminCreated: boolean;
}> {
  if (!params.adminEmail || !params.adminPassword) {
    throw new Error('Admin email and password are required for seeding.');
  }
  if (params.adminPassword.length < 6) {
    throw new Error('Admin password must be at least 6 characters long.');
  }

  let adminCreated = false;
  const existingAdmin = await Admin.findOne({ email: params.adminEmail.toLowerCase() });
  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(params.adminPassword, 12);
    await Admin.create({
      name: params.adminName,
      email: params.adminEmail.toLowerCase(),
      passwordHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    adminCreated = true;
  }

  const categoryMap = new Map<string, string>();
  for (const cat of INITIAL_CATEGORIES) {
    const doc = await Category.findOneAndUpdate(
      { slug: cat.slug },
      { $setOnInsert: cat },
      { upsert: true, new: true }
    );
    categoryMap.set(cat.slug, doc._id.toString());
  }

  let productsCreated = 0;
  if (params.includeSampleProducts) {
    for (const item of SAMPLE_PRODUCTS) {
      const categoryId = categoryMap.get(item.categorySlug);
      if (!categoryId) continue;

      const existing = await Product.findOne({ sku: item.sku });
      if (!existing) {
        await Product.create({
          name: item.name,
          sku: item.sku,
          slug: `${slugify(item.name)}-${item.sku.toLowerCase()}`,
          brand: item.brand,
          category: categoryId,
          description: item.description,
          images: [],
          wholesalePrice: item.wholesalePrice,
          mrp: item.mrp,
          gstPercent: item.gstPercent,
          stock: item.stock,
          minOrderQty: item.minOrderQty,
          unit: item.unit,
          isFeatured: item.isFeatured,
          isActive: true,
          specifications: item.specifications,
          tags: item.tags,
        });
        productsCreated++;
      }
    }
  }

  let schemesCreated = 0;
  const existingSchemesCount = await Scheme.countDocuments();
  if (existingSchemesCount === 0) {
    const now = Date.now();
    for (const s of SAMPLE_SCHEMES) {
      await Scheme.create({
        title: s.title,
        description: s.description,
        badge: s.badge,
        startDate: new Date(now + s.daysOffsetStart * 86400000),
        endDate: new Date(now + s.daysOffsetEnd * 86400000),
        targetQty: s.targetQty,
        rewardTitle: s.rewardTitle,
        rewardDescription: s.rewardDescription,
        isActive: s.isActive,
      });
      schemesCreated++;
    }
  }

  return {
    categoriesCount: categoryMap.size,
    productsCreated,
    schemesCreated,
    adminCreated,
  };
}
