import { Product } from '../types';
import { ProductSyncEvent } from '../context/SocketContext';

export function applyProductSyncToList(
  list: Product[],
  event: ProductSyncEvent,
  options?: { prependIfNew?: boolean; onlyFeatured?: boolean }
): Product[] {
  if (event.type === 'cleared') {
    return [];
  }
  if (event.type === 'deleted') {
    return list.filter((p) => p._id !== event.productId);
  }

  const incoming = event.product;
  if (incoming.isActive === false) {
    return list.filter((p) => p._id !== incoming._id);
  }

  if (options?.onlyFeatured && !incoming.isFeatured) {
    return list.filter((p) => p._id !== incoming._id);
  }

  const exists = list.some((p) => p._id === incoming._id);
  if (exists) {
    return list.map((p) => (p._id === incoming._id ? incoming : p));
  }

  return options?.prependIfNew ? [incoming, ...list] : list;
}
