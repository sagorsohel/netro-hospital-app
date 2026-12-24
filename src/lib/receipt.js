import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';
import { storage } from './storage';

/**
 * Cash memo for a POS / thermal printer (80mm or 58mm roll) — same layout as the
 * pharmacy website's receipt. Printed through the phone's print service
 * (Bluetooth / Wi-Fi printer apps) or shared as a PDF.
 *
 * Made for the Rongta RP335: prints 72mm on an 80mm roll (48mm on 58mm). The page size is
 * left to the print service; the receipt is a centred column inside the printable width.
 */

const PAPER_KEY = 'netro_pharmacy_receipt_paper';
// receipt width in mm: the printable width with 1mm kept free on each side
const PRINT_WIDTH = { 80: 70, 58: 46 };
const AUTO_KEY = 'netro_pharmacy_auto_print';

export const getReceiptPaper = async () => ((await storage.get(PAPER_KEY)) === '58' ? '58' : '80');
export const setReceiptPaper = (paper) => storage.set(PAPER_KEY, paper);
export const getAutoPrint = async () => (await storage.get(AUTO_KEY)) !== 'off';
export const setAutoPrint = (on) => storage.set(AUTO_KEY, on ? 'on' : 'off');

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const num = (v) => {
  const n = parseFloat(String(v ?? ''));
  return Number.isFinite(n) ? n : 0;
};
const has = (v) => v !== undefined && v !== null && v !== '';
const tk = (v) => v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const receiptHtml = (invoice, pharmacy, paper = '80') => {
  const narrow = paper === '58';
  const items = Array.isArray(invoice?.items) ? invoice.items : [];
  const grossFromItems = items.reduce((a, i) => a + (num(i.quantity) || 1) * num(i.unitPrice), 0);
  const lineDiscTotal = items.reduce((a, i) => {
    const qty = num(i.quantity) || 1;
    const rate = num(i.unitPrice);
    const gross = qty * rate;
    const lineTotal = has(i.totalPrice) ? num(i.totalPrice) : gross;
    return a + Math.max(0, gross - lineTotal);
  }, 0);
  const subtotal = Math.max(num(invoice.subtotal), grossFromItems);
  const total = num(invoice.grandTotal);
  const rawDiscount = num(invoice.discountAmount);
  const totalDiscount = rawDiscount > 0.004 ? rawDiscount : Math.max(0, subtotal - total);
  const memberDisc = num(invoice.memberDiscount);
  const pointsDisc = num(invoice.pointsDiscount);
  const extraBillDisc = Math.max(0, Number((totalDiscount - memberDisc - pointsDisc - lineDiscTotal).toFixed(2)));
  const pctLabel = (disc, base) => {
    if (disc <= 0.004 || base <= 0.004) return '';
    const pct = Math.round((disc / base) * 1000) / 10;
    return pct > 0 && pct <= 100 ? ` (${Number.isInteger(pct) ? pct : pct.toFixed(1)}%)` : '';
  };
  const discRows = [
    ...(lineDiscTotal > 0.004 ? [{ label: `Item discount${pctLabel(lineDiscTotal, subtotal)}`, amount: lineDiscTotal }] : []),
    ...(memberDisc > 0.004 ? [{ label: `Member discount${pctLabel(memberDisc, subtotal)}`, amount: memberDisc }] : []),
    ...(extraBillDisc > 0.004 ? [{ label: `Discount${pctLabel(extraBillDisc, Math.max(0, subtotal - lineDiscTotal))}`, amount: extraBillDisc }] : []),
    ...(pointsDisc > 0.004 ? [{ label: `Points used (${invoice.pointsUsed || 0})`, amount: pointsDisc }] : []),
  ];
  const paid = has(invoice.paidAmount) ? num(invoice.paidAmount) : total;
  const due = has(invoice.dueAmount) ? num(invoice.dueAmount) : Math.max(0, total - paid);
  const cash = has(invoice.cashReceived) ? num(invoice.cashReceived) : null;
  const change = has(invoice.changeAmount) ? num(invoice.changeAmount) : cash !== null ? Math.max(0, cash - paid) : null;
  const qtyTotal = items.reduce((a, i) => a + (num(i.quantity) || 1), 0);
  const when = invoice.createdAt ? new Date(invoice.createdAt) : new Date();
  const date = when.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const time = when.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  const walkIn = !invoice.phone || invoice.phone === '01700000000';
  const row = (l, v, cls = '') => `<tr class="${cls}"><td>${l}</td><td class="r">${v}</td></tr>`;

  const itemRows = items
    .map((item, idx) => {
      const qty = num(item.quantity) || 1;
      const rate = num(item.unitPrice);
      const gross = qty * rate;
      const lineTotal = has(item.totalPrice) ? num(item.totalPrice) : gross;
      const disc = Math.max(0, gross - lineTotal);
      return `
        <tr class="iname"><td colspan="4">${idx + 1}. ${esc(item.name)}${item.generic && !narrow ? ` <span class="gen">(${esc(item.generic)})</span>` : ''}</td></tr>
        <tr class="iline"><td>${item.unitType === 'strip' ? 'strip' : 'pc'}</td><td class="r">${qty}</td><td class="r">${tk(rate)}</td><td class="r b">${tk(lineTotal)}</td></tr>
        ${disc > 0.004 ? `<tr class="idisc"><td colspan="3">less discount</td><td class="r">-${tk(disc)}</td></tr>` : ''}`;
    })
    .join('');

  return `<!DOCTYPE html><html><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width, initial-scale=1"/>
<style>
  @page { margin: 0; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { width: 100%; max-width: ${PRINT_WIDTH[paper]}mm; margin: 0 auto; padding: 2mm 0 4mm; color: #000; background: #fff;
    -webkit-print-color-adjust: exact; print-color-adjust: exact;
    font-family: Arial, 'Noto Sans Bengali', sans-serif; font-size: ${narrow ? '10.5px' : '12px'}; line-height: 1.32; }
  .c { text-align: center; }
  .logo { width: ${narrow ? '38px' : '48px'}; height: ${narrow ? '38px' : '48px'}; object-fit: contain; filter: grayscale(1) contrast(1.3); display: block; margin: 0 auto 3px; }
  .shop { font-size: ${narrow ? '12.5px' : '15px'}; font-weight: 800; text-transform: uppercase; line-height: 1.25; }
  .sub { font-size: ${narrow ? '10px' : '11px'}; }
  .tag { display: inline-block; margin: 5px 0 4px; padding: 2px 10px; background: #000; color: #fff; font-weight: 800; letter-spacing: .18em; font-size: ${narrow ? '10px' : '11px'}; }
  .dash { border-top: 1px dashed #000; margin: 5px 0; }
  .dbl { border-top: 3px double #000; margin: 5px 0; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 1px 0; vertical-align: top; }
  .shop, .sub, .note, .iname td, .info td:last-child { overflow-wrap: anywhere; }
  tr, .c { break-inside: avoid; }
  .iname { break-after: avoid; }
  .idisc { break-before: avoid; }
  .r { text-align: right; white-space: nowrap; font-family: 'Courier New', monospace; }
  .b { font-weight: 700; }
  .info td { font-size: ${narrow ? '10px' : '11px'}; }
  .info td:first-child { white-space: nowrap; padding-right: 6px; width: 1%; }
  .info td:last-child { text-align: right; font-weight: 700; font-family: inherit; white-space: normal; }
  .head td { font-weight: 800; font-size: ${narrow ? '9.5px' : '10.5px'}; text-transform: uppercase; border-bottom: 1px solid #000; padding-bottom: 2px; }
  .iname td { font-weight: 700; padding-top: 4px; font-size: ${narrow ? '10.5px' : '11.5px'}; }
  .gen { font-weight: 400; font-size: 10.5px; }
  .idisc td { font-style: italic; font-size: ${narrow ? '9.5px' : '10.5px'}; }
  .note { font-style: italic; font-size: ${narrow ? '9.5px' : '10.5px'}; padding: 1px 0 3px; }
  .grand td { font-size: ${narrow ? '14px' : '17px'}; font-weight: 900; padding: 3px 0; }
  .due td, .chg td { font-weight: 900; font-size: ${narrow ? '12px' : '13.5px'}; }
  .stamp { display: inline-block; border: 2px solid #000; padding: 1px 10px; margin-top: 4px; font-weight: 900; letter-spacing: .15em; }
  .thanks { font-weight: 800; font-size: ${narrow ? '11.5px' : '13px'}; margin-top: 4px; }
  .small { font-size: ${narrow ? '9.5px' : '10.5px'}; }
</style></head><body>
  <div class="c">
    ${pharmacy?.logoUrl ? `<img class="logo" src="${esc(pharmacy.logoUrl)}" alt="" />` : ''}
    <div class="shop">${esc(pharmacy?.name || 'Pharmacy')}</div>
    ${pharmacy?.address ? `<div class="sub">${esc(pharmacy.address)}</div>` : ''}
    ${pharmacy?.phone ? `<div class="sub">Phone: ${esc(pharmacy.phone)}</div>` : ''}
    <div class="tag">CASH MEMO</div>
  </div>
  <table class="info">
    ${row('Invoice', esc(invoice.invoiceNo))}
    ${row('Date', `${esc(date)}, ${esc(time)}`)}
    ${row('Patient', esc(invoice.customerName || 'Walk-in Patient'))}
    ${walkIn ? '' : row('Phone', esc(invoice.phone))}
    ${invoice.memberId ? row('Patient ID', esc(invoice.memberId)) : ''}
    ${invoice.sellerName ? row('Served by', esc(invoice.sellerName)) : ''}
  </table>
  <div class="dash"></div>
  <table><tr class="head"><td>Item</td><td class="r">Qty</td><td class="r">Rate</td><td class="r">Total</td></tr>${itemRows}</table>
  <div class="dash"></div>
  <table>
    ${row(`Subtotal <span class="small">(${items.length} item${items.length === 1 ? '' : 's'}, ${qtyTotal} qty)</span>`, tk(subtotal))}
    ${discRows.map((d) => row(d.label, `-${tk(d.amount)}`)).join('')}
    ${discRows.length > 1 && totalDiscount > 0.004 ? row(`Total discount${pctLabel(totalDiscount, subtotal)}`, `-${tk(totalDiscount)}`, 'b') : ''}
  </table>
  <div class="dbl"></div><table>${row('NET TOTAL', `৳${tk(total)}`, 'grand')}</table><div class="dbl"></div>
  <table>
    ${row(`Paid${invoice.paymentMethod ? ` <span class="small">(${esc(invoice.paymentMethod)})</span>` : ''}`, tk(paid))}
    ${cash !== null ? row('Cash received', tk(cash)) : ''}
    ${change !== null && change > 0.004 ? row('Change returned', tk(change), 'chg') : ''}
    ${due > 0.004 ? row('DUE (বাকি)', tk(due), 'due') : ''}
    ${num(invoice.pointsEarned) > 0 ? row('Points earned', `+${num(invoice.pointsEarned)}`) : ''}
    ${num(invoice.pointsPending) > 0 ? row('Points after due is paid', String(num(invoice.pointsPending))) : ''}
  </table>
  <div class="c"><div class="stamp">${due > 0.004 ? (paid > 0.004 ? 'PARTLY PAID' : 'DUE') : 'PAID'}</div></div>
  <div class="dash"></div>
  <div class="c">
    <div class="thanks">Thank you! Get well soon.</div>
    <div class="small">Please check your medicines before leaving the counter.</div>
    <div class="small">Keep this receipt for any return or exchange.</div>
  </div>
</body></html>`;
};

