import { IProduct } from '../models/Product';
import { IOrder } from '../models/Order';

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
}

function finalizePdfPages(pages: string[]): Buffer {
  const objects: string[] = [];
  const pageObjIds: number[] = [];
  const fontObjId = 3;
  const boldFontObjId = 4;
  let nextId = 5;

  for (const content of pages) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);
    objects[contentId] = `<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}\nendstream`;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontObjId} 0 R /F2 ${boldFontObjId} 0 R >> >> /Contents ${contentId} 0 R >>`;
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;
  objects[fontObjId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  objects[boldFontObjId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>';

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];

  for (let id = 1; id < objects.length; id++) {
    offsets[id] = Buffer.byteLength(pdf, 'utf8');
    pdf += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) {
    pdf += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;

  return Buffer.from(pdf, 'utf8');
}

/**
 * Generates a valid, self-contained binary PDF catalog listing active ANMOL MOBILE wholesale SKUs.
 */
export function buildWholesaleCatalogPdf(
  products: Array<
    Pick<
      IProduct,
      'name' | 'sku' | 'brand' | 'wholesalePrice' | 'mrp' | 'stock' | 'minOrderQty' | 'unit'
    > & { category?: { name?: string } | unknown }
  >
): Buffer {
  const rowsPerPage = 32;
  const pages: string[] = [];

  for (let i = 0; i < Math.max(1, products.length); i += rowsPerPage) {
    const slice = products.slice(i, i + rowsPerPage);
    const pageNum = Math.floor(i / rowsPerPage) + 1;
    const cmds: string[] = [];

    // Navy Header Banner
    cmds.push('0.043 0.122 0.227 rg 30 760 535 55 re f');
    cmds.push('1 0.42 0.102 rg 30 755 535 5 re f');
    cmds.push('BT /F1 18 Tf 1 1 1 rg 45 792 Td (ANMOL MOBILE - WHOLESALE PRICE LIST) Tj ET');
    cmds.push(
      `BT /F1 9 Tf 0.9 0.9 0.9 rg 45 774 Td (Authorized B2B Mobile Accessories Catalog | Generated: ${escapePdfText(
        new Date().toISOString().slice(0, 10)
      )} | Page ${pageNum}) Tj ET`
    );

    // Table Header
    cmds.push('0.94 0.96 0.98 rg 30 725 535 20 re f');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 36 731 Td (SKU) Tj ET');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 125 731 Td (PRODUCT NAME) Tj ET');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 355 731 Td (WHOLESALE) Tj ET');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 425 731 Td (MRP) Tj ET');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 475 731 Td (MOQ) Tj ET');
    cmds.push('BT /F1 9 Tf 0.043 0.122 0.227 rg 520 731 Td (STOCK) Tj ET');

    let y = 706;
    if (slice.length === 0) {
      cmds.push('BT /F1 10 Tf 0.4 0.4 0.4 rg 36 700 Td (No active wholesale products available.) Tj ET');
    } else {
      for (const p of slice) {
        const sku = escapePdfText(p.sku.slice(0, 15));
        const name = escapePdfText(p.name.slice(0, 42));
        const rate = `Rs.${p.wholesalePrice}`;
        const mrp = `Rs.${p.mrp}`;
        const moq = `${p.minOrderQty} ${escapePdfText(p.unit)}`;
        const stock = String(p.stock);

        cmds.push(`BT /F1 8.5 Tf 0.1 0.1 0.1 rg 36 ${y} Td (${sku}) Tj ET`);
        cmds.push(`BT /F1 8.5 Tf 0.1 0.1 0.1 rg 125 ${y} Td (${name}) Tj ET`);
        cmds.push(`BT /F1 8.5 Tf 0.85 0.32 0.04 rg 355 ${y} Td (${rate}) Tj ET`);
        cmds.push(`BT /F1 8.5 Tf 0.35 0.35 0.35 rg 425 ${y} Td (${mrp}) Tj ET`);
        cmds.push(`BT /F1 8.5 Tf 0.1 0.1 0.1 rg 475 ${y} Td (${moq}) Tj ET`);
        cmds.push(`BT /F1 8.5 Tf 0.08 0.5 0.22 rg 520 ${y} Td (${stock}) Tj ET`);
        y -= 20;
      }
    }

    pages.push(cmds.join('\n'));
  }

  return finalizePdfPages(pages);
}

/**
 * Generates an ANMOL MOBILE branded Wholesale Order + Retailer Order History PDF.
 */
export function buildOrderHistoryPdf(params: {
  order: IOrder;
  retailer?: { shopName?: string; ownerName?: string; mobile?: string; city?: string; state?: string } | null;
  recentOrders: Array<
    Pick<IOrder, 'orderNumber' | 'totalAmount' | 'orderStatus' | 'paymentMethod' | 'paymentStatus' | 'createdAt' | 'items'>
  >;
  totalOrderCount: number;
  adminWhatsappDisplay: string;
}): Buffer {
  const { order, retailer, recentOrders, totalOrderCount, adminWhatsappDisplay } = params;
  const pages: string[] = [];

  const drawHeader = (pageNum: number): string[] => {
    const cmds: string[] = [];
    // Top Navy + Orange Banner with ANMOL MOBILE prominently on top
    cmds.push('0.043 0.122 0.227 rg 30 754 535 64 re f');
    cmds.push('1 0.341 0.133 rg 30 749 535 5 re f');
    cmds.push('BT /F2 22 Tf 1 1 1 rg 45 790 Td (ANMOL MOBILE) Tj ET');
    cmds.push(
      `BT /F1 9.5 Tf 0.92 0.94 0.98 rg 45 771 Td (B2B WHOLESALE ORDER & ORDER HISTORY | Admin WhatsApp: ${escapePdfText(
        adminWhatsappDisplay
      )}) Tj ET`
    );
    cmds.push(
      `BT /F1 8.5 Tf 0.85 0.89 0.95 rg 445 790 Td (Order #${escapePdfText(order.orderNumber)}) Tj ET`
    );
    cmds.push(`BT /F1 8.5 Tf 0.85 0.89 0.95 rg 505 771 Td (Page ${pageNum}) Tj ET`);
    return cmds;
  };

  // Page 1: Retailer Summary + Current Order Items + Start of Order History
  const cmds1 = drawHeader(1);

  const shopName = retailer?.shopName || order.deliveryAddress.recipientName || 'Retailer';
  const ownerName = retailer?.ownerName || order.deliveryAddress.recipientName || '';
  const mobile = retailer?.mobile || order.deliveryAddress.phone || '';
  const orderDate = new Date(order.createdAt).toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const addr = `${order.deliveryAddress.line1}, ${order.deliveryAddress.city}, ${order.deliveryAddress.state} - ${order.deliveryAddress.pincode}`;

  // Retailer & Order Meta Card
  cmds1.push('0.96 0.97 0.99 rg 30 662 535 76 re f');
  cmds1.push(`BT /F2 11 Tf 0.043 0.122 0.227 rg 42 720 Td (Retailer: ${escapePdfText(shopName.slice(0, 46))}) Tj ET`);
  cmds1.push(
    `BT /F1 9 Tf 0.25 0.3 0.38 rg 42 704 Td (Owner: ${escapePdfText(ownerName.slice(0, 28))} | Mobile: ${escapePdfText(
      mobile
    )}) Tj ET`
  );
  cmds1.push(`BT /F1 8.5 Tf 0.25 0.3 0.38 rg 42 688 Td (Delivery: ${escapePdfText(addr.slice(0, 82))}) Tj ET`);
  cmds1.push(
    `BT /F1 8.5 Tf 0.25 0.3 0.38 rg 42 673 Td (Placed: ${escapePdfText(orderDate)} | Payment: ${escapePdfText(
      `${order.paymentMethod} (${order.paymentStatus})`
    )} | Status: ${escapePdfText(order.orderStatus)}) Tj ET`
  );

  // Ordered Items Section
  cmds1.push('BT /F2 11 Tf 0.043 0.122 0.227 rg 30 638 Td (CURRENT ORDER ITEMS) Tj ET');
  cmds1.push('0.92 0.94 0.97 rg 30 614 535 18 re f');
  cmds1.push('BT /F2 8.5 Tf 0.043 0.122 0.227 rg 36 620 Td (SKU) Tj ET');
  cmds1.push('BT /F2 8.5 Tf 0.043 0.122 0.227 rg 120 620 Td (PRODUCT NAME) Tj ET');
  cmds1.push('BT /F2 8.5 Tf 0.043 0.122 0.227 rg 360 620 Td (QTY) Tj ET');
  cmds1.push('BT /F2 8.5 Tf 0.043 0.122 0.227 rg 415 620 Td (RATE) Tj ET');
  cmds1.push('BT /F2 8.5 Tf 0.043 0.122 0.227 rg 490 620 Td (TOTAL) Tj ET');

  let y = 596;
  let currentCmds = cmds1;
  let pageNum = 1;

  for (const item of order.items) {
    if (y < 140) {
      pages.push(currentCmds.join('\n'));
      pageNum++;
      currentCmds = drawHeader(pageNum);
      y = 720;
    }
    currentCmds.push(`BT /F1 8.5 Tf 0.15 0.15 0.15 rg 36 ${y} Td (${escapePdfText(item.sku.slice(0, 14))}) Tj ET`);
    currentCmds.push(`BT /F1 8.5 Tf 0.1 0.1 0.1 rg 120 ${y} Td (${escapePdfText(item.name.slice(0, 44))}) Tj ET`);
    currentCmds.push(`BT /F1 8.5 Tf 0.1 0.1 0.1 rg 360 ${y} Td (${item.quantity}) Tj ET`);
    currentCmds.push(`BT /F1 8.5 Tf 0.2 0.2 0.2 rg 415 ${y} Td (Rs.${item.unitPrice.toLocaleString('en-IN')}) Tj ET`);
    currentCmds.push(
      `BT /F2 8.5 Tf 0.043 0.122 0.227 rg 490 ${y} Td (Rs.${item.lineSubtotal.toLocaleString('en-IN')}) Tj ET`
    );
    y -= 18;
  }

  // Totals Box
  if (y < 180) {
    pages.push(currentCmds.join('\n'));
    pageNum++;
    currentCmds = drawHeader(pageNum);
    y = 720;
  }
  y -= 8;
  currentCmds.push(`0.96 0.97 0.99 rg 330 ${y - 44} 235 56 re f`);
  currentCmds.push(
    `BT /F1 9 Tf 0.25 0.3 0.38 rg 342 ${y - 4} Td (Items Subtotal:) Tj ET`
  );
  currentCmds.push(
    `BT /F1 9 Tf 0.1 0.1 0.1 rg 480 ${y - 4} Td (Rs.${order.subtotal.toLocaleString('en-IN')}) Tj ET`
  );
  currentCmds.push(`BT /F1 9 Tf 0.25 0.3 0.38 rg 342 ${y - 20} Td (Freight / Shipping:) Tj ET`);
  currentCmds.push(
    `BT /F1 9 Tf 0.1 0.1 0.1 rg 480 ${y - 20} Td (${order.shippingFee === 0 ? 'FREE' : `Rs.${order.shippingFee.toLocaleString('en-IN')}`}) Tj ET`
  );
  currentCmds.push(`BT /F2 10.5 Tf 1 0.341 0.133 rg 342 ${y - 38} Td (GRAND TOTAL:) Tj ET`);
  currentCmds.push(
    `BT /F2 10.5 Tf 0.043 0.122 0.227 rg 480 ${y - 38} Td (Rs.${order.totalAmount.toLocaleString('en-IN')}) Tj ET`
  );
  y -= 72;

  // Retailer Order History Section
  if (y < 140) {
    pages.push(currentCmds.join('\n'));
    pageNum++;
    currentCmds = drawHeader(pageNum);
    y = 720;
  }

  currentCmds.push(
    `BT /F2 11 Tf 0.043 0.122 0.227 rg 30 ${y} Td (RETAILER ORDER HISTORY \\(Total Orders: ${totalOrderCount}\\)) Tj ET`
  );
  y -= 20;
  currentCmds.push(`0.92 0.94 0.97 rg 30 ${y - 4} 535 18 re f`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 36 ${y + 2} Td (ORDER NUMBER) Tj ET`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 175 ${y + 2} Td (DATE) Tj ET`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 275 ${y + 2} Td (ITEMS) Tj ET`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 335 ${y + 2} Td (PAYMENT) Tj ET`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 425 ${y + 2} Td (STATUS) Tj ET`);
  currentCmds.push(`BT /F2 8.5 Tf 0.043 0.122 0.227 rg 495 ${y + 2} Td (AMOUNT) Tj ET`);
  y -= 20;

  const historyList = recentOrders.length > 0 ? recentOrders : [order];
  for (const h of historyList) {
    if (y < 70) {
      pages.push(currentCmds.join('\n'));
      pageNum++;
      currentCmds = drawHeader(pageNum);
      y = 720;
    }
    const d = new Date(h.createdAt).toLocaleDateString('en-IN');
    currentCmds.push(
      `BT /F1 8.5 Tf 0.1 0.1 0.1 rg 36 ${y} Td (#${escapePdfText(h.orderNumber)}) Tj ET`
    );
    currentCmds.push(`BT /F1 8.5 Tf 0.25 0.3 0.38 rg 175 ${y} Td (${escapePdfText(d)}) Tj ET`);
    currentCmds.push(`BT /F1 8.5 Tf 0.25 0.3 0.38 rg 275 ${y} Td (${h.items?.length || 1} SKUs) Tj ET`);
    currentCmds.push(
      `BT /F1 8.5 Tf 0.25 0.3 0.38 rg 335 ${y} Td (${escapePdfText(h.paymentMethod)}) Tj ET`
    );
    currentCmds.push(
      `BT /F1 8.5 Tf 0.043 0.122 0.227 rg 425 ${y} Td (${escapePdfText(h.orderStatus)}) Tj ET`
    );
    currentCmds.push(
      `BT /F2 8.5 Tf 0.1 0.1 0.1 rg 495 ${y} Td (Rs.${h.totalAmount.toLocaleString('en-IN')}) Tj ET`
    );
    y -= 17;
  }

  currentCmds.push(
    `BT /F1 8 Tf 0.45 0.5 0.58 rg 30 34 Td (ANMOL MOBILE B2B Wholesale | Official Order History Receipt | Admin Contact: ${escapePdfText(
      adminWhatsappDisplay
    )}) Tj ET`
  );
  pages.push(currentCmds.join('\n'));

  return finalizePdfPages(pages);
}
