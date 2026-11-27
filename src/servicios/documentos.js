import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';

const fmtDinero = (v, moneda = '') => `${Number(v).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}${moneda ? ' ' + moneda : ''}`;
const fmtFecha = (d) => new Date(d).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

function aBuffer(doc) {
  return new Promise((resolve, reject) => {
    const partes = [];
    doc.on('data', (c) => partes.push(c));
    doc.on('end', () => resolve(Buffer.concat(partes)));
    doc.on('error', reject);
    doc.end();
  });
}

const COLOR = '#1f4e3d';

/** RF86: factura en PDF imprimible. */
export async function facturaPDF(f) {
  const doc = new PDFDocument({ size: 'A4', margin: 40, info: { Title: `Factura ${f.numero}`, Author: 'La Markesina' } });
  const L = 40, R = 555;

  doc.rect(0, 0, 595, 90).fill(COLOR);
  doc.fillColor('#fff').font('Helvetica-Bold').fontSize(22).text('LA MARKESINA', L, 28);
  doc.font('Helvetica').fontSize(10).text('MIPYME mayorista · La Habana, Cuba', L, 56);
  doc.font('Helvetica-Bold').fontSize(16).text('FACTURA', 380, 28, { width: 175, align: 'right' });
  doc.font('Helvetica').fontSize(11).text(f.numero, 380, 52, { width: 175, align: 'right' });

  doc.fillColor('#000').fontSize(10);
  let y = 110;
  doc.font('Helvetica-Bold').text('Cliente', L, y).text('Datos de la factura', 330, y);
  doc.font('Helvetica');
  doc.text(f.clienteNombre, L, y + 16).text(`Identificación: ${f.clienteIdent}`, L, y + 30);
  if (f.clienteDireccion) doc.text(`Dirección: ${f.clienteDireccion}`, L, y + 44, { width: 270 });
  doc.text(`Fecha de emisión: ${fmtFecha(f.fecha)}`, 330, y + 16)
    .text(`Pedido: ${f.pedido?.numero ?? ''}`, 330, y + 30)
    .text(`Moneda: ${f.moneda}   ·   Tipo de cambio: ${Number(f.tipoCambio).toFixed(2)} CUP/USD`, 330, y + 44)
    .text(`Gestor de ventas: ${f.gestorNombre ?? ''}`, 330, y + 58);

  y = 200;
  const cols = [{ t: 'Código', x: L, w: 70 }, { t: 'Descripción', x: 110, w: 190 }, { t: 'Cant.', x: 300, w: 40, a: 'right' }, { t: 'Precio', x: 345, w: 70, a: 'right' }, { t: 'Desc. %', x: 420, w: 45, a: 'right' }, { t: 'Subtotal', x: 470, w: 85, a: 'right' }];
  doc.rect(L, y, R - L, 20).fill(COLOR);
  doc.fillColor('#fff').font('Helvetica-Bold');
  cols.forEach((c) => doc.text(c.t, c.x + 3, y + 6, { width: c.w - 6, align: c.a || 'left' }));
  y += 24;
  doc.fillColor('#000').font('Helvetica');
  f.detalles.forEach((d, i) => {
    if (y > 730) { doc.addPage(); y = 50; }
    if (i % 2 === 0) doc.rect(L, y - 3, R - L, 18).fill('#f3f6f4').fillColor('#000');
    const vals = [d.codigo, d.descripcion, String(d.cantidad), fmtDinero(d.precioUnitario), Number(d.descuentoPct) ? `${Number(d.descuentoPct)}` : '-', fmtDinero(d.subtotal)];
    cols.forEach((c, k) => doc.text(vals[k], c.x + 3, y, { width: c.w - 6, align: c.a || 'left', lineBreak: false, ellipsis: true }));
    y += 18;
  });

  y += 12;
  doc.moveTo(330, y).lineTo(R, y).strokeColor('#999').stroke();
  y += 8;
  const linea = (t, v, neg) => { doc.font('Helvetica').text(t, 330, y, { width: 100 }).text(fmtDinero(v, f.moneda), 430, y, { width: 125, align: 'right' }); y += 16; };
  linea('Subtotal', f.subtotal);
  if (Number(f.descuento) > 0) linea('Descuento', f.descuento);
  doc.font('Helvetica-Bold').fontSize(12).text('TOTAL', 330, y, { width: 100 }).text(fmtDinero(f.total, f.moneda), 430, y, { width: 125, align: 'right' });
  y += 24;
  doc.fontSize(10).font('Helvetica');
  if (f.pagado !== undefined) {
    doc.text(`Pagado: ${fmtDinero(f.pagado, f.moneda)}`, 330, y, { width: 225, align: 'right' });
    doc.text(`Pendiente: ${fmtDinero(f.pendiente, f.moneda)}`, 330, y + 14, { width: 225, align: 'right' });
  }
  if (f.observaciones) doc.text(`Observaciones: ${f.observaciones}`, L, y, { width: 270 });

  if (f.estado === 'ANULADA') {
    doc.save().rotate(-30, { origin: [300, 420] }).fillColor('#c0392b').opacity(0.25).font('Helvetica-Bold').fontSize(90).text('ANULADA', 90, 380).restore();
  }
  doc.fillColor('#666').opacity(1).fontSize(8).text('Documento generado por el Portal de Gestión de Pedidos de La Markesina.', L, 800, { width: R - L, align: 'center' });
  return aBuffer(doc);
}

