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
import { Order } from '../models/Order';
import { Scheme } from '../models/Scheme';
import { getRetailerSchemesWithProgress } from '../services/schemeService';
import { buildWholesaleCatalogPdf } from '../utils/pdfCatalog';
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
    const listFields = '-description -specifications -tags';
    const [categories, featuredProducts, latestProducts, topAgg, activeSchemesCount] =
      await Promise.all([
        Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
        Product.find({ isActive: true, isFeatured: true })
          .select(listFields)
          .populate('category', 'name slug')
          .sort({ updatedAt: -1 })
          .limit(10)
          .lean(),
        Product.find({ isActive: true })
          .select(listFields)
          .populate('category', 'name slug')
          .sort({ createdAt: -1 })
          .limit(10)
          .lean(),
        Order.aggregate([
          { $match: { orderStatus: { $ne: 'CANCELLED' } } },
          { $unwind: '$items' },
          { $group: { _id: '$items.product', unitsSold: { $sum: '$items.quantity' } } },
          { $sort: { unitsSold: -1 } },
          { $limit: 10 },
        ]),
        Scheme.countDocuments({ isActive: true, endDate: { $gte: new Date() } }),
      ]);

    const topIds = topAgg.map((t) => t._id);
    let topSellingProducts = topIds.length
      ? await Product.find({ _id: { $in: topIds }, isActive: true })
          .select(listFields)
          .populate('category', 'name slug')
          .lean()
      : [];
    if (topSellingProducts.length < 4) {
      topSellingProducts = await Product.find({ isActive: true })
        .select(listFields)
        .populate('category', 'name slug')
        .sort({ stock: -1, wholesalePrice: 1 })
        .limit(8)
        .lean();
    }

    const banners = [
      {
        id: 'banner-1',
        title: 'ANMOL MOBILE WHOLESALE FEST',
        subtitle: 'Extra margins on 33W GaN Chargers & 11D Tempered Glass Boxes',
        badge: 'DIRECT FACTORY RATES',
        accentColor: '#FF5722',
        targetCategorySlug: 'chargers',
      },
      {
        id: 'banner-2',
        title: 'TARGET SCHEMES & FREE REWARDS',
        subtitle: 'Hit monthly bulk targets to unlock credit notes & bonus speakers',
        badge: `${activeSchemesCount} ACTIVE SCHEMES`,
        accentColor: '#0B1F3A',
        targetScreen: 'Schemes',
      },
      {
        id: 'banner-3',
        title: 'AUDIO, EARBUDS & NECKBANDS',
        subtitle: 'ENC Earbuds & 48H Battery Neckbands ready for same-day dispatch',
        badge: 'MOQ FROM 3 PCS',
        accentColor: '#1E3A8A',
        targetCategorySlug: 'earbuds',
      },
    ];

    res.json({
      success: true,
      data: {
        banners,
        categories,
        featuredProducts,
        latestProducts,
        newLaunchingProducts: latestProducts,
        topSellingProducts,
        activeSchemesCount,
      },
    });
  } catch (err) {
    next(err);
  }
});

router.get('/schemes', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const data = await getRetailerSchemesWithProgress(req.retailer!._id);
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
});

router.get('/pdf', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const products = await Product.find({ isActive: true })
      .populate('category', 'name')
      .sort({ name: 1 })
      .limit(200);

    const pdfBuffer = buildWholesaleCatalogPdf(products);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      'attachment; filename="ANMOL-MOBILE-Wholesale-Catalog.pdf"'
    );
    res.send(pdfBuffer);
  } catch (err) {
    next(err);
  }
});

router.get('/categories', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const categories = await Category.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean();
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
          .select('-description -specifications -tags')
          .populate('category', 'name slug')
          .sort(sortMap[q.sort] || { createdAt: -1 })
          .skip(skip)
          .limit(q.limit)
          .lean(),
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
