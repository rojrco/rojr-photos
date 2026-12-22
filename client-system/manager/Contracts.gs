/**
 * Contracts and invoices (phase 3), client manager side.
 *
 * The contract wording lives in CONTRACT_SECTIONS below (from the "rojr photography
 * contract template" doc). "Create contract" fills it from the client's row and saves
 * the filled version, with a private code, in the Contracts tab. The client reads and
 * accepts it at rojr.co/contract/?c=<code>; the inquiry script records the acceptance
 * and makes the PDF (see ../Code.gs and ../Docs.gs).
 */

const CONTRACT_COLUMNS = ['Contract ID', 'Client ID', 'Code', 'Created', 'Sent on', 'Accepted on', 'Accepted name', 'Sent to', 'PDF', 'Status', 'Data'];

const PHOTOGRAPHER = { name: 'Rolando Francisco Jr', business: 'JR Francisco Photography', email: 'hello@rojr.co', place: 'West St Paul, Manitoba' };

/**
 * The contract, section by section. {field} fills in from the booking;
 * `when` keeps a section or paragraph only for that kind of booking.
 */
const CONTRACT_SECTIONS = [
  { h: 'Payment', p: [
    'A 25% deposit of {deposit} is due when you accept this contract and holds your date. The balance of {balance} is due on the day of the shoot. Please pay by Interac e-Transfer to {etransfer}, with “{reference}” in the message, or in cash on the day.',
    'The deposit is non-refundable, but it can be moved to a new date under the rescheduling terms below. The gallery is delivered once the balance has been paid in full.',
  ] },
  { h: 'Cancellation and rescheduling', p: [
    'If the Client cancels for any reason, the deposit is non-refundable.',
    'The Client may reschedule once at no extra cost if they ask at least 24 hours before the session, and the deposit moves to the new date.',
    'The Photographer may cancel or reschedule because of illness, emergencies or events beyond their control. In that case, all payments move to a new date or are refunded in full, whichever the Client prefers.',
  ] },
  { h: 'Studio and location rentals', p: [
    'If the session takes place in a rented studio or location, the Client books and pays for it and forwards the booking confirmation and any access details (parking, building codes, special rules) to hello@rojr.co.',
    'The Client is responsible for following the venue’s rules and for telling the Photographer about any conditions that may affect the session.',
  ] },
  { h: 'Lateness', p: [
    'The session starts and ends at the scheduled time. If the Client is late, the session is not extended. If the Photographer is late, the time is added back or adjusted fairly.',
  ] },
  { h: 'Deliverables', p: [
    'The Client receives at least {photos} edited photos in a private online gallery, delivered within 2 to 4 weeks of the session, by {gallery_due}.',
    'Raw or unedited files are not provided.',
  ] },
  { h: 'Editing and retouching', p: [
    'Basic editing is included: colour correction, lighting adjustments, cropping and minor skin retouching. Extensive retouching or special requests may cost extra, quoted in advance. The Photographer keeps discretion over the editing style.',
  ] },
  { h: 'Artistic judgment', p: [
    'The Client agrees that the Photographer’s creative judgment on poses, lighting, composition and workflow is final. Specific shots can’t be guaranteed.',
  ] },
  { h: 'Copyright and usage', p: [
    'All images remain the copyright of the Photographer. The Client receives a licence to use them as follows.',
    { when: 'personal', t: 'Personal licence: the Client may use the images for personal purposes, including sharing online, on social media and with family and friends, and printing for personal use. The images may not be sold, used to promote a business, or entered in contests without the Photographer’s written permission.' },
    { when: 'commercial', t: 'Commercial licence: {business} may use the images to promote its own business, including on its website, social media, newsletters, ads, print materials, pitch decks and press, for as long as it wishes and in any country. The licence is non-exclusive and can’t be transferred, sold or sublicensed to another company. Use by a third party, such as a partner brand, a publisher or a stock agency, needs the Photographer’s written permission.' },
    'In both cases, the images may be cropped and resized but should not be altered with filters or edits that change the Photographer’s style. When the images are shared online, crediting @rojr.photos is appreciated.',
  ] },
  { h: 'Portfolio use', p: [
    'The Photographer may use images from the session for their portfolio, website, social media and promotion, unless the Client asks otherwise in writing before the session.',
  ] },
  { h: 'Model release', p: [
    'The Client confirms that everyone being photographed has agreed to take part, and that a parent or guardian has given permission for anyone under 18.',
    { when: 'commercial', t: 'The Client is responsible for getting signed releases from every model or team member who appears in images used commercially, and will send a copy to hello@rojr.co on request.' },
  ] },
  { h: 'Liability', p: [
    'The Photographer is not responsible for injury, property damage or incidents that happen during the session. The Photographer’s liability is limited to the amount paid under this agreement.',
  ] },
  { h: 'Gallery access and backup', p: [
    'The online gallery stays available for {gallery_months} months after it is delivered. The Client is responsible for downloading and backing up their photos before then. After that, the Photographer may delete the files.',
  ] },
  { h: 'Weather and venue conditions', p: [
    'If weather, venue rules or facility problems get in the way of the session, the Photographer and Client will work together to reschedule or make reasonable adjustments, and the deposit moves to the new date.',
  ] },
  { h: 'Additional terms', when: 'extra', p: ['{extra_terms}'] },
  { h: 'Acceptance', p: [
    'Please review everything above carefully, and reach out at hello@rojr.co with any questions. When you’re ready, tick the box, type your full name and select Accept.',
    'Accepting this contract is binding for both parties. Your date is held once the {deposit} deposit is received by Interac e-Transfer to {etransfer}.',
  ] },
];

