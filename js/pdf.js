// Geração de PDF no próprio aparelho (jsPDF), sem serviço externo.
import { quoteTotals, itemTotal, UNITS } from './calc.js';
import { money, num, dateBR, addDays, slug, formatPhone } from './format.js';
import { drawLockupPDF, brandParts } from './brand.js';

const NAVY = [11, 27, 51];
const NAVY2 = [19, 42, 80];
const GOLD = [200, 160, 78];
const GOLD_HI = [236, 208, 138];
const INK = [15, 29, 54];
const GRAY = [92, 106, 130];
const LIGHT = [244, 246, 250];
const LINE = [222, 227, 236];
const CREAM = [251, 246, 234];
const W = 210, H = 297, M = 14;
const BOTTOM = H - 20;

// O PDF usa a fonte Helvetica padrão (codificação WinAnsi): troca caracteres fora dela.
const safe = s => String(s ?? '').replace(/[−–—]/g, '-').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/ /g, ' ').replace(/[^\x09\x0a\x0d\x20-\x7e -ÿ•²ºª]/g, '');

let logoCache = { key: null, data: null };
async function logoData(settings) {
  const key = settings.logo || 'default';
  if (logoCache.key === key) return logoCache.data;
  const src = settings.logo || 'assets/logo-512.png';
  const img = await new Promise((resolve, reject) => {
    const i = new Image();
    i.onload = () => resolve(i);
    i.onerror = () => reject(new Error('Não foi possível carregar o logo.'));
    i.src = src;
  });
  const size = 360;
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const ctx = c.getContext('2d');
  const r = Math.min(size / img.width, size / img.height);
  const w = img.width * r, h = img.height * r;
  ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
  const data = c.toDataURL('image/png');
  logoCache = { key, data };
  return data;
}

function jsPDFCtor() {
  const ctor = window.jspdf?.jsPDF;
  if (!ctor) throw new Error('Biblioteca de PDF não carregou. Abra o app com internet uma vez para baixar os arquivos.');
  return ctor;
}

/** Faixas diagonais azul e dourada nos cantos (identidade da marca). */
function cornerAccents(doc, top = true) {
  const tri = (pts, color) => {
    doc.setFillColor(...color);
    doc.lines(pts.slice(1).map((p, i) => [p[0] - pts[i][0], p[1] - pts[i][1]]), pts[0][0], pts[0][1], [1, 1], 'F', true);
  };
  if (top) {
    tri([[0, 0], [52, 0], [0, 24]], NAVY);
    tri([[52, 0], [60, 0], [0, 28], [0, 24]], GOLD);
    tri([[W, 0], [W - 52, 0], [W, 24]], NAVY);
    tri([[W - 52, 0], [W - 60, 0], [W, 28], [W, 24]], GOLD);
  }
}

/** Cabeçalho da primeira página: fundo branco, logo com o nome ao centro. Retorna o y do conteúdo. */
function header(doc, s, logo, right) {
  cornerAccents(doc, true);
  const { name, sub } = brandParts(s.companyName);
  const hgt = drawLockupPDF(doc, W / 2, 5, { name: safe(name), sub: safe(sub), scale: 0.95 });
  let y = 5 + hgt + 6.5;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(...GOLD);
  doc.text(safe(s.slogan), W / 2, y, { align: 'center' });
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...GRAY);
  const contact = [s.cnpj ? `CNPJ ${s.cnpj}` : '', s.whatsapp ? `WhatsApp ${s.whatsapp}` : '', s.region].filter(Boolean).join('   •   ');
  const lines = doc.splitTextToSize(safe(contact), W - 2 * M);
  doc.text(lines, W / 2, y, { align: 'center' });
  y += lines.length * 3.6 + 4;
  if (right) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(...NAVY);
    doc.text(safe(right.title), W / 2, y + 2, { align: 'center' });
    y += 7.5;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...GRAY);
    doc.text(safe([right.number, ...(right.lines || [])].filter(Boolean).join('   •   ')), W / 2, y, { align: 'center' });
    y += 3;
  }
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(M, y + 1.5, W - M, y + 1.5);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(1);
  doc.line(W / 2 - 16, y + 1.5, W / 2 + 16, y + 1.5);
  return y + 9;
}

