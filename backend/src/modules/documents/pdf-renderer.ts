import { createRequire } from 'node:module';
import PDFDocument from 'pdfkit';
import type { BusinessSnapshot } from '../settings/settings.service.js';
import type { CustomerSnapshot } from '../shared/snapshots.js';

/**
 * Generador de PDF común para todos los documentos (cotización, nota de venta,
 * comprobante de pago, orden de servicio y constancia de garantía).
 * Cada documento solo describe su contenido; el diseño vive aquí.
 */

export interface PdfLine {
  description: string;
  detail?: string | null;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  total: string;
}

export interface PdfDocumentData {
  title: string;
  folio: string;
  date: string;
  /** Leyenda destacada (p. ej. "CANCELADA", "BORRADOR"). */
  stamp?: string | null;
  meta?: [string, string][];
  business: BusinessSnapshot;
  logo?: Buffer | null;
  customer?: CustomerSnapshot | null;
  lines?: PdfLine[];
  totals?: { label: string; value: string; strong?: boolean }[];
  sections?: { title: string; body: string | null | undefined }[];
  signatures?: string[];
  disclaimer?: string;
  footer?: string | null;
}

const C = {
  brand: '#15803d',
  dark: '#0f2a1d',
  text: '#1f2937',
  muted: '#6b7280',
  line: '#d1d5db',
  zebra: '#f3f7f4',
  danger: '#b91c1c',
};

const MARGIN = 40;

/**
 * Fuente Unicode incrustada (DejaVu Sans, licencia libre). Las 14 fuentes estándar de PDF
 * solo cubren Latin-1, por lo que símbolos como ≥, ℃ o → saldrían corruptos.
 */
const require = createRequire(import.meta.url);
const FONT_FILES = {
  regular: require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans.ttf'),
  bold: require.resolve('dejavu-fonts-ttf/ttf/DejaVuSans-Bold.ttf'),
};
const FONT = 'Body';
const FONT_BOLD = 'Bold';

export function renderPdf(data: PdfDocumentData): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: { top: MARGIN, bottom: MARGIN + 20, left: MARGIN, right: MARGIN },
      bufferPages: true,
      info: { Title: `${data.title} ${data.folio}`, Author: data.business.businessName },
    });
    doc.registerFont(FONT, FONT_FILES.regular);
    doc.registerFont(FONT_BOLD, FONT_FILES.bold);
    doc.font(FONT);
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    try {
      drawHeader(doc, data);
      if (data.customer) drawCustomer(doc, data.customer);
      if (data.lines?.length) drawLines(doc, data.lines);
      if (data.totals?.length) drawTotals(doc, data.totals);
      for (const s of data.sections ?? []) if (s.body) drawSection(doc, s.title, s.body);
      if (data.signatures?.length) drawSignatures(doc, data.signatures);
      drawFooters(doc, data);
      doc.end();
    } catch (err) {
      reject(err instanceof Error ? err : new Error(String(err)));
    }
  });
}

const contentWidth = (doc: PDFKit.PDFDocument) =>
  doc.page.width - doc.page.margins.left - doc.page.margins.right;

const bottomLimit = (doc: PDFKit.PDFDocument) => doc.page.height - doc.page.margins.bottom;

function ensureSpace(doc: PDFKit.PDFDocument, height: number) {
  if (doc.y + height > bottomLimit(doc)) doc.addPage();
}

