import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import { authenticate, AuthenticatedRequest, requireAdmin } from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { uploadMiddleware } from '../middleware/upload';
import { emitCategoryUpdated, emitSchemeUpdated } from '../config/socket';
import { Scheme } from '../models/Scheme';
import {
  createProductService,
  deleteAllProductsService,
  deleteProductImageService,
  deleteProductService,
  productInputSchema,
  updateProductService,
  uploadProductImagesService,
} from '../services/productService';
import { Retailer } from '../models/Retailer';
import { Category } from '../models/Category';
import { Product } from '../models/Product';
import { Order } from '../models/Order';
import { Payment } from '../models/Payment';
import { CreditAccount } from '../models/CreditAccount';
import { CreditTransaction } from '../models/CreditTransaction';
import { AuditLog } from '../models/AuditLog';
import {
  ensureCreditAccount,
  recordRetailerPayment,
  updateRetailerCreditSettings,
} from '../services/creditService';
import { generateOrderHistoryPdfBuffer, updateOrderStatusByAdmin } from '../services/orderService';
import { slugify } from '../utils/jwt';
import { logAudit } from '../utils/audit';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate, requireAdmin);

const retailerDecisionSchema = z.object({
  status: z.enum(['APPROVED', 'REJECTED', 'SUSPENDED', 'PENDING']),
  rejectionReason: z.string().trim().max(500).optional(),
});

const creditSettingsSchema = z.object({
  isEnabled: z.boolean().optional(),
  status: z.enum(['ACTIVE', 'FROZEN', 'CLOSED']).optional(),
  creditLimit: z.coerce.number().min(0).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  graceDays: z.coerce.number().int().min(0).max(90).optional(),
  notes: z.string().trim().max(500).optional(),
});

const recordPaymentSchema = z.object({
  retailerId: z.string().regex(/^[0-9a-fA-F]{24}$/),
  amount: z.coerce.number().positive(),
  method: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'RAZORPAY']),
  type: z.enum(['ORDER_PAYMENT', 'UDHAAR_REPAYMENT']),
  orderId: z.string().regex(/^[0-9a-fA-F]{24}$/).optional(),
  notes: z.string().trim().max(500).optional(),
});

const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional(),
  icon: z.string().trim().max(40).optional(),
  sortOrder: z.coerce.number().int().optional(),
  isActive: z.boolean().optional(),
  imageUrl: z.string().trim().optional(),
});

const updateOrderStatusSchema = z.object({
  status: z.enum(['PENDING', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED']),
  note: z.string().trim().max(500).optional(),
});

// 1. Dashboard Overview & Reports
router.get('/dashboard', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const [
      totalRetailers,
      pendingRetailers,
      approvedRetailers,
      totalProducts,
      lowStockProducts,
      totalOrders,
      pendingOrders,
      revenueAgg,
      udhaarAgg,
      recentOrders,
    ] = await Promise.all([
      Retailer.countDocuments(),
      Retailer.countDocuments({ status: 'PENDING' }),
      Retailer.countDocuments({ status: 'APPROVED' }),
      Product.countDocuments({ isActive: true }),
      Product.find({ isActive: true, stock: { $lte: 25 } })
        .select('name sku stock minOrderQty wholesalePrice')
        .sort({ stock: 1 })
        .limit(10),
      Order.countDocuments(),
      Order.countDocuments({ orderStatus: { $in: ['PENDING', 'CONFIRMED', 'PACKED'] } }),
      Order.aggregate([
        { $match: { orderStatus: { $ne: 'CANCELLED' } } },
        {
          $group: {
            _id: null,
            totalSales: { $sum: '$totalAmount' },
            totalCollected: { $sum: '$paidAmount' },
            orderCount: { $sum: 1 },
          },
        },
      ]),
      CreditAccount.aggregate([
        {
          $group: {
            _id: null,
            totalCreditLimit: { $sum: '$creditLimit' },
            totalOutstanding: { $sum: '$outstandingBalance' },
            activeCreditAccounts: {
              $sum: { $cond: [{ $eq: ['$isEnabled', true] }, 1, 0] },
            },
          },
        },
      ]),
      Order.find()
        .populate('retailer', 'shopName ownerName mobile city')
        .sort({ createdAt: -1 })
        .limit(8),
    ]);

    const rev = revenueAgg[0] || { totalSales: 0, totalCollected: 0, orderCount: 0 };
    const udhaar = udhaarAgg[0] || {
      totalCreditLimit: 0,
      totalOutstanding: 0,
      activeCreditAccounts: 0,
    };

    res.json({
      success: true,
      data: {
        kpis: {
          totalRetailers,
          pendingRetailers,
          approvedRetailers,
          totalProducts,
          lowStockCount: lowStockProducts.length,
          totalOrders,
          pendingOrders,
          totalSales: Number((rev.totalSales || 0).toFixed(2)),
          totalCollected: Number((rev.totalCollected || 0).toFixed(2)),
          totalOutstandingUdhaar: Number((udhaar.totalOutstanding || 0).toFixed(2)),
          totalCreditLimitExtended: Number((udhaar.totalCreditLimit || 0).toFixed(2)),
          activeCreditAccounts: udhaar.activeCreditAccounts || 0,
        },
        lowStockProducts,
        recentOrders,
      },
    });
  } catch (err) {
    next(err);
  }
});