/* ---------- called from the page ---------- */

/** Fills the contract for a client and saves it as a draft. Replaces an earlier unaccepted version. */
function createContract(clientId) {
  const c = readClients_().find((x) => x.id === clientId);
  if (!c) throw new Error('Client not found.');
  const missing = [];
  if (!c.name) missing.push('name');
  if (!c.email) missing.push('email');
  if (!c.shootDate) missing.push('shoot date');
  if (!c.startTime) missing.push('start time');
  if (!c.hours) missing.push('length');
  if (!c.location) missing.push('location');
  if (c.total === '') missing.push('total');
  if (missing.length) throw new Error('Add the ' + missing.join(', ') + ' first.');

  const sheet = contractsSheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const rows = sheet.getDataRange().getValues();
    const head = rows[0].map(String);
    const col = (n) => head.indexOf(n);
    rows.forEach((r, i) => {
      if (i === 0 || String(r[col('Client ID')]) !== clientId) return;
      const st = String(r[col('Status')]);
      if (st === 'Accepted') throw new Error('This client already accepted a contract. Change it with them directly, or archive and add a new booking.');
      if (st === 'Draft' || st === 'Sent') sheet.getRange(i + 1, col('Status') + 1).setValue('Replaced');
    });
    const n = rows.filter((r, i) => i > 0 && String(r[col('Client ID')]) === clientId).length + 1;
    const id = clientId + '-C' + n;
    const code = Utilities.getUuid().replace(/-/g, '').slice(0, 16);
    const data = contractData_(c, id, settings_());
    const line = head.map((h) => ({
      'Contract ID': id, 'Client ID': clientId, Code: code, Created: new Date(), Status: 'Draft', 'Sent to': c.email, Data: JSON.stringify(data),
    }[h] || ''));
    sheet.appendRow(line);
  } finally {
    lock.releaseLock();
  }
  return contractFor_(clientId);
}

/** Emails the contract link with the invoice attached. */
function sendContract(clientId) {
  const k = contractFor_(clientId);
  if (!k || ['Draft', 'Sent'].indexOf(k.status) === -1) throw new Error('Create the contract first.');
  const c = readClients_().find((x) => x.id === clientId);
  const s = settings_();
  if (c.email !== k.sentTo) throw new Error('The email address changed since this contract was made. Create it again.');

  let invoice = c.invoice;
  if (!invoice) {
    invoice = nextInvoice_();
    saveClient(clientId, { invoice: invoice });
  }
  const data = JSON.parse(k.data);
  const pdf = pdfBlob_(invoiceHtml_(data, invoice, s['e-Transfer email'] || CONFIG.ownerEmail), 'Invoice ' + invoice + ' - ' + CONFIG.senderName + '.pdf');
  try { savePdf_(pdf.copyBlob().setName(pdf.getName()), 'Invoices'); } catch (e) { console.error('invoice not saved to Drive', e); }
  const link = CONFIG.site + '/contract/?c=' + k.code;
  MailApp.sendEmail({
    to: c.email,
    replyTo: CONFIG.ownerEmail,
    name: CONFIG.senderName,
    subject: 'Your contract and invoice · ' + CONFIG.senderName,
    htmlBody: contractEmail_(data, link, invoice),
    body: contractText_(data, link, invoice),
    attachments: [pdf],
  });
  setContract_(k.id, { 'Sent on': new Date(), Status: 'Sent' });
  return contractFor_(clientId);
}

/* ---------- filling ---------- */