function drawHeader(doc: PDFKit.PDFDocument, data: PdfDocumentData) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  const top = doc.y;
  let textX = left;

  if (data.logo) {
    try {
      doc.image(data.logo, left, top, { fit: [80, 60] });
      textX = left + 92;
    } catch {
      // Si la imagen no es compatible con PDFKit (p. ej. WEBP), se omite el logo.
    }
  }

  const b = data.business;
  doc
    .fillColor(C.dark)
    .font(FONT_BOLD)
    .fontSize(16)
    .text(b.businessName, textX, top, {
      width: width * 0.55 - (textX - left),
    });
  doc.font(FONT).fontSize(8.5).fillColor(C.muted);
  const businessLines = [
    b.legalName,
    b.taxId && `RFC: ${b.taxId}`,
    b.address,
    [b.phone && `Tel. ${b.phone}`, b.email].filter(Boolean).join('  ·  '),
    b.website,
  ].filter(Boolean) as string[];
  for (const line of businessLines) doc.text(line, { width: width * 0.55 - (textX - left) });
  const leftBottom = Math.max(doc.y, top + 60);

  // Bloque derecho: título y folio
  const boxW = width * 0.4;
  const boxX = left + width - boxW;
  doc.roundedRect(boxX, top, boxW, 64, 6).fill(C.dark);
  doc.fillColor('#ffffff').font(FONT_BOLD).fontSize(13);
  doc.text(data.title, boxX + 10, top + 9, { width: boxW - 20, align: 'right' });
  doc
    .font(FONT)
    .fontSize(10)
    .text(`Folio: ${data.folio}`, { width: boxW - 20, align: 'right' });
  doc.fontSize(9).text(`Fecha: ${data.date}`, { width: boxW - 20, align: 'right' });

  let rightBottom = top + 70;
  if (data.stamp) {
    doc.fillColor(C.danger).font(FONT_BOLD).fontSize(11);
    doc.text(data.stamp, boxX, rightBottom, { width: boxW, align: 'right' });
    rightBottom = doc.y + 2;
  }
  if (data.meta?.length) {
    // Dos columnas: etiqueta a la izquierda, valor a la derecha (sin "continued", que se encima).
    const labelW = boxW * 0.4;
    const valueW = boxW - labelW;
    doc.fontSize(8.5).fillColor(C.text);
    for (const [label, value] of data.meta) {
      doc.font(FONT);
      const h = Math.max(doc.heightOfString(value, { width: valueW }), 10);
      doc.font(FONT_BOLD).text(label, boxX + 10, rightBottom, { width: labelW - 10 });
      doc
        .font(FONT)
        .text(value, boxX + labelW, rightBottom, { width: valueW - 10, align: 'right' });
      rightBottom += h + 2;
    }
  }

  doc.y = Math.max(leftBottom, rightBottom) + 10;
  doc
    .moveTo(left, doc.y)
    .lineTo(left + width, doc.y)
    .lineWidth(2)
    .strokeColor(C.brand)
    .stroke();
  doc.y += 10;
  doc.x = left;
}

function drawCustomer(doc: PDFKit.PDFDocument, c: CustomerSnapshot) {
  const left = doc.page.margins.left;
  doc.font(FONT_BOLD).fontSize(9).fillColor(C.brand).text('CLIENTE', left, doc.y);
  doc.font(FONT_BOLD).fontSize(11).fillColor(C.text).text(c.name);
  doc.font(FONT).fontSize(9).fillColor(C.text);
  const contact = [c.phone && `Tel. ${c.phone}`, c.email].filter(Boolean).join('  ·  ');
  if (contact) doc.text(contact);
  if (c.address) doc.text(c.address);
  if (c.locationReferences) doc.fillColor(C.muted).text(`Referencias: ${c.locationReferences}`);
  doc.moveDown(0.8);
}

const COLS = [
  { key: 'description', label: 'Concepto', ratio: 0.43, align: 'left' },
  { key: 'quantity', label: 'Cant.', ratio: 0.1, align: 'right' },
  { key: 'unitPrice', label: 'P. unitario', ratio: 0.16, align: 'right' },
  { key: 'discount', label: 'Desc.', ratio: 0.13, align: 'right' },
  { key: 'total', label: 'Importe', ratio: 0.18, align: 'right' },
] as const;

function drawTableHeader(doc: PDFKit.PDFDocument) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  const y = doc.y;
  doc.rect(left, y, width, 18).fill(C.brand);
  doc.font(FONT_BOLD).fontSize(8.5).fillColor('#ffffff');
  let x = left;
  for (const col of COLS) {
    const w = width * col.ratio;
    doc.text(col.label, x + 4, y + 5, { width: w - 8, align: col.align });
    x += w;
  }
  doc.y = y + 18;
}

