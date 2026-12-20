/**
 * Contract and invoice documents, turned into PDFs. Shared by both scripts:
 * paste this same file into the inquiry script and the client manager.
 *
 * Google's PDF converter understands simple HTML only (tables, inline styles,
 * standard fonts), so these pages are built plainly on purpose.
 */

const DOC_CSS = 'body{font-family:Arial,Helvetica,sans-serif;color:#1C1A17;font-size:11pt;line-height:1.5;margin:0}' +
  'h1{font-family:"Arial Black",Arial,sans-serif;font-size:26pt;line-height:1.05;margin:0 0 6pt}' +
  'h2{font-family:"Arial Black",Arial,sans-serif;font-size:14pt;margin:18pt 0 6pt}' +
  'h3{font-size:11pt;margin:12pt 0 3pt}p{margin:0 0 7pt}' +
  '.k{font-size:8.5pt;font-weight:bold;letter-spacing:1pt;text-transform:uppercase;color:#A8432A}' +
  '.m{color:#5E574D}table{border-collapse:collapse;width:100%}td{padding:5pt 0;vertical-align:top}' +
  '.price td{border-bottom:1px solid #D6CCBA}.price td.a{text-align:right;white-space:nowrap}' +
  '.tot td{font-weight:bold;border-bottom:0}.box{border:2px solid #1C1A17;padding:10pt 12pt;margin:10pt 0}';

/** The JR logo (from public/favicon.svg), built in so the PDFs never depend on loading an image from the web. */
const LOGO_PNG = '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';

function money_(n) {
  const v = Number(n) || 0;
  return (v < 0 ? '−$' : '$') + Math.abs(v).toFixed(2);
}

function docHead_(kicker, title) {
  return '<table><tr><td><img src="data:image/png;base64,' + LOGO_PNG + '" width="44" height="44" alt="JR Francisco Photography"></td>' +
    '<td style="text-align:right" class="m">JR Francisco Photography<br>hello@rojr.co · rojr.co</td></tr></table>' +
    '<p class="k" style="margin-top:16pt">' + esc_(kicker) + '</p><h1>' + esc_(String(title).toLowerCase()) + '</h1>';
}

function priceTable_(d) {
  const rows = d.price.lines.map((l) => '<tr><td>' + esc_(l[0]) + '</td><td class="a">' + money_(l[1]) + '</td></tr>').join('');
  return '<table class="price">' + rows +
    '<tr class="tot"><td>Total</td><td class="a">' + money_(d.price.total) + '</td></tr>' +
    '<tr><td>Deposit (25%), due when the contract is accepted</td><td class="a">' + money_(d.price.deposit) + '</td></tr>' +
    '<tr><td>Balance, due on ' + esc_(d.shoot.dateShort) + '</td><td class="a">' + money_(d.price.balance) + '</td></tr></table>';
}