function contractData_(c, id, s) {
  const commercial = c.licence ? c.licence === 'Commercial' : (/brand/i.test(c.session) || !!c.business);
  const hours = Number(c.hours);
  const extraSteps = Math.max(0, Math.ceil((hours - 1) * 2 - 1e-9));
  const r = rates_(s, c.session);
  const base = r.base;
  const extraAmt = extraSteps * r.extra;
  const travel = Number(c.travel) || 0;
  const discount = Number(c.discountAmount) || 0;
  const total = Number(c.total);
  const deposit = Number(c.deposit) || round2_(total * Number(s['Deposit %']) / 100);
  const lines = [[r.brand ? 'Brand shoot: creative brief, planning and the first hour, at least 20 edited photos' : 'First hour, at least 20 edited photos', base]];
  if (extraSteps) lines.push([extraLabel_(extraSteps) + ' of extra time, +' + extraSteps * 10 + ' edited photos', extraAmt]);
  if (travel) lines.push(['Travel outside Winnipeg’s Perimeter', travel]);
  if (discount) lines.push([c.discountName || 'Discount', -discount]);
  const diff = round2_(total - lines.reduce((t, l) => t + l[1], 0));
  if (diff) lines.push([diff > 0 ? 'Additional services' : 'Adjustment', diff]);

  const lastName = String(c.name).trim().split(/\s+/).slice(-1)[0];
  const vars = {
    deposit: cash_(deposit), balance: cash_(total - deposit), total: cash_(total),
    etransfer: s['e-Transfer email'] || CONFIG.ownerEmail,
    reference: lastName + ' ' + Utilities.formatDate(day_(c.shootDate), CONFIG.tz, 'MMM d'),
    photos: String(20 + extraSteps * 10),
    gallery_due: Utilities.formatDate(galleryDueDate_(c, s), CONFIG.tz, 'MMMM d, yyyy'),
    gallery_months: String(s['Gallery months'] || 3),
    business: c.business || c.name,
    extra_terms: c.extraTerms || '',
  };
  const keep = (when) => !when || (when === 'commercial' && commercial) || (when === 'personal' && !commercial) || (when === 'extra' && !!c.extraTerms);
  const sections = CONTRACT_SECTIONS.filter((sec) => keep(sec.when)).map((sec) => ({
    h: sec.h,
    p: sec.p.filter((x) => typeof x === 'string' || keep(x.when)).map((x) => fillContract_(typeof x === 'string' ? x : x.t, vars)),
  }));

  const start = String(c.startTime).slice(0, 5);
  const end = addMinutes_(start, Math.round(hours * 60));
  const who = c.people || c.name;
  const sessionWord = sessionPhrase_(c.session).replace(/ session$/, '');
  return {
    id: id,
    created: fmt_(new Date()),
    title: c.project || (commercial && c.business ? c.business : c.name),
    session: c.session,
    licence: commercial ? 'Commercial' : 'Personal',
    intro: 'Please review this contract carefully. To make things official, it needs to be read and accepted. I look forward to working with you!',
    photographer: PHOTOGRAPHER,
    client: { name: c.name, business: commercial ? (c.business || '') : '', email: c.email, address: c.address || '' },
    shoot: {
      date: c.shootDate,
      dateLong: Utilities.formatDate(day_(c.shootDate), CONFIG.tz, 'EEEE, MMMM d, yyyy'),
      dateShort: Utilities.formatDate(day_(c.shootDate), CONFIG.tz, 'EEE, MMM d'),
      time: time12_(start) + ' to ' + time12_(end),
      length: hoursText_(hours),
      location: c.location,
      locations: Number(c.locations) || 1,
      photos: 20 + extraSteps * 10,
      galleryDue: Utilities.formatDate(galleryDueDate_(c, s), CONFIG.tz, 'MMM d'),
    },
    project: [
      'This agreement is for a ' + (sessionWord === 'shoot' ? 'photo' : sessionWord) + ' session for ' + who + ' on ' + Utilities.formatDate(day_(c.shootDate), CONFIG.tz, 'EEEE, MMMM d, yyyy') + ', from ' + time12_(start) + ' to ' + time12_(end) + ' (' + hoursText_(hours) + '), at ' + c.location + '.',
      'The Photographer will capture a mix of posed and candid images throughout the session. The Client will receive at least ' + (20 + extraSteps * 10) + ' professionally edited photos, delivered in a private online gallery.',
    ].concat(c.package ? [c.package] : []),
    price: { lines: lines, total: total, deposit: deposit, balance: round2_(total - deposit) },
    priceNote: 'Travel within Winnipeg’s Perimeter is included. Third-party costs, such as studio or location rentals, makeup artists and other services, are the Client’s responsibility and are not included in this total.',
    reference: vars.reference,
    etransfer: vars.etransfer,
    sections: sections,
  };
}

