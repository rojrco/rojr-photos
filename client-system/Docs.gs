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

function money_(n) {
  const v = Number(n) || 0;
  return (v < 0 ? '−$' : '$') + Math.abs(v).toFixed(2);
}

function docHead_(kicker, title) {
  return '<table><tr><td><span style="display:inline-block;background:#A8432A;color:#ECE5D8;font-family:\'Arial Black\',Arial,sans-serif;font-size:13pt;padding:6pt 8pt">JR</span></td>' +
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
