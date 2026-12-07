import { Types } from 'mongoose';
import { Scheme } from '../models/Scheme';
import { Order } from '../models/Order';
import { Product } from '../models/Product';

export interface RetailerSchemeView {
  _id: string;
  title: string;
  description: string;
  badge: string;
  startDate: Date;
  endDate: Date;
  targetQty: number;
  achievedQty: number;
  remainingQty: number;
  progressPct: number;
  rewardTitle: string;
  rewardDescription: string;
  applicableCategory: unknown;
  applicableProducts: unknown[];
  isActive: boolean;
  bucket: 'CURRENT' | 'HISTORY';
  statusLabel: 'ACTIVE' | 'COMPLETED' | 'EXPIRED' | 'UPCOMING';
}

/**
 * Returns a Set of product IDs attached to currently active, unexpired Target Schemes.
 * Products attached to an active scheme allow flexible quantity selection (>= 1 up to stock).
 */
export async function getActiveSchemeProductIdSet(): Promise<Set<string>> {
  const activeSchemes = await Scheme.find({
    isActive: true,
    endDate: { $gte: new Date() },
    applicableProducts: { $exists: true, $not: { $size: 0 } },
  })
    .select('applicableProducts')
    .lean();

  const ids = new Set<string>();
  for (const s of activeSchemes) {
    if (Array.isArray(s.applicableProducts)) {
      for (const pid of s.applicableProducts) {
        if (pid) ids.add(pid.toString());
      }
    }
  }
  return ids;
}

export async function getRetailerSchemesWithProgress(
  retailerId: string | Types.ObjectId
): Promise<{ currentSchemes: RetailerSchemeView[]; schemeHistory: RetailerSchemeView[] }> {
  const schemes = await Scheme.find()
    .populate('applicableCategory', 'name slug')
    .populate(
      'applicableProducts',
      'name sku slug brand images wholesalePrice mrp gstPercent stock minOrderQty unit isActive category'
    )
    .sort({ endDate: -1, createdAt: -1 });

  if (schemes.length === 0) {
    return { currentSchemes: [], schemeHistory: [] };
  }

  const orders = await Order.find({
    retailer: retailerId,
    orderStatus: { $ne: 'CANCELLED' },
  }).select('items createdAt');

  // Pre-fetch product -> category map when any category-filtered scheme exists without explicit products
  const hasCategoryFiltered = schemes.some(
    (s) => Boolean(s.applicableCategory) && (!s.applicableProducts || s.applicableProducts.length === 0)
  );
  const productCategoryMap = new Map<string, string>();
  if (hasCategoryFiltered) {
    const prodIds = new Set<string>();
    for (const ord of orders) {
      for (const item of ord.items) {
        prodIds.add(item.product.toString());
      }
    }
    const prods = await Product.find({ _id: { $in: Array.from(prodIds) } }).select('category');
    for (const p of prods) {
      productCategoryMap.set(p._id.toString(), p.category.toString());
    }
  }

  const now = Date.now();
  const currentSchemes: RetailerSchemeView[] = [];
  const schemeHistory: RetailerSchemeView[] = [];

  for (const s of schemes) {
    const startMs = new Date(s.startDate).getTime();
    const endMs = new Date(s.endDate).getTime();
    const catId = s.applicableCategory
      ? ((s.applicableCategory as unknown as { _id?: Types.ObjectId })._id || s.applicableCategory).toString()
      : null;

    const rawProducts = Array.isArray(s.applicableProducts) ? s.applicableProducts : [];
    const visibleProducts = rawProducts.filter(
      (p) => p && typeof p === 'object' && (p as unknown as { isActive?: boolean }).isActive !== false
    );
    const schemeProductIdSet = new Set<string>(
      rawProducts
        .map((p) =>
          ((p as unknown as { _id?: Types.ObjectId })?._id || p)?.toString()
        )
        .filter((id): id is string => Boolean(id))
    );

    let achievedQty = 0;
    for (const ord of orders) {
      const ordMs = new Date(ord.createdAt).getTime();
      if (ordMs < startMs || ordMs > endMs) continue;
      for (const item of ord.items) {
        const prodIdStr = item.product.toString();
        if (schemeProductIdSet.size > 0) {
          if (!schemeProductIdSet.has(prodIdStr)) continue;
        } else if (catId && productCategoryMap.get(prodIdStr) !== catId) {
          continue;
        }
        achievedQty += item.quantity;
      }
    }

    const remainingQty = Math.max(0, s.targetQty - achievedQty);
    const progressPct = Math.min(100, Math.round((achievedQty / s.targetQty) * 100));

    let statusLabel: RetailerSchemeView['statusLabel'] = 'ACTIVE';
    if (!s.isActive || now > endMs) {
      statusLabel = achievedQty >= s.targetQty ? 'COMPLETED' : 'EXPIRED';
    } else if (now < startMs) {
      statusLabel = 'UPCOMING';
    } else if (achievedQty >= s.targetQty) {
      statusLabel = 'COMPLETED';
    }

    const bucket: 'CURRENT' | 'HISTORY' =
      s.isActive && now <= endMs ? 'CURRENT' : 'HISTORY';

    const view: RetailerSchemeView = {
      _id: s._id.toString(),
      title: s.title,
      description: s.description,
      badge: s.badge,
      startDate: s.startDate,
      endDate: s.endDate,
      targetQty: s.targetQty,
      achievedQty,
      remainingQty,
      progressPct,
      rewardTitle: s.rewardTitle,
      rewardDescription: s.rewardDescription,
      applicableCategory: s.applicableCategory ?? null,
      applicableProducts: visibleProducts,
      isActive: s.isActive,
      bucket,
      statusLabel,
    };

    if (bucket === 'CURRENT') {
      currentSchemes.push(view);
    } else {
      schemeHistory.push(view);
    }
  }

  return { currentSchemes, schemeHistory };
}