/** The full contract. With `acc`, adds the acceptance record at the end. */
function contractHtml_(d, acc) {
  const p = d.photographer, c = d.client;
  const parties = '<table><tr><td style="width:50%"><b>Photographer</b><br>' + esc_(p.name) + ', ' + esc_(p.business) + '<br>' + esc_(p.email) + '<br>' + esc_(p.place) + '</td>' +
    '<td><b>Client</b><br>' + (c.business ? esc_(c.business) + ', with ' + esc_(c.name) + ' as primary contact' : esc_(c.name)) + '<br>' + esc_(c.email) + (c.address ? '<br>' + esc_(c.address) : '') + '</td></tr></table>' +
    '<p class="m">Throughout this agreement, “Photographer” means ' + esc_(p.name) + ' and “Client” means ' + esc_(c.business || c.name) + '.</p>';
  const glance = '<div class="box"><table>' +
    [['Date', d.shoot.dateLong], ['Time', d.shoot.time + ' (' + d.shoot.length + ')'], ['Where', d.shoot.location], ['Photos', 'At least ' + d.shoot.photos + ' edited'], ['Gallery by', d.shoot.galleryDue], ['Licence', d.licence]]
      .map((r) => '<tr><td class="m" style="width:30%">' + r[0] + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>').join('') + '</table></div>';
  const body = d.sections.map((s) => '<h3>' + esc_(s.h) + '</h3>' + s.p.map((t) => '<p>' + esc_(t) + '</p>').join('')).join('');
  const accepted = acc ? '<div style="page-break-before:always"></div>' + docHead_('Acceptance record', 'accepted') +
    '<div class="box"><table>' +
    [['Accepted by', acc.name], ['Date and time', acc.at], ['Contract version', d.id], ['Sent to', c.email], ['Method', 'Ticked “I’ve read this contract and agree to its terms”, typed full name and selected Accept at rojr.co/contract']]
      .map((r) => '<tr><td class="m" style="width:30%">' + r[0] + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>').join('') + '</table></div>' : '';
  return '<html><head><style>' + DOC_CSS + '</style></head><body>' +
    docHead_('Contract · ' + d.session, d.title) + '<p>' + esc_(d.intro) + '</p>' + glance +
    '<h2>Parties</h2>' + parties +
    '<h2>Project</h2>' + d.project.map((t) => '<p>' + esc_(t) + '</p>').join('') +
    '<h2>Price</h2>' + priceTable_(d) + '<p class="m" style="margin-top:6pt">' + esc_(d.priceNote) + '</p>' +
    '<h2>Terms and conditions</h2>' + body + accepted + '</body></html>';
}

/** The invoice sent with the contract. */
function invoiceHtml_(d, number, etransfer) {
  return '<html><head><style>' + DOC_CSS + '</style></head><body>' +
    docHead_('Invoice ' + number, 'invoice') +
    '<table><tr><td style="width:50%"><b>Billed to</b><br>' + esc_(d.client.business || d.client.name) + (d.client.business ? '<br>' + esc_(d.client.name) : '') + '<br>' + esc_(d.client.email) + (d.client.address ? '<br>' + esc_(d.client.address) : '') + '</td>' +
    '<td><b>Invoice</b> ' + esc_(number) + '<br><b>Date</b> ' + Utilities.formatDate(new Date(), 'America/Winnipeg', 'MMMM d, yyyy') + '<br><b>Shoot</b> ' + esc_(d.shoot.dateLong) + '<br>' + esc_(d.session) + ', ' + esc_(d.shoot.length) + '</td></tr></table>' +
    '<h2>Details</h2>' + priceTable_(d) +
    '<div class="box"><b>How to pay</b><br>Interac e-Transfer to ' + esc_(etransfer) + ', with “' + esc_(d.reference) + '” in the message, or cash on the day.<br>' +
    'The ' + money_(d.price.deposit) + ' deposit holds your date. The ' + money_(d.price.balance) + ' balance is due on ' + esc_(d.shoot.dateShort) + '.</div>' +
    '<p class="m">' + esc_(d.priceNote) + '</p><p class="m">Thank you for booking with JR Francisco Photography.</p></body></html>';
}

function pdfBlob_(html, name) {
  return Utilities.newBlob(html, 'text/html', 'doc.html').getAs('application/pdf').setName(name);
}

/** Saves a PDF in the "rojr client files" Drive folder (made on first use) and returns its link. */
function savePdf_(blob, subfolder) {
  const s = settingsSheet_();
  const rows = s.getDataRange().getValues();
  const r = rows.findIndex((x) => String(x[0]) === 'Files folder ID');
  let folder;
  try { folder = r > -1 && rows[r][1] ? DriveApp.getFolderById(String(rows[r][1])) : null; } catch (e) { folder = null; }
  if (!folder) {
    folder = DriveApp.createFolder('rojr client files');
    if (r > -1) s.getRange(r + 1, 2).setValue(folder.getId());
    else s.appendRow(['Files folder ID', folder.getId()]);
  }
  const subs = folder.getFoldersByName(subfolder);
  const sub = subs.hasNext() ? subs.next() : folder.createFolder(subfolder);
  return sub.createFile(blob).getUrl();
}