// Reports endpoint (Sales, Inventory, Outstanding Payments)
router.get('/reports', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const [salesByStatus, salesByMethod, topProducts, lowStock, outstandingCredit] =
      await Promise.all([
        Order.aggregate([
          {
            $group: {
              _id: '$orderStatus',
              count: { $sum: 1 },
              amount: { $sum: '$totalAmount' },
            },
          },
        ]),
        Order.aggregate([
          { $match: { orderStatus: { $ne: 'CANCELLED' } } },
          {
            $group: {
              _id: '$paymentMethod',
              count: { $sum: 1 },
              amount: { $sum: '$totalAmount' },
            },
          },
        ]),
        Order.aggregate([
          { $match: { orderStatus: { $ne: 'CANCELLED' } } },
          { $unwind: '$items' },
          {
            $group: {
              _id: '$items.product',
              name: { $first: '$items.name' },
              sku: { $first: '$items.sku' },
              unitsSold: { $sum: '$items.quantity' },
              revenue: { $sum: '$items.lineTotal' },
            },
          },
          { $sort: { revenue: -1 } },
          { $limit: 10 },
        ]),
        Product.find({ isActive: true, stock: { $lte: 50 } })
          .populate('category', 'name')
          .sort({ stock: 1 })
          .limit(30),
        CreditAccount.find({ outstandingBalance: { $gt: 0 } })
          .populate('retailer', 'shopName ownerName mobile city')
          .sort({ outstandingBalance: -1 }),
      ]);

    res.json({
      success: true,
      data: {
        salesByStatus,
        salesByMethod,
        topProducts,
        lowStock,
        outstandingCredit,
      },
    });
  } catch (err) {
    next(err);
  }
});

// 2. Retailers Management
router.get('/retailers', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const filter: Record<string, unknown> = {};
    if (status && status !== 'ALL') filter.status = status;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [
        { shopName: regex },
        { ownerName: regex },
        { mobile: regex },
        { city: regex },
        { gstin: regex },
      ];
    }

    const retailers = await Retailer.find(filter)
      .populate('defaultAddress')
      .sort({ createdAt: -1 })
      .limit(200);

    const retailerIds = retailers.map((r) => r._id);
    const creditAccounts = await CreditAccount.find({ retailer: { $in: retailerIds } });
    const creditMap = new Map(creditAccounts.map((c) => [c.retailer.toString(), c]));

    const enriched = retailers.map((r) => ({
      ...r.toObject(),
      creditAccount: creditMap.get(r._id.toString()) || null,
    }));

    res.json({ success: true, data: { retailers: enriched } });
  } catch (err) {
    next(err);
  }
});