const valorCelda = (col, v) => (col.tipo === 'dinero' ? fmtDinero(v) : v ?? '');

/** RF109: exportación de reportes a PDF. */
export async function reportePDF(rep) {
  const ancho = rep.columnas.length > 6;
  const doc = new PDFDocument({ size: 'A4', layout: ancho ? 'landscape' : 'portrait', margin: 36 });
  const W = doc.page.width - 72;
  doc.fillColor(COLOR).font('Helvetica-Bold').fontSize(16).text(rep.titulo);
  doc.fillColor('#555').font('Helvetica').fontSize(9).text(`La Markesina · Generado el ${fmtFecha(new Date())}${rep.subtitulo ? ' · ' + rep.subtitulo : ''}`);
  doc.moveDown(0.8);
  const cw = W / rep.columnas.length;
  let y = doc.y;
  const cabecera = () => {
    doc.rect(36, y, W, 18).fill(COLOR);
    doc.fillColor('#fff').font('Helvetica-Bold').fontSize(8);
    rep.columnas.forEach((c, i) => doc.text(c.titulo, 36 + i * cw + 3, y + 5, { width: cw - 6, align: c.tipo ? 'right' : 'left', lineBreak: false, ellipsis: true }));
    y += 22;
    doc.fillColor('#000').font('Helvetica').fontSize(8);
  };
  cabecera();
  rep.filas.forEach((f, r) => {
    if (y > doc.page.height - 70) { doc.addPage(); y = 36; cabecera(); }
    if (r % 2 === 0) doc.rect(36, y - 2, W, 14).fill('#f3f6f4').fillColor('#000');
    rep.columnas.forEach((c, i) => doc.text(String(valorCelda(c, f[c.clave])), 36 + i * cw + 3, y, { width: cw - 6, align: c.tipo ? 'right' : 'left', lineBreak: false, ellipsis: true }));
    y += 14;
  });
  if (!rep.filas.length) doc.text('Sin resultados para los filtros indicados.', 36, y);
  y += 10;
  doc.font('Helvetica-Bold').fontSize(9);
  for (const t of rep.totales || []) { if (y > doc.page.height - 50) { doc.addPage(); y = 36; } doc.text(`${t.etiqueta}: ${fmtDinero(t.valor)}`, 36, y, { width: W, align: 'right' }); y += 14; }
  return aBuffer(doc);
}

/** RF109: exportación de reportes a Excel. */
export async function reporteExcel(rep) {
  const wb = new ExcelJS.Workbook();
  wb.creator = 'La Markesina';
  const ws = wb.addWorksheet(rep.titulo.slice(0, 31));
  ws.addRow([rep.titulo]).font = { bold: true, size: 14 };
  ws.addRow([`Generado el ${fmtFecha(new Date())}${rep.subtitulo ? ' · ' + rep.subtitulo : ''}`]);
  ws.addRow([]);
  const cab = ws.addRow(rep.columnas.map((c) => c.titulo));
  cab.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  cab.eachCell((c) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F4E3D' } }; });
  rep.filas.forEach((f) => ws.addRow(rep.columnas.map((c) => f[c.clave] ?? '')));
  rep.columnas.forEach((c, i) => {
    const col = ws.getColumn(i + 1);
    col.width = Math.max(12, c.titulo.length + 4, ...rep.filas.slice(0, 50).map((f) => String(f[c.clave] ?? '').length + 2));
    if (c.tipo === 'dinero') col.numFmt = '#,##0.00';
  });
  if ((rep.totales || []).length) {
    ws.addRow([]);
    for (const t of rep.totales) { const r = ws.addRow([t.etiqueta, t.valor]); r.font = { bold: true }; r.getCell(2).numFmt = '#,##0.00'; }
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
