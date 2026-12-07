import { Router, Response, NextFunction } from 'express';
import { z } from 'zod';
import {
  authenticate,
  AuthenticatedRequest,
  requireApprovedRetailer,
} from '../middleware/auth';
import { validateBody } from '../middleware/validate';
import { Cart } from '../models/Cart';
import { Product } from '../models/Product';
import { getActiveSchemeProductIdSet } from '../services/schemeService';
import { AppError } from '../utils/errors';

const router = Router();
router.use(authenticate, requireApprovedRetailer);

const addToCartSchema = z.object({
  productId: z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid productId'),
  quantity: z.coerce.number().int().min(1),
});

const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int().min(0),
});

async function buildCartResponse(retailerId: string) {
  const cart = await Cart.findOne({ retailer: retailerId }).populate({
    path: 'items.product',
    populate: { path: 'category', select: 'name slug' },
  });

  if (!cart) {
    return {
      items: [],
      subtotal: 0,
      gstAmount: 0,
      shippingFee: 0,
      totalAmount: 0,
      totalUnits: 0,
      hasIssues: false,
    };
  }

  let subtotal = 0;
  let gstAmount = 0;
  let totalUnits = 0;
  let hasIssues = false;

  const schemeProductIds = await getActiveSchemeProductIdSet();

  const formattedItems = cart.items
    .filter((entry) => Boolean(entry.product))
    .map((entry) => {
      const product = entry.product as unknown as InstanceType<typeof Product>;
      const lineSubtotal = Number((product.wholesalePrice * entry.quantity).toFixed(2));
      const lineGst = 0;
      const lineTotal = lineSubtotal;

      const isSchemeProduct = schemeProductIds.has(product._id.toString());
      const effectiveMinQty = isSchemeProduct ? 1 : product.minOrderQty;
      const moqMet = entry.quantity >= effectiveMinQty;
      const inStock = product.stock >= entry.quantity && product.isActive;
      if (!moqMet || !inStock) hasIssues = true;

      subtotal += lineSubtotal;
      totalUnits += entry.quantity;

      return {
        product,
        quantity: entry.quantity,
        lineSubtotal,
        lineGst,
        lineTotal,
        moqMet,
        inStock,
        isSchemeProduct,
      };
    });

  subtotal = Number(subtotal.toFixed(2));
  gstAmount = 0;
  const shippingFee = 0;
  const totalAmount = subtotal;

  return {
    items: formattedItems,
    subtotal,
    gstAmount,
    shippingFee,
    totalAmount,
    totalUnits,
    freeShippingThreshold: 0,
    hasIssues,
  };
}

router.get('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cartData = await buildCartResponse(req.retailer!._id.toString());
    res.json({ success: true, data: cartData });
  } catch (err) {
    next(err);
  }
});

router.post(
  '/items',
  validateBody(addToCartSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { productId, quantity } = req.body;
      const product = await Product.findOne({ _id: productId, isActive: true });
      if (!product) {
        throw new AppError('Product not found or inactive', 404, 'PRODUCT_NOT_FOUND');
      }

      let cart = await Cart.findOne({ retailer: req.retailer!._id });
      if (!cart) {
        cart = new Cart({ retailer: req.retailer!._id, items: [] });
      }

      const existingIdx = cart.items.findIndex((i) => i.product.toString() === productId);
      const nextQty = existingIdx >= 0 ? cart.items[existingIdx].quantity + quantity : quantity;
      const schemeProductIds = await getActiveSchemeProductIdSet();
      const effectiveMinQty = schemeProductIds.has(product._id.toString()) ? 1 : product.minOrderQty;

      if (nextQty < effectiveMinQty) {
        throw new AppError(
          `Minimum order quantity for ${product.name} is ${effectiveMinQty} ${product.unit}`,
          400,
          'MOQ_NOT_MET'
        );
      }
      if (nextQty > product.stock) {
        throw new AppError(
          `Only ${product.stock} ${product.unit} available in stock`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }

      if (existingIdx >= 0) {
        cart.items[existingIdx].quantity = nextQty;
      } else {
        cart.items.push({ product: product._id, quantity: nextQty });
      }

      await cart.save();
      const cartData = await buildCartResponse(req.retailer!._id.toString());
      res.json({ success: true, data: cartData });
    } catch (err) {
      next(err);
    }
  }
);

router.patch(
  '/items/:productId',
  validateBody(updateCartItemSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { productId } = req.params;
      const { quantity } = req.body;

      let cart = await Cart.findOne({ retailer: req.retailer!._id });
      if (!cart) {
        if (quantity === 0) {
          const cartData = await buildCartResponse(req.retailer!._id.toString());
          res.json({ success: true, data: cartData });
          return;
        }
        cart = new Cart({ retailer: req.retailer!._id, items: [] });
      }

      if (quantity === 0) {
        cart.items = cart.items.filter((i) => i.product.toString() !== productId);
        await cart.save();
        const cartData = await buildCartResponse(req.retailer!._id.toString());
        res.json({ success: true, data: cartData });
        return;
      }

      const product = await Product.findOne({ _id: productId, isActive: true });
      if (!product) {
        throw new AppError('Product not found or inactive', 404, 'PRODUCT_NOT_FOUND');
      }

      const schemeProductIds = await getActiveSchemeProductIdSet();
      const effectiveMinQty = schemeProductIds.has(product._id.toString()) ? 1 : product.minOrderQty;

      if (quantity < effectiveMinQty) {
        throw new AppError(
          `Minimum order quantity is ${effectiveMinQty} ${product.unit}`,
          400,
          'MOQ_NOT_MET'
        );
      }
      if (quantity > product.stock) {
        throw new AppError(
          `Only ${product.stock} ${product.unit} available in stock`,
          400,
          'INSUFFICIENT_STOCK'
        );
      }

      const idx = cart.items.findIndex((i) => i.product.toString() === productId);
      if (idx === -1) {
        cart.items.push({ product: product._id, quantity });
      } else {
        cart.items[idx].quantity = quantity;
      }

      await cart.save();
      const cartData = await buildCartResponse(req.retailer!._id.toString());
      res.json({ success: true, data: cartData });
    } catch (err) {
      next(err);
    }
  }
);

router.delete('/items/:productId', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const cart = await Cart.findOne({ retailer: req.retailer!._id });
    if (cart) {
      cart.items = cart.items.filter((i) => i.product.toString() !== req.params.productId);
      await cart.save();
    }
    const cartData = await buildCartResponse(req.retailer!._id.toString());
    res.json({ success: true, data: cartData });
  } catch (err) {
    next(err);
  }
});

router.delete('/', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    await Cart.findOneAndUpdate({ retailer: req.retailer!._id }, { items: [] });
    const cartData = await buildCartResponse(req.retailer!._id.toString());
    res.json({ success: true, data: cartData });
  } catch (err) {
    next(err);
  }
});

export default router;