/** The gallery due date: the one set on the booking, or "Gallery weeks" after the shoot. */
function galleryDueDate_(c, s) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(c.galleryDue || ''))) return day_(c.galleryDue);
  return addDays_(day_(c.shootDate), 7 * Number(s['Gallery weeks'] || 4));
}

function fillContract_(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}

/* ---------- Contracts tab ---------- */

function contractsSheet_() {
  const ss = book_();
  let sh = ss.getSheetByName('Contracts');
  if (!sh) {
    sh = ss.insertSheet('Contracts');
    sh.appendRow(CONTRACT_COLUMNS);
    sh.getRange(1, 1, 1, CONTRACT_COLUMNS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

function readContracts_() {
  const rows = contractsSheet_().getDataRange().getValues();
  const head = rows.shift().map(String);
  const get = (r, n) => { const v = r[head.indexOf(n)]; return v instanceof Date ? fmt_(v) : String(v == null ? '' : v); };
  return rows.filter((r) => get(r, 'Contract ID')).map((r) => ({
    id: get(r, 'Contract ID'), clientId: get(r, 'Client ID'), code: get(r, 'Code'), created: get(r, 'Created'),
    sent: get(r, 'Sent on'), accepted: get(r, 'Accepted on'), acceptedName: get(r, 'Accepted name'),
    sentTo: get(r, 'Sent to'), pdf: get(r, 'PDF'), status: get(r, 'Status'), data: get(r, 'Data'),
  }));
}

/** The client's current contract (the newest one not replaced), or null. */
function contractFor_(clientId) {
  const list = readContracts_().filter((k) => k.clientId === clientId && k.status !== 'Replaced');
  return list.length ? list[list.length - 1] : null;
}

/** Short form of every current contract, for the page. */
function contractSummaries_() {
  const out = {};
  readContracts_().filter((k) => k.status !== 'Replaced').forEach((k) => {
    out[k.clientId] = { id: k.id, status: k.status, created: k.created, sent: k.sent, accepted: k.accepted, acceptedName: k.acceptedName, pdf: k.pdf, link: CONFIG.site + '/contract/?c=' + k.code };
  });
  return out;
}

function setContract_(id, values) {
  const sh = contractsSheet_();
  const rows = sh.getDataRange().getValues();
  const head = rows[0].map(String);
  const r = rows.findIndex((row, i) => i > 0 && String(row[head.indexOf('Contract ID')]) === id);
  if (r < 1) throw new Error('Contract not found.');
  Object.keys(values).forEach((k) => sh.getRange(r + 1, head.indexOf(k) + 1).setValue(values[k]));
}

/** Invoice numbers run 2026-001, 2026-002, … and restart each year. */
function nextInvoice_() {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const year = Utilities.formatDate(new Date(), CONFIG.tz, 'yyyy');
    const sh = book_().getSheetByName('Settings');
    const rows = sh.getDataRange().getValues();
    let r = rows.findIndex((x) => String(x[0]) === 'Last invoice');
    const last = r > -1 ? String(rows[r][1]) : '';
    const n = last.indexOf(year + '-') === 0 ? Number(last.split('-')[1]) + 1 : 1;
    const next = year + '-' + String(n).padStart(3, '0');
    if (r > -1) sh.getRange(r + 1, 2).setValue("'" + next);
    else sh.appendRow(['Last invoice', "'" + next]);
    return next;
  } finally {
    lock.releaseLock();
  }
}

/* ---------- small helpers ---------- */

function day_(iso) { const p = String(iso).split('-').map(Number); return new Date(p[0], p[1] - 1, p[2], 12); }
function addDays_(d, n) { const x = new Date(d.getTime()); x.setDate(x.getDate() + n); return x; }
function addMinutes_(hhmm, mins) { const p = hhmm.split(':').map(Number); const t = p[0] * 60 + p[1] + mins; return String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(t % 60).padStart(2, '0'); }
function time12_(hhmm) { const p = hhmm.split(':').map(Number); const h = p[0] % 12 || 12; return h + ':' + String(p[1]).padStart(2, '0') + ' ' + (p[0] >= 12 ? 'pm' : 'am'); }
function hoursText_(h) { return h === 1 ? '1 hour' : h + ' hours'; }
function extraLabel_(steps) { const m = steps * 30; return m < 60 ? m + ' minutes' : (m % 60 ? (m / 60) + ' hours' : (m / 60) + (m === 60 ? ' hour' : ' hours')); }
function cash_(n) { return '$' + Number(n).toFixed(2); }
