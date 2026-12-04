import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  authenticate,
  AuthenticatedRequest,
  requireApprovedRetailer,
} from '../middleware/auth';
import { validateQuery } from '../middleware/validate';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { AppError } from '../utils/errors';

const router = Router();

// Strictly enforce: ONLY admin-approved retailers can browse wholesale catalog and pricing
router.use(authenticate, requireApprovedRetailer);

const productQuerySchema = z.object({
  search: z.string().trim().optional(),
  category: z.string().trim().optional(),
  brand: z.string().trim().optional(),
  featured: z.enum(['true', 'false']).optional(),
  inStock: z.enum(['true', 'false']).optional(),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  sort: z
    .enum(['newest', 'price_asc', 'price_desc', 'name_asc', 'popular'])
    .optional()
    .default('newest'),
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
});

router.get('/home', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const [categories, featuredProducts, latestProducts] = await Promise.all([
      Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }),
      Product.find({ isActive: true, isFeatured: true })
        .populate('category', 'name slug')
        .sort({ updatedAt: -1 })
        .limit(10),
      Product.find({ isActive: true })
        .populate('category', 'name slug')
        .sort({ createdAt: -1 })
        .limit(10),
    ]);

    const banners = [
      {
        id: 'banner-1',
        title: 'ANMOL MOBILE WHOLESALE FEST',
        subtitle: 'Extra margins on 33W GaN Chargers & 11D Tempered Glass Boxes',
        badge: 'DIRECT FACTORY RATES',
        accentColor: '#FF6B1A',
        targetCategorySlug: 'chargers',
      },
      {
        id: 'banner-2',
        title: 'UDHAAR CREDIT FOR VERIFIED SHOPS',
        subtitle: 'Stock up fast-moving accessories with flexible payment due dates',
        badge: 'B2B CREDIT LINE',
        accentColor: '#0B1F3A',
        targetScreen: 'Credit',
      },
      {
        id: 'banner-3',
        title: 'FAST-MOVING AUDIO & NECKBANDS',
        subtitle: '48H Battery Neckbands & 10W RGB Speakers ready to dispatch',
        badge: 'MOQ FROM 4 PCS',
        accentColor: '#1E3A8A',
        targetCategorySlug: 'neckbands',
      },
    ];

    res.json({
      success: true,
      data: {
        banners,
        categories,
        featuredProducts,
        latestProducts,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 });
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
});

router.get(
  '/products',
  validateQuery(productQuerySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const q = req.query as unknown as z.infer<typeof productQuerySchema>;
      const filter: Record<string, unknown> = { isActive: true };

      if (q.category) {
        if (/^[0-9a-fA-F]{24}$/.test(q.category)) {
          filter.category = q.category;
        } else {
          const cat = await Category.findOne({ slug: q.category.toLowerCase(), isActive: true });
          if (cat) {
            filter.category = cat._id;
          } else {
            res.json({
              success: true,
              data: { products: [], pagination: { page: q.page, limit: q.limit, total: 0, totalPages: 0 } },
            });
            return;
          }
        }
      }

      if (q.brand) {
        filter.brand = new RegExp(`^${q.brand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
      }
      if (q.featured === 'true') filter.isFeatured = true;
      if (q.inStock === 'true') filter.stock = { $gt: 0 };

      if (q.minPrice !== undefined || q.maxPrice !== undefined) {
        const priceFilter: Record<string, number> = {};
        if (q.minPrice !== undefined) priceFilter.$gte = q.minPrice;
        if (q.maxPrice !== undefined) priceFilter.$lte = q.maxPrice;
        filter.wholesalePrice = priceFilter;
      }

      if (q.search) {
        const escaped = q.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const regex = new RegExp(escaped, 'i');
        filter.$or = [{ name: regex }, { brand: regex }, { sku: regex }, { tags: regex }];
      }

      const sortMap: Record<string, Record<string, 1 | -1>> = {
        newest: { createdAt: -1 },
        price_asc: { wholesalePrice: 1 },
        price_desc: { wholesalePrice: -1 },
        name_asc: { name: 1 },
        popular: { isFeatured: -1, createdAt: -1 },
      };

      const skip = (q.page - 1) * q.limit;
      const [products, total] = await Promise.all([
        Product.find(filter)
          .populate('category', 'name slug')
          .sort(sortMap[q.sort] || { createdAt: -1 })
          .skip(skip)
          .limit(q.limit),
        Product.countDocuments(filter),
      ]);

      res.json({
        success: true,
        data: {
          products,
          pagination: {
            page: q.page,
            limit: q.limit,
            total,
            totalPages: Math.ceil(total / q.limit),
          },
        },
      });
    } catch (err) {
      next(err);
    }
  }
);

router.get('/products/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const product = await Product.findOne({ _id: req.params.id, isActive: true }).populate(
      'category',
      'name slug'
    );
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }
    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
});

export default router;