router.get('/retailers/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const retailer = await Retailer.findById(req.params.id).populate('defaultAddress');
    if (!retailer) {
      throw new AppError('Retailer not found', 404, 'RETAILER_NOT_FOUND');
    }
    const [creditAccount, transactions, orders, payments] = await Promise.all([
      ensureCreditAccount(retailer._id),
      CreditTransaction.find({ retailer: retailer._id }).sort({ createdAt: -1 }).limit(30),
      Order.find({ retailer: retailer._id }).sort({ createdAt: -1 }).limit(30),
      Payment.find({ retailer: retailer._id }).sort({ createdAt: -1 }).limit(30),
    ]);

    res.json({
      success: true,
      data: { retailer, creditAccount, transactions, orders, payments },
    });
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/retailers/:id/status',
  validateBody(retailerDecisionSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { status, rejectionReason } = req.body;
      const retailer = await Retailer.findById(req.params.id);
      if (!retailer) {
        throw new AppError('Retailer not found', 404, 'RETAILER_NOT_FOUND');
      }

      retailer.status = status;
      if (status === 'APPROVED') {
        retailer.approvedBy = req.admin!._id;
        retailer.approvedAt = new Date();
        retailer.rejectionReason = undefined;
        await ensureCreditAccount(retailer._id);
      } else if (status === 'REJECTED' || status === 'SUSPENDED') {
        retailer.rejectionReason = rejectionReason || `Account ${status.toLowerCase()} by admin`;
      }
      await retailer.save();

      await logAudit({
        actorRole: 'ADMIN',
        actorId: req.admin!._id,
        action: `RETAILER_${status}`,
        targetModel: 'Retailer',
        targetId: retailer._id.toString(),
        metadata: { shopName: retailer.shopName, rejectionReason: retailer.rejectionReason },
        ipAddress: req.ip,
      });

      res.json({ success: true, data: { retailer } });
    } catch (err) {
      next(err);
    }
  }
);

// 3. Credit / Udhaar Management
router.patch(
  '/retailers/:id/credit',
  validateBody(creditSettingsSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const retailer = await Retailer.findById(req.params.id);
      if (!retailer) {
        throw new AppError('Retailer not found', 404, 'RETAILER_NOT_FOUND');
      }

      const creditAccount = await updateRetailerCreditSettings({
        retailerId: retailer._id.toString(),
        adminId: req.admin!._id.toString(),
        isEnabled: req.body.isEnabled,
        status: req.body.status,
        creditLimit: req.body.creditLimit,
        dueDate: req.body.dueDate === undefined ? undefined : req.body.dueDate ? new Date(req.body.dueDate) : null,
        graceDays: req.body.graceDays,
        notes: req.body.notes,
      });

      res.json({ success: true, data: { creditAccount } });
    } catch (err) {
      next(err);
    }
  }
);

// 4. Categories CRUD
router.get('/categories', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const categories = await Category.find().sort({ sortOrder: 1, name: 1 });
    res.json({ success: true, data: { categories } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/categories',
  validateBody(categorySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const slug = slugify(req.body.name);
      const category = await Category.create({ ...req.body, slug });
      await logAudit({
        actorRole: 'ADMIN',
        actorId: req.admin!._id,
        action: 'CREATE_CATEGORY',
        targetModel: 'Category',
        targetId: category._id.toString(),
      });
      emitCategoryUpdated(category.toObject());
      res.status(201).json({ success: true, data: { category } });
    } catch (err) {
      next(err);
    }
  }
);

const updateCategoryHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const update: Record<string, unknown> = { ...req.body };
    if (req.body.name) update.slug = slugify(req.body.name);
    const category = await Category.findByIdAndUpdate(req.params.id, update, {
      new: true,
      runValidators: true,
    });
    if (!category) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    emitCategoryUpdated(category.toObject());
    res.json({ success: true, data: { category } });
  } catch (err) {
    next(err);
  }
};

router.patch('/categories/:id', validateBody(categorySchema.partial()), updateCategoryHandler);
router.put('/categories/:id', validateBody(categorySchema.partial()), updateCategoryHandler);

