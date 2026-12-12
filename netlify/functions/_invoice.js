// Builds the TAX INVOICE PDF (same layout as the invoices issued by hand so far).
// Pure JS (pdf-lib), no fonts to ship. Amounts: package price is GST-inclusive at 5% (CGST 2.5% + SGST 2.5%).
const fs = require('fs');
const path = require('path');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const COMPANY = {
  name: 'Hitman Digital Pvt. Ltd.',
  trading: 'Trading as Trip Trek India',
  addr1: 'A-3-B, 1st Flr, Raju Park, Near Kundan Lal Hospital,',
  addr2: 'Khanpur (South Delhi), New Delhi, Delhi - 110062',
  gstin: '07AAGCH3657M1Z5',
  state: 'Delhi (07)',
  web: 'triptrekindia.in', phone: '+91 93109 65771', insta: '@trip.trekindia',
  sac: '998555',
};
const NAVY = rgb(0.016, 0.235, 0.529), ORANGE = rgb(0.937, 0.188, 0.024), INK = rgb(0.075, 0.141, 0.235);
const GREY = rgb(0.35, 0.42, 0.5), ICE = rgb(0.957, 0.969, 0.984), LINE = rgb(0.84, 0.87, 0.92), WHITE = rgb(1, 1, 1);

const money = (n) => Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const rs0 = (n) => 'Rs ' + money(n);
const fmtDate = (d) => {
  const x = typeof d === 'string' ? new Date(d.slice(0, 10) + 'T00:00:00Z') : d;
  return x.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};