function drawLines(doc: PDFKit.PDFDocument, lines: PdfLine[]) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  ensureSpace(doc, 40);
  drawTableHeader(doc);

  lines.forEach((line, i) => {
    const descW = width * COLS[0].ratio - 8;
    doc.font(FONT).fontSize(8.5);
    const descH = doc.heightOfString(line.description, { width: descW });
    const detailH = line.detail
      ? doc.fontSize(7.5).heightOfString(line.detail, { width: descW }) + 1
      : 0;
    const rowH = Math.max(descH + detailH, 10) + 8;

    if (doc.y + rowH > bottomLimit(doc)) {
      doc.addPage();
      drawTableHeader(doc);
    }
    const y = doc.y;
    if (i % 2 === 1) doc.rect(left, y, width, rowH).fill(C.zebra);

    let x = left;
    for (const col of COLS) {
      const w = width * col.ratio;
      doc.font(FONT).fontSize(8.5).fillColor(C.text);
      if (col.key === 'description') {
        doc.text(line.description, x + 4, y + 4, { width: w - 8 });
        if (line.detail)
          doc
            .fontSize(7.5)
            .fillColor(C.muted)
            .text(line.detail, { width: w - 8 });
      } else {
        const value = col.key === 'quantity' ? `${line.quantity} ${line.unit}` : line[col.key];
        doc.text(value, x + 4, y + 4, { width: w - 8, align: col.align });
      }
      x += w;
    }
    doc.y = y + rowH;
  });
  doc
    .moveTo(left, doc.y)
    .lineTo(left + width, doc.y)
    .lineWidth(0.5)
    .strokeColor(C.line)
    .stroke();
  doc.y += 6;
}

function drawTotals(
  doc: PDFKit.PDFDocument,
  totals: { label: string; value: string; strong?: boolean }[],
) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  const boxW = width * 0.42;
  const x = left + width - boxW;
  ensureSpace(doc, totals.length * 16 + 10);

  for (const t of totals) {
    const y = doc.y;
    if (t.strong) {
      doc.rect(x, y - 2, boxW, 18).fill(C.dark);
      doc.fillColor('#ffffff').font(FONT_BOLD).fontSize(10.5);
    } else {
      doc.fillColor(C.text).font(FONT).fontSize(9);
    }
    doc.text(t.label, x + 6, y + 2, { width: boxW * 0.5 - 6 });
    doc.text(t.value, x + boxW * 0.5, y + 2, { width: boxW * 0.5 - 6, align: 'right' });
    doc.y = y + (t.strong ? 20 : 15);
  }
  doc.x = left;
  doc.moveDown(0.6);
}

function drawSection(doc: PDFKit.PDFDocument, title: string, body: string) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  doc.font(FONT).fontSize(8.5);
  const h = doc.heightOfString(body, { width });
  ensureSpace(doc, Math.min(h, 120) + 20);
  doc.font(FONT_BOLD).fontSize(9).fillColor(C.brand).text(title.toUpperCase(), left, doc.y);
  doc.font(FONT).fontSize(8.5).fillColor(C.text).text(body, { width });
  doc.moveDown(0.7);
}

function drawSignatures(doc: PDFKit.PDFDocument, labels: string[]) {
  const left = doc.page.margins.left;
  const width = contentWidth(doc);
  ensureSpace(doc, 70);
  doc.y += 40;
  const slot = width / labels.length;
  const y = doc.y;
  labels.forEach((label, i) => {
    const x = left + slot * i + 20;
    doc
      .moveTo(x, y)
      .lineTo(x + slot - 40, y)
      .lineWidth(0.7)
      .strokeColor(C.text)
      .stroke();
    doc.font(FONT).fontSize(8.5).fillColor(C.muted);
    doc.text(label, x, y + 4, { width: slot - 40, align: 'center' });
  });
  doc.x = left;
  doc.y = y + 24;
}

function drawFooters(doc: PDFKit.PDFDocument, data: PdfDocumentData) {
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    const left = doc.page.margins.left;
    const width = contentWidth(doc);
    const originalBottom = doc.page.margins.bottom;
    doc.page.margins.bottom = 0; // permite escribir en el margen sin crear páginas nuevas
    const y = doc.page.height - MARGIN - 8;
    doc.font(FONT).fontSize(7).fillColor(C.muted);
    const footer = [data.disclaimer, data.footer].filter(Boolean).join('  ·  ');
    if (footer) doc.text(footer, left, y - 10, { width: width - 70, lineBreak: true, height: 20 });
    doc.text(`Página ${i + 1} de ${range.count}`, left + width - 70, y, {
      width: 70,
      align: 'right',
    });
    doc.page.margins.bottom = originalBottom;
  }
}