router.delete('/categories/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const productsCount = await Product.countDocuments({ category: req.params.id });
    if (productsCount > 0) {
      throw new AppError(
        `Cannot delete category with ${productsCount} linked products. Reassign or delete those products first.`,
        400,
        'CATEGORY_HAS_PRODUCTS'
      );
    }
    const category = await Category.findByIdAndDelete(req.params.id);
    if (!category) {
      throw new AppError('Category not found', 404, 'CATEGORY_NOT_FOUND');
    }
    emitCategoryUpdated({ _id: req.params.id, deleted: true });
    res.json({ success: true, message: 'Category deleted' });
  } catch (err) {
    next(err);
  }
});

// 5. Products CRUD + Image Uploads
router.get('/products', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const category = typeof req.query.category === 'string' ? req.query.category : undefined;
    const filter: Record<string, unknown> = {};
    if (category && category !== 'ALL') filter.category = category;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(escaped, 'i');
      filter.$or = [{ name: regex }, { sku: regex }, { brand: regex }];
    }

    const products = await Product.find(filter)
      .populate('category', 'name slug')
      .sort({ createdAt: -1 })
      .limit(250);

    res.json({ success: true, data: { products } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products',
  validateBody(productInputSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const populated = await createProductService(req.body, req.admin!._id.toString());
      res.status(201).json({ success: true, data: { product: populated } });
    } catch (err) {
      next(err);
    }
  }
);

const handleAdminProductUpdate = async (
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

router.patch('/products/:id', validateBody(productInputSchema.partial()), handleAdminProductUpdate);
router.put('/products/:id', validateBody(productInputSchema.partial()), handleAdminProductUpdate);

router.delete('/products', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const confirmParam = typeof req.query.confirm === 'string' ? req.query.confirm : '';
    const confirmBody = typeof req.body?.confirm === 'string' ? req.body.confirm : '';
    if (confirmParam !== 'ALL' && confirmBody !== 'DELETE_ALL') {
      throw new AppError(
        'Confirmation required to delete all products',
        400,
        'CONFIRMATION_REQUIRED'
      );
    }

    const deletedCount = await deleteAllProductsService(req.admin!._id.toString());
    res.json({ success: true, data: { deletedCount }, message: 'All products removed' });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await deleteProductService(String(req.params.id), req.admin!._id.toString());
    res.json({ success: true, message: 'Product deleted' });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/products/:id/images',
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

router.delete(
  '/products/:id/images',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { publicId } = req.body as { publicId?: string };
      const product = await deleteProductImageService(String(req.params.id), publicId || '');
      res.json({ success: true, data: { product } });
    } catch (err) {
      next(err);
    }
  }
);

// 6. Orders Management
router.get('/orders', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const paymentMethod =
      typeof req.query.paymentMethod === 'string' ? req.query.paymentMethod : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const filter: Record<string, unknown> = {};
    if (status && status !== 'ALL') filter.orderStatus = status;
    if (paymentMethod && paymentMethod !== 'ALL') filter.paymentMethod = paymentMethod;
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.orderNumber = new RegExp(escaped, 'i');
    }

    const orders = await Order.find(filter)
      .populate('retailer', 'shopName ownerName mobile city')
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ success: true, data: { orders } });
  } catch (err) {
    next(err);
  }
});