// printer page width in points (1mm = 2.835pt)
const widthPt = (paper) => Math.round(Number(paper) * 2.835);

/** Opens the phone's print screen (pick the POS / thermal printer there) */
export const printReceipt = async (invoice, pharmacy, paper) => {
  const p = paper || (await getReceiptPaper());
  const html = receiptHtml(invoice, pharmacy, p);
  if (Platform.OS === 'web') {
    // browsers: print the receipt in a hidden frame
    const f = document.createElement('iframe');
    Object.assign(f.style, { position: 'fixed', width: '0', height: '0', border: '0', visibility: 'hidden' });
    document.body.appendChild(f);
    f.contentDocument.open();
    f.contentDocument.write(html);
    f.contentDocument.close();
    setTimeout(() => {
      f.contentWindow.print();
      setTimeout(() => f.remove(), 1500);
    }, 200);
    return;
  }
  await Print.printAsync({ html, width: widthPt(p) });
};

/** Saves the receipt as a PDF and opens the share sheet (WhatsApp, Bluetooth printer app, etc.) */
export const shareReceipt = async (invoice, pharmacy, paper) => {
  const p = paper || (await getReceiptPaper());
  const { uri } = await Print.printToFileAsync({ html: receiptHtml(invoice, pharmacy, p), width: widthPt(p) });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, { mimeType: 'application/pdf', dialogTitle: `Receipt ${invoice.invoiceNo}`, UTI: 'com.adobe.pdf' });
  }
};
