import { IProduct } from '../models/Product';

function escapePdfText(text: string): string {
  return text
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\\/g, '\\\\')
    .replace(/\(/g, '\\(')
    .replace(/\)/g, '\\)');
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

  // Build PDF object graph
  const objects: string[] = [];
  const pageObjIds: number[] = [];
  const fontObjId = 3;
  let nextId = 4;

  for (const content of pages) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageObjIds.push(pageId);
    objects[contentId] = `<< /Length ${Buffer.byteLength(content, 'utf8')} >>\nstream\n${content}\nendstream`;
    objects[pageId] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 ${fontObjId} 0 R >> >> /Contents ${contentId} 0 R >>`;
  }

  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageObjIds.length} >>`;
  objects[fontObjId] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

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