function slimHeader(doc, s, logo, label) {
  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 15, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(0, 15, W, 0.8, 'F');
  if (logo) doc.addImage(logo, 'PNG', M, 2.2, 10.6, 10.6);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(255, 255, 255);
  doc.text(safe(s.companyName), M + 14, 9.4);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(...GOLD_HI);
  doc.text(safe(label), W - M, 9.4, { align: 'right' });
}

function footers(doc, s, logo, label) {
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    if (i > 1) slimHeader(doc, s, logo, label);
    doc.setFillColor(...NAVY);
    doc.rect(0, H - 13, W, 13, 'F');
    // diagonal dourada no canto
    doc.setFillColor(...GOLD);
    doc.lines([[-34, 13], [-6, 0], [34, -13]], W - 6, H - 13, [1, 1], 'F', true);
    // ícone do WhatsApp
    doc.setFillColor(37, 211, 102);
    doc.circle(M + 2.6, H - 6.5, 2.6, 'F');
    doc.setDrawColor(255, 255, 255);
    doc.setLineWidth(0.45);
    doc.circle(M + 2.6, H - 6.5, 1.5, 'S');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(safe(s.whatsapp || s.phone || ''), M + 7, H - 5.4);
    const wTel = doc.getTextWidth(safe(s.whatsapp || s.phone || ''));
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.2);
    doc.setTextColor(205, 213, 228);
    const region = s.region ? `|   ${s.region.split(',')[0]}` : '';
    doc.text(safe(region), M + 10 + wTel, H - 5.4);
    doc.setTextColor(...GOLD_HI);
    doc.text(`${i}/${total}`, W - 46, H - 5.4, { align: 'right' });
  }
}

function sectionTitle(doc, text, y) {
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...NAVY);
  doc.text(safe(text.toUpperCase()), M, y);
  doc.setDrawColor(...LINE);
  doc.setLineWidth(0.3);
  doc.line(M, y + 2, W - M, y + 2);
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.9);
  doc.line(M, y + 2, M + 16, y + 2);
  return y + 7.5;
}

function makeCtx(doc) {
  const ctx = {
    y: 0,
    ensure(h) { if (ctx.y + h > BOTTOM) { doc.addPage(); ctx.y = 24; } },
  };
  return ctx;
}

function labelValueTable(doc, ctx, rows) {
  doc.autoTable({
    startY: ctx.y,
    theme: 'plain',
    margin: { left: M, right: M, top: 24, bottom: 20 },
    body: rows.map(([l, v]) => [safe(l), safe(v)]),
    styles: { fontSize: 9, textColor: INK, cellPadding: { top: 1.6, bottom: 1.6, left: 0, right: 2 }, overflow: 'linebreak' },
    columnStyles: { 0: { cellWidth: 50, fontStyle: 'bold', textColor: NAVY }, 1: { cellWidth: 'auto' } },
  });
  ctx.y = doc.lastAutoTable.finalY + 4;
}

export function pdfFilename(q, client) {
  return `Orcamento-${String(q.number).padStart(4, '0')}-${slug(client?.name || 'cliente')}.pdf`;
}