const ONES = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
function below100(n) { return n < 20 ? ONES[n] : TENS[Math.floor(n / 10)] + (n % 10 ? ' ' + ONES[n % 10] : ''); }
function below1000(n) { return (n >= 100 ? ONES[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' : '') : '') + (n % 100 ? below100(n % 100) : ''); }
function inWords(amount) {
  let n = Math.round(amount);
  if (n === 0) return 'Zero';
  const parts = [];
  const cr = Math.floor(n / 10000000); n %= 10000000;
  const lk = Math.floor(n / 100000); n %= 100000;
  const th = Math.floor(n / 1000); n %= 1000;
  if (cr) parts.push(below1000(cr) + ' Crore');
  if (lk) parts.push(below100(lk) + ' Lakh');
  if (th) parts.push(below100(th) + ' Thousand');
  if (n) parts.push(below1000(n));
  return parts.join(' ');
}

function loadLogo() {
  const rel = ['assets', 'logo.png'];
  const roots = [process.env.LAMBDA_TASK_ROOT, process.cwd(), path.join(__dirname, '..', '..'), __dirname].filter(Boolean);
  for (const r of roots) { try { return fs.readFileSync(path.join(r, ...rel)); } catch (e) { /* try next */ } }
  return null;
}

// b = booking row; inv = { no, date (YYYY-MM-DD) }. Returns Buffer.
async function buildInvoicePdf(b, inv) {
  const pdf = await PDFDocument.create();
  pdf.setTitle('Invoice ' + inv.no); pdf.setAuthor('Trip Trek India'); pdf.setCreator('Trip Trek India');
  const page = pdf.addPage([595.28, 841.89]);
  const H = 841.89;
  const reg = await pdf.embedFont(StandardFonts.Helvetica), bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const y = (top) => H - top; // use top-based coordinates
  const text = (s, x, top, size, o = {}) => {
    const f = o.bold ? bold : reg;
    let px = x;
    if (o.right) px = x - f.widthOfTextAtSize(String(s), size);
    if (o.center) px = x - f.widthOfTextAtSize(String(s), size) / 2;
    page.drawText(String(s), { x: px, y: y(top) - size * 0.8, size, font: f, color: o.color || INK });
  };
  const box = (x, top, w, h, fill, border) => page.drawRectangle({ x, y: y(top) - h, width: w, height: h, color: fill, borderColor: border, borderWidth: border ? 0.8 : 0 });

  const travellers = Number(b.travellers) || 1;
  const total = Number(b.total_amount) || 0;
  const rate = total / travellers;
  const advance = (Number(b.advance_paid) || 0) + (Number(b.balance_paid_amount) || 0);
  const balance = Math.max(0, Number(b.balance_due) || 0);
  const taxable = Math.round((total / 1.05) * 100) / 100;
  const gst = Math.round((total - taxable) * 100) / 100;
  const cgst = Math.round((gst / 2) * 100) / 100, sgst = Math.round((gst - cgst) * 100) / 100;

  // Header band
  box(0, 0, 595.28, 78, NAVY);
  const logoBytes = loadLogo();
  if (logoBytes) {
    try {
      const img = await pdf.embedPng(logoBytes);
      box(28, 16, 96, 46, WHITE);
      const s = Math.min(88 / img.width, 38 / img.height);
      page.drawImage(img, { x: 32 + (88 - img.width * s) / 2, y: y(20) - img.height * s - (38 - img.height * s) / 2, width: img.width * s, height: img.height * s });
    } catch (e) { text('TRIP TREK INDIA', 28, 30, 14, { bold: true, color: WHITE }); }
  } else text('TRIP TREK INDIA', 28, 30, 14, { bold: true, color: WHITE });
  text('TAX INVOICE', 567, 22, 22, { bold: true, color: WHITE, right: true });
  text('Original for Recipient', 567, 50, 8.5, { color: rgb(0.8, 0.86, 0.95), right: true });

  // Seller + meta
  text(COMPANY.name, 28, 98, 12, { bold: true, color: NAVY });
  text(COMPANY.trading, 28, 114, 8.5, { color: GREY });
  text(COMPANY.addr1, 28, 128, 8.5); text(COMPANY.addr2, 28, 140, 8.5);
  text('GSTIN: ' + COMPANY.gstin, 28, 154, 8.5, { bold: true }); text('State: ' + COMPANY.state, 150, 154, 8.5, { bold: true });
  text(COMPANY.web + '  |  ' + COMPANY.phone + '  |  ' + COMPANY.insta, 28, 168, 8, { color: GREY });
  box(330, 92, 237, 92, ICE, LINE);
  const meta = [['Invoice no.', inv.no], ['Invoice date', fmtDate(inv.date)], ['Place of supply', 'Delhi (07)'], ['Travel date', b.travel_date ? fmtDate(b.travel_date) : 'To be confirmed']];
  meta.forEach((m, i) => { text(m[0], 342, 102 + i * 20, 8.5, { color: GREY }); text(m[1], 556, 102 + i * 20, 9, { bold: true, right: true }); });

  // Bill to / trip
  box(28, 196, 539, 76, WHITE, LINE);
  text('BILL TO', 40, 206, 7, { bold: true, color: ORANGE }); text('TRIP', 555, 206, 7, { bold: true, color: ORANGE, right: true });
  text(b.name || '', 40, 220, 12, { bold: true, color: NAVY });
  text('Phone: +91 ' + String(b.phone || '').slice(-10), 40, 240, 8.5); text('Email: ' + (b.email || ''), 40, 252, 8.5);
  text(b.trek_name || '', 555, 220, 12, { bold: true, color: NAVY, right: true });
  text((b.sharing ? String(b.sharing) + ' sharing' : '') , 555, 240, 8.5, { right: true });
  text('Travellers: ' + travellers, 555, 252, 8.5, { right: true });

  // Items table
  box(28, 286, 539, 22, NAVY);
  text('#', 38, 293, 8, { bold: true, color: WHITE }); text('Description', 64, 293, 8, { bold: true, color: WHITE });
  text('SAC', 300, 293, 8, { bold: true, color: WHITE }); text('Qty', 345, 293, 8, { bold: true, color: WHITE });
  text('Rate (Rs)', 450, 293, 8, { bold: true, color: WHITE, right: true }); text('Amount (Rs)', 557, 293, 8, { bold: true, color: WHITE, right: true });
  text('1', 38, 322, 9); text((b.trek_name || 'Trip') + ' tour package', 64, 322, 9, { bold: true });
  text('Tour operator services, per person (tax inclusive)', 64, 335, 7.5, { color: GREY });
  text(COMPANY.sac, 300, 322, 9); text(String(travellers), 345, 322, 9);
  text(money(rate), 450, 322, 9, { right: true }); text(money(total), 557, 322, 9, { bold: true, right: true });
  page.drawLine({ start: { x: 28, y: y(352) }, end: { x: 567, y: y(352) }, thickness: 0.6, color: LINE });

  // Words + payment summary (left)
  text('Amount in words', 28, 372, 8.5, { bold: true, color: ORANGE });
  const wordsTxt = 'Rupees ' + inWords(total) + ' Only (invoice total).' + (balance > 0 ? ' Balance due: Rupees ' + inWords(balance) + ' Only.' : ' Fully paid.');
  const wrap = (s, maxW, size) => { const out = []; let line = ''; for (const w of s.split(' ')) { const t = line ? line + ' ' + w : w; if (reg.widthOfTextAtSize(t, size) > maxW && line) { out.push(line); line = w; } else line = t; } if (line) out.push(line); return out; };
  wrap(wordsTxt, 235, 9).forEach((l, i) => text(l, 28, 388 + i * 12, 9));
  text('Payment summary', 28, 440, 8.5, { bold: true, color: ORANGE });
  [['Package total (' + travellers + ' x ' + rs0(rate) + ')', rs0(total)], ['Advance collected', rs0(advance)], [balance > 0 ? 'Balance, payable at onboarding' : 'Balance', rs0(balance)]]
    .forEach((r, i) => { text(r[0], 28, 458 + i * 15, 8.5); text(r[1], 262, 458 + i * 15, 8.5, { bold: true, right: true }); });

  // Totals (right)
  box(300, 366, 267, 136, ICE, LINE);
  [['Taxable value (excl. GST)', money(taxable)], ['CGST @ 2.5%', money(cgst)], ['SGST @ 2.5%', money(sgst)]].forEach((r, i) => { text(r[0], 312, 378 + i * 17, 8.5); text(r[1], 555, 378 + i * 17, 9, { bold: true, right: true }); });
  page.drawLine({ start: { x: 312, y: y(430) }, end: { x: 555, y: y(430) }, thickness: 1, color: NAVY });
  text('Total invoice value', 312, 436, 9, { bold: true, color: NAVY }); text(rs0(total), 555, 436, 9.5, { bold: true, right: true });
  page.drawLine({ start: { x: 312, y: y(458) }, end: { x: 555, y: y(458) }, thickness: 0.5, color: LINE });
  text('Advance received', 312, 468, 8.5); text('- ' + money(advance), 555, 468, 9, { bold: true, right: true });
  box(300, 512, 267, 30, balance > 0 ? ORANGE : rgb(0.09, 0.55, 0.33));
  text(balance > 0 ? 'BALANCE DUE' : 'PAID IN FULL', 312, 522, 9.5, { bold: true, color: WHITE });
  text(rs0(balance), 555, 520, 12, { bold: true, color: WHITE, right: true });

  // Terms
  box(28, 566, 539, 104, WHITE, LINE);
  text('Terms', 40, 576, 8.5, { bold: true, color: NAVY });
  ['Prices are inclusive of GST at 5%. Amounts are in Indian Rupees.',
    'The booking advance is non-refundable. The balance is to be paid at the time of onboarding.',
    'Cancellation and refunds are as per triptrekindia.in/refund-policy.',
    'Itinerary may change due to weather, snow or road conditions; the Trip Captain will keep you informed.',
    'This is a computer-generated invoice and does not require a physical signature.'].forEach((t, i) => text('-  ' + t, 42, 592 + i * 14, 8));

  // Footer
  text('Thank you for travelling with Trip Trek India.', 28, 700, 10, { bold: true, color: NAVY });
  text('Questions? WhatsApp ' + COMPANY.phone, 28, 716, 8.5, { color: GREY });
  text('For ' + COMPANY.name, 567, 700, 9.5, { bold: true, color: NAVY, right: true });
  page.drawLine({ start: { x: 410, y: y(752) }, end: { x: 567, y: y(752) }, thickness: 0.6, color: LINE });
  text('Authorised Signatory', 567, 758, 8, { color: GREY, right: true });
  box(0, 810, 595.28, 32, NAVY);
  text('Trip Trek India  |  ' + COMPANY.web + '  |  ' + COMPANY.insta + '  |  ' + COMPANY.phone, 297.6, 821, 8.5, { color: WHITE, center: true });

  return Buffer.from(await pdf.save());
}

module.exports = { buildInvoicePdf, inWords };