router.get('/orders/:id/pdf', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      throw new AppError('Order not found', 404, 'ORDER_NOT_FOUND');
    }
    const pdf = await generateOrderHistoryPdfBuffer(order);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="ANMOL-MOBILE-Order-${order.orderNumber}.pdf"`
    );
    res.send(pdf);
  } catch (err) {
    next(err);
  }
});

router.patch(
  '/orders/:id/status',
  validateBody(updateOrderStatusSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const order = await updateOrderStatusByAdmin({
        orderId: String(req.params.id),
        adminId: req.admin!._id.toString(),
        newStatus: req.body.status,
        note: req.body.note,
      });
      res.json({ success: true, data: { order } });
    } catch (err) {
      next(err);
    }
  }
);

// 7. Payments & Receipts Management
router.get('/payments', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const method = typeof req.query.method === 'string' ? req.query.method : undefined;
    const filter: Record<string, unknown> = {};
    if (method && method !== 'ALL') filter.method = method;

    const payments = await Payment.find(filter)
      .populate('retailer', 'shopName ownerName mobile city')
      .populate('order', 'orderNumber totalAmount orderStatus')
      .sort({ createdAt: -1 })
      .limit(200);

    res.json({ success: true, data: { payments } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/payments/record',
  validateBody(recordPaymentSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const payment = await recordRetailerPayment({
        retailerId: req.body.retailerId,
        adminId: req.admin!._id.toString(),
        amount: req.body.amount,
        method: req.body.method,
        type: req.body.type,
        orderId: req.body.orderId,
        notes: req.body.notes,
      });

      res.status(201).json({ success: true, data: { payment } });
    } catch (err) {
      next(err);
    }
  }
);

// 8. Schemes Management
const schemeSchema = z.object({
  title: z.string().trim().min(3).max(140),
  description: z.string().trim().min(5).max(600),
  badge: z.string().trim().max(40).default('WHOLESALE BONUS'),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  targetQty: z.coerce.number().int().min(1),
  rewardTitle: z.string().trim().min(2).max(140),
  rewardDescription: z.string().trim().min(2).max(400),
  applicableCategory: z.string().regex(/^[0-9a-fA-F]{24}$/).nullable().optional(),
  applicableProducts: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/)).optional().default([]),
  isActive: z.boolean().default(true),
});

router.get('/schemes', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const schemes = await Scheme.find()
      .populate('applicableCategory', 'name slug')
      .populate('applicableProducts', 'name sku brand images wholesalePrice mrp stock unit isActive')
      .sort({ createdAt: -1 });
    res.json({ success: true, data: { schemes } });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/schemes',
  validateBody(schemeSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const scheme = await Scheme.create({
        ...req.body,
        startDate: new Date(req.body.startDate),
        endDate: new Date(req.body.endDate),
        applicableCategory: req.body.applicableCategory || null,
        applicableProducts: req.body.applicableProducts || [],
        createdBy: req.admin!._id,
      });
      await scheme.populate('applicableCategory', 'name slug');
      await scheme.populate(
        'applicableProducts',
        'name sku brand images wholesalePrice mrp stock unit isActive'
      );
      emitSchemeUpdated(scheme.toObject());
      res.status(201).json({ success: true, data: { scheme } });
    } catch (err) {
      next(err);
    }
  }
);

const updateSchemeHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const updates: Record<string, unknown> = { ...req.body };
    if (req.body.startDate) updates.startDate = new Date(req.body.startDate);
    if (req.body.endDate) updates.endDate = new Date(req.body.endDate);
    const scheme = await Scheme.findByIdAndUpdate(req.params.id, updates, {
      new: true,
      runValidators: true,
    })
      .populate('applicableCategory', 'name slug')
      .populate('applicableProducts', 'name sku brand images wholesalePrice mrp stock unit isActive');
    if (!scheme) {
      throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
    }
    emitSchemeUpdated(scheme.toObject());
    res.json({ success: true, data: { scheme } });
  } catch (err) {
    next(err);
  }
};

router.patch('/schemes/:id', validateBody(schemeSchema.partial()), updateSchemeHandler);
router.put('/schemes/:id', validateBody(schemeSchema.partial()), updateSchemeHandler);

router.delete('/schemes/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const scheme = await Scheme.findByIdAndDelete(req.params.id);
    if (!scheme) {
      throw new AppError('Scheme not found', 404, 'SCHEME_NOT_FOUND');
    }
    emitSchemeUpdated({ _id: req.params.id, deleted: true });
    res.json({ success: true, message: 'Scheme deleted' });
  } catch (err) {
    next(err);
  }
});

// 9. Audit Logs
router.get('/audit-logs', async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const logs = await AuditLog.find().sort({ createdAt: -1 }).limit(100);
    res.json({ success: true, data: { logs } });
  } catch (err) {
    next(err);
  }
});

export default router;