/** Gera o PDF do orçamento e devolve um Blob. */
export async function quotePdf(q, client, s) {
  const JsPDF = jsPDFCtor();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  if (typeof doc.autoTable !== 'function') throw new Error('Complemento de tabelas do PDF não carregou.');
  const logo = await logoData(s).catch(() => null);
  const t = quoteTotals(q);
  const number = String(q.number).padStart(4, '0');
  const validUntil = addDays(q.date, q.validityDays || 0);
  doc.setProperties({ title: `Orçamento ${number} - ${client.name}`, author: s.companyName, subject: 'Orçamento de pintura', creator: s.companyName });

  const ctx = makeCtx(doc);
  ctx.y = header(doc, s, logo, { title: 'ORÇAMENTO DE SERVIÇOS', number: `Nº ${number}`, lines: [`Emitido em ${dateBR(q.date)}`, `Válido até ${dateBR(validUntil)}`] });

  // ---- Dados do cliente ----
  ctx.y = sectionTitle(doc, 'Dados do cliente', ctx.y);
  const addr = [q.workAddress?.address, q.workAddress?.district, q.workAddress?.city].filter(Boolean).join(', ');
  const phone = formatPhone(client.whatsapp || client.phone) || '-';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  const addrLines = doc.splitTextToSize(safe(addr || '-'), 84);
  const nameLines = doc.splitTextToSize(safe(client.name), 82);
  const boxH = Math.max(22, 13 + Math.max(addrLines.length, nameLines.length) * 4.4 + 8);
  doc.setFillColor(...LIGHT);
  doc.roundedRect(M, ctx.y, W - 2 * M, boxH, 2, 2, 'F');
  const col2 = M + 96;
  const lbl = (text, x, y) => { doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(...GRAY); doc.text(safe(text), x, y); };
  const val = (text, x, y, bold = false) => { doc.setFont('helvetica', bold ? 'bold' : 'normal'); doc.setFontSize(9.8); doc.setTextColor(...INK); doc.text(text, x, y); };
  lbl('Cliente', M + 5, ctx.y + 6); val(nameLines, M + 5, ctx.y + 11, true);
  const yPhone = ctx.y + 11 + nameLines.length * 4.4 + 2;
  lbl('Telefone / WhatsApp', M + 5, yPhone); val(safe(phone), M + 5, yPhone + 5);
  lbl('Endereço da obra', col2, ctx.y + 6); val(addrLines, col2, ctx.y + 11);
  const yDate = ctx.y + 11 + addrLines.length * 4.4 + 2;
  lbl('Data', col2, yDate); val(dateBR(q.date), col2, yDate + 5);
  ctx.y += boxH + 8;

  // ---- Serviços ----
  ctx.ensure(30);
  ctx.y = sectionTitle(doc, 'Descrição dos serviços', ctx.y);
  const allM2 = q.items.every(i => (i.unit || 'm2') === 'm2');
  const body = q.items.map(it => {
    const u = UNITS[it.unit || 'm2'];
    const desc = it.description ? `\n${it.description}` : '';
    return [safe(`${it.name}${desc}`), safe(`${num(it.qty)} ${u.short}`), safe(money(it.unitPrice)), safe(money(itemTotal(it)))];
  });
  q.extras.forEach(x => body.push([safe(`${x.name}\nServiço adicional`), '-', '-', safe(money(x.value))]));
  doc.autoTable({
    startY: ctx.y,
    margin: { left: M, right: M, top: 24, bottom: 20 },
    head: [['Serviço', allM2 ? 'Área (m²)' : 'Quantidade', allM2 ? 'Valor por m²' : 'Valor unitário', 'Valor total']],
    body,
    theme: 'grid',
    headStyles: { fillColor: [232, 236, 243], textColor: NAVY, fontStyle: 'bold', fontSize: 9, cellPadding: 2.8, lineColor: [200, 207, 219], lineWidth: 0.2 },
    bodyStyles: { fontSize: 9, textColor: INK, cellPadding: 2.8, lineColor: LINE, lineWidth: 0.2, valign: 'middle' },
    alternateRowStyles: { fillColor: [248, 249, 252] },
    columnStyles: { 0: { cellWidth: 'auto' }, 1: { cellWidth: 27, halign: 'right' }, 2: { cellWidth: 29, halign: 'right' }, 3: { cellWidth: 32, halign: 'right', fontStyle: 'bold' } },
    didParseCell: data => {
      if (data.section === 'head' && data.column.index > 0) data.cell.styles.halign = 'right';
    },
    didDrawCell: data => {
      // nome do serviço em negrito, descrição em cinza
      if (data.section === 'body' && data.column.index === 0) {
        const lines = data.cell.text;
        if (lines.length > 1) {
          const { x, y } = data.cell;
          const pad = data.cell.padding('left');
          doc.setFillColor(...(data.row.index % 2 ? [248, 249, 252] : [255, 255, 255]));
          doc.rect(x + 0.2, y + 0.2, data.cell.width - 0.4, data.cell.height - 0.4, 'F');
          const lh = 9 * 0.3528 * 1.15;
          let ty = y + data.cell.padding('top') + lh * 0.8;
          const first = (data.cell.raw.split('\n')[0]);
          const nameLines = doc.splitTextToSize(first, data.cell.width - pad * 2);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9); doc.setTextColor(...INK);
          doc.text(nameLines, x + pad, ty);
          ty += nameLines.length * lh;
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8.2); doc.setTextColor(...GRAY);
          const rest = doc.splitTextToSize(data.cell.raw.split('\n').slice(1).join(' '), data.cell.width - pad * 2);
          doc.text(rest, x + pad, ty);
        }
      }
    },
  });
  ctx.y = doc.lastAutoTable.finalY + 6;

  // ---- Resumo ----
  const sumRows = [['Área total', `${num(t.totalArea)} m²`], ['Valor da mão de obra', money(t.subtotal)]];
  if (t.discount) sumRows.push(['Desconto', `- ${money(t.discount)}`]);
  const boxW = 84, sx = W - M - boxW;
  const sumH = sumRows.length * 6.4 + 13;
  ctx.ensure(sumH + 4);
  let sy = ctx.y;
  doc.setFillColor(...LIGHT);
  doc.roundedRect(sx, sy, boxW, sumH, 2, 2, 'F');
  sumRows.forEach(([l, v], i) => {
    const yy = sy + 6 + i * 6.4;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRAY);
    doc.text(safe(l), sx + 4, yy);
    doc.setFont('helvetica', 'bold'); doc.setTextColor(...(l === 'Desconto' ? [176, 58, 40] : INK));
    doc.text(safe(v), sx + boxW - 4, yy, { align: 'right' });
  });
  const fy = sy + sumH - 11;
  doc.setFillColor(...GOLD);
  doc.roundedRect(sx, fy, boxW, 11, 2, 2, 'F');
  doc.setFillColor(...GOLD_HI);
  doc.roundedRect(sx, fy, boxW, 4, 2, 2, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(sx, fy + 2.5, boxW, 2, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(8.6); doc.setTextColor(...NAVY);
  doc.text(t.discount ? 'VALOR FINAL DA MÃO DE OBRA' : 'VALOR DA MÃO DE OBRA', sx + 4, fy + 7.1);
  doc.setFontSize(13);
  doc.text(safe(money(t.final)), sx + boxW - 4, fy + 7.4, { align: 'right' });

  // destaque mão de obra
  const nw = W - 2 * M - boxW - 6;
  doc.setFillColor(...CREAM);
  doc.rect(M, sy, nw, sumH, 'F');
  doc.setFillColor(...GOLD);
  doc.rect(M, sy, 1.6, sumH, 'F');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
  doc.text(doc.splitTextToSize('Valor referente somente à mão de obra.', nw - 9), M + 6, sy + 8);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...INK);
  doc.text(doc.splitTextToSize('Os materiais (tintas, massas, lixas, seladores e afins) são fornecidos pelo cliente e não estão incluídos neste valor.', nw - 9), M + 6, sy + 14.5);
  ctx.y = sy + sumH + 9;

  // ---- Pagamento ----
  ctx.ensure(30);
  ctx.y = sectionTitle(doc, 'Forma de pagamento', ctx.y);
  const pay = [];
  if (t.entry) {
    const pct = q.entry?.type === 'percent' ? ` (${num(q.entry.value, 0)}%)` : '';
    pay.push(['Entrada', `${money(t.entry)}${pct}`]);
    pay.push(['Restante', t.installments > 1 ? `${t.installments}x de ${money(t.installmentValue)}` : `${money(t.remaining)} na entrega do serviço`]);
  } else if (t.installments > 1) {
    pay.push(['Parcelamento', `${t.installments}x de ${money(t.installmentValue)}`]);
  } else {
    pay.push(['Valor', `${money(t.final)}`]);
  }
  if (q.stagePayment) pay.push(['Pagamento por etapa', q.stagePayment]);
  if (q.paymentMethods?.length) pay.push(['Formas aceitas', q.paymentMethods.join(', ')]);
  if (s.pixKey) pay.push(['Chave Pix', s.pixKey]);
  labelValueTable(doc, ctx, pay);

  // ---- Condições ----
  ctx.ensure(30);
  ctx.y = sectionTitle(doc, 'Condições', ctx.y);
  const cond = [
    ['Materiais', 'Fornecidos pelo cliente. O valor apresentado corresponde à mão de obra.'],
  ];
  if (q.included) cond.push(['Serviços incluídos', q.included]);
  if (q.preparation) cond.push(['Preparação das superfícies', q.preparation]);
  cond.push(['Data de início', q.startDate ? dateBR(q.startDate) : 'A combinar']);
  cond.push(['Prazo estimado', q.duration || 'A combinar']);
  cond.push(['Validade do orçamento', `${q.validityDays} dias (até ${dateBR(validUntil)})`]);
  if (q.terms) cond.push(['Condições comerciais', q.terms.split('\n').filter(Boolean).map(l => `• ${l.trim()}`).join('\n')]);
  if (q.notes) cond.push(['Observações', q.notes]);
  labelValueTable(doc, ctx, cond);

  // ---- Aceite ----
  ctx.ensure(52);
  ctx.y += 2;
  doc.setDrawColor(...GOLD);
  doc.setLineWidth(0.4);
  doc.roundedRect(M, ctx.y, W - 2 * M, 34, 2, 2, 'S');
  doc.setFont('helvetica', 'bold'); doc.setFontSize(10); doc.setTextColor(...NAVY);
  doc.text('ACEITE DO CLIENTE', M + 5, ctx.y + 7);
  doc.setFont('helvetica', 'normal'); doc.setFontSize(8.8); doc.setTextColor(...INK);
  doc.text('Declaro que li e concordo com os serviços, valores e condições deste orçamento.', M + 5, ctx.y + 12.5);
  doc.setDrawColor(...GRAY); doc.setLineWidth(0.3);
  doc.line(M + 5, ctx.y + 26, M + 112, ctx.y + 26);
  doc.line(M + 124, ctx.y + 26, W - M - 5, ctx.y + 26);
  doc.setFontSize(7.8); doc.setTextColor(...GRAY);
  doc.text(safe(`Assinatura do cliente: ${client.name}`), M + 5, ctx.y + 30.5);
  doc.text('Data:  ____ / ____ / ________', M + 124, ctx.y + 30.5);
  ctx.y += 42;

  // ---- Finalização ----
  ctx.ensure(22);
  doc.setFont('helvetica', 'bold'); doc.setFontSize(12); doc.setTextColor(...NAVY);
  doc.text(safe(s.companyName), W / 2, ctx.y + 3, { align: 'center' });
  doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...INK);
  doc.text(safe([s.whatsapp ? `WhatsApp: ${s.whatsapp}` : '', s.cnpj ? `CNPJ: ${s.cnpj}` : ''].filter(Boolean).join('   •   ')), W / 2, ctx.y + 8.5, { align: 'center' });
  doc.setFont('helvetica', 'italic'); doc.setTextColor(...GOLD);
  doc.text(safe(s.slogan), W / 2, ctx.y + 13.5, { align: 'center' });

  footers(doc, s, logo, `Orçamento nº ${number}`);
  return doc.output('blob');
}

