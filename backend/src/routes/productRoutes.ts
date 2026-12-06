import { Router, Response, NextFunction } from 'express';
import {
  authenticate,
  AuthenticatedRequest,
  requireAdmin,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { uploadMiddleware } from '../middleware/upload';
import { Product } from '../models/Product';
import {
  createProductService,
  deleteProductService,
  productInputSchema,
  updateProductService,
  uploadProductImagesService,
} from '../services/productService';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate);

function ensureCanReadProducts(req: AuthenticatedRequest): boolean {
  if (req.auth?.role === 'ADMIN' && req.admin) return true;
  if (req.auth?.role === 'RETAILER' && req.retailer) {
    if (req.retailer.status !== 'APPROVED') {
      throw new AppError(
        `Your retailer account status is ${req.retailer.status}. Admin approval is required.`,
        403,
        'RETAILER_NOT_APPROVED'
      );
    }
    return false;
  }
  throw new AppError('Unauthorized', 403, 'FORBIDDEN');
}

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const isAdmin = ensureCanReadProducts(req);
    const filter: Record<string, unknown> = isAdmin ? {} : { isActive: true };
    if (typeof req.query.category === 'string' && req.query.category !== 'ALL') {
      filter.category = req.query.category;
    }
    if (typeof req.query.search === 'string' && req.query.search.trim()) {
      const escaped = req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }];
    }

    const products = await Product.find(filter)
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ success: true, data: { products } });
  } catch (err) {
    next(err);
  }
});

router.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const isAdmin = ensureCanReadProducts(req);
    const filter: Record<string, unknown> = { _id: req.params.id };
    if (!isAdmin) filter.isActive = true;

    const product = await Product.findOne(filter).populate('category', 'name slug');
    if (!product) {
      throw new AppError('Product not found', 404, 'PRODUCT_NOT_FOUND');
    }
    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/',
  requireAdmin,
  validateBody(productInputSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const product = await createProductService(req.body, req.admin!._id.toString());
      res.status(201).json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

const handleUpdate = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const product = await updateProductService(
      String(req.params.id),
      req.body,
      req.admin!._id.toString()
    );
    res.json({ success: true, data: { product } });
  } catch (err) {
    next(err);
  }
};

router.put('/:id', requireAdmin, validateBody(productInputSchema.partial()), handleUpdate);
router.patch('/:id', requireAdmin, validateBody(productInputSchema.partial()), handleUpdate);

router.delete(
  '/:id',
  requireAdmin,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await deleteProductService(String(req.params.id), req.admin!._id.toString());
      res.json({ success: true, message: 'Product deleted' });
    } catch (err) {
      next(err);
    }
  }
);

router.post(
  '/:id/images',
  requireAdmin,
  uploadMiddleware.array('images', 12),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const product = await uploadProductImagesService(
        String(req.params.id),
        req.files as Express.Multer.File[] | undefined
      );
      res.json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

export default router;