/**
 * PDF de relatório genérico.
 * sections: [{ title, rows?: [[label, value]], table?: { head: [...], body: [[...]] , align?: [...] } }]
 */
export async function reportPdf(title, subtitle, sections, s) {
  const JsPDF = jsPDFCtor();
  const doc = new JsPDF({ unit: 'mm', format: 'a4', compress: true });
  const logo = await logoData(s).catch(() => null);
  const ctx = makeCtx(doc);
  ctx.y = header(doc, s, logo, { title: `RELATÓRIO ${title.toUpperCase()}`, number: subtitle, lines: [`Gerado em ${new Date().toLocaleDateString('pt-BR')}`] });
  for (const sec of sections) {
    ctx.ensure(26);
    ctx.y = sectionTitle(doc, sec.title, ctx.y);
    if (sec.rows) labelValueTable(doc, ctx, sec.rows.map(([l, v]) => [l, String(v)]));
    if (sec.table) {
      if (!sec.table.body.length) { doc.setFont('helvetica', 'normal'); doc.setFontSize(9); doc.setTextColor(...GRAY); doc.text('Sem dados no período.', M, ctx.y + 2); ctx.y += 9; continue; }
      const colStyles = {};
      (sec.table.align || []).forEach((a, i) => { colStyles[i] = { halign: a }; });
      doc.autoTable({
        startY: ctx.y,
        margin: { left: M, right: M, top: 24, bottom: 20 },
        head: [sec.table.head.map(safe)],
        body: sec.table.body.map(r => r.map(c => safe(c))),
        theme: 'grid',
        headStyles: { fillColor: NAVY, textColor: [255, 255, 255], fontSize: 8.8 },
        bodyStyles: { fontSize: 8.8, textColor: INK, lineColor: LINE, lineWidth: 0.2 },
        alternateRowStyles: { fillColor: [248, 249, 252] },
        columnStyles: colStyles,
        didParseCell: d => { if (d.section === 'head' && sec.table.align?.[d.column.index]) d.cell.styles.halign = sec.table.align[d.column.index]; },
      });
      ctx.y = doc.lastAutoTable.finalY + 7;
    }
  }
  footers(doc, s, logo, `Relatório: ${title}`);
  return doc.output('blob');
}
