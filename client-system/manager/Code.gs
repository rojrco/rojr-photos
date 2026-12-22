/**
 * rojr client manager, phase 2.
 *
 * JR's private page for running every booking from first inquiry to delivered
 * gallery. It lives inside the "rojr clients" Sheet (Extensions › Apps Script),
 * reads and writes that Sheet, and opens only for JR's own Google account.
 *
 * Install: see ../README.md, "Phase 2". Run setup() once, then deploy as a web app
 * with access "Only myself".
 */

const CONFIG = {
  ownerEmail: 'hello@rojr.co',
  senderName: 'JR Francisco Photography',
  site: 'https://www.rojr.co',
  tz: 'America/Winnipeg',
};

const STATUSES = ['New', 'Chatted', 'Booked', 'Shot', 'Editing', 'Delivered', 'Declined', 'Archived'];

// The phase 1 columns come first, in the order the inquiry form writes them.
// setup() adds any that are missing at the end, so nothing existing moves.
const COLUMNS = [
  'ID', 'Received', 'Name', 'Email', 'Session', 'Preferred date', 'Location idea', 'Message', 'Status', 'Shoot date', 'Notes',
  'Phone', 'Instagram', 'Pinterest', 'Start time', 'Length (hours)', 'Location',
  'Total', 'Deposit', 'Deposit paid on', 'Balance paid on', 'Payment method',
  'Gallery link', 'Gallery sent on', 'Updated',
  // Phase 3: contract details
  'Business name', 'Address', 'People', 'Package', 'Locations', 'Travel fee', 'Discount', 'Discount amount', 'Licence', 'Extra terms', 'Invoice #',
  // A name for this booking, so a returning client's projects stay apart (gallery title, Drive folder, contract heading).
  'Project',
  // Phase 5
  'Reminder sent', 'Calendar event',
  // A gallery due date set by hand; blank means "Gallery weeks" after the shoot.
  'Gallery due',
];

// Field names the page uses, mapped to Sheet columns.
const FIELDS = {
  id: 'ID', received: 'Received', name: 'Name', email: 'Email', session: 'Session',
  preferredDate: 'Preferred date', locationIdea: 'Location idea', message: 'Message', status: 'Status',
  shootDate: 'Shoot date', notes: 'Notes', phone: 'Phone', instagram: 'Instagram', pinterest: 'Pinterest',
  startTime: 'Start time', hours: 'Length (hours)', location: 'Location', total: 'Total', deposit: 'Deposit',
  depositPaid: 'Deposit paid on', balancePaid: 'Balance paid on', method: 'Payment method',
  galleryLink: 'Gallery link', gallerySent: 'Gallery sent on', updated: 'Updated',
  business: 'Business name', address: 'Address', people: 'People', package: 'Package', locations: 'Locations',
  travel: 'Travel fee', discountName: 'Discount', discountAmount: 'Discount amount', licence: 'Licence',
  extraTerms: 'Extra terms', invoice: 'Invoice #', project: 'Project',
  reminderSent: 'Reminder sent', calendarId: 'Calendar event', galleryDue: 'Gallery due',
};
const EDITABLE = ['name', 'email', 'session', 'status', 'shootDate', 'notes', 'phone', 'instagram', 'pinterest',
  'startTime', 'hours', 'location', 'total', 'method', 'galleryLink', 'gallerySent', 'depositPaid', 'balancePaid',
  'business', 'address', 'people', 'package', 'locations', 'travel', 'discountName', 'discountAmount', 'licence', 'extraTerms', 'invoice', 'project', 'galleryDue'];
const NUMBER_FIELDS = ['hours', 'total', 'deposit', 'travel', 'discountAmount', 'locations'];
const DATE_FIELDS = ['received', 'shootDate', 'depositPaid', 'balancePaid', 'gallerySent', 'updated', 'reminderSent', 'galleryDue'];

const DEFAULT_SETTINGS = [
  ['Base price', '200'],
  ['Extra 30 min', '50'],
  ['Brand base price', '500'],
  ['Brand extra 30 min', '50'],
  ['Deposit %', '25'],
  ['Gallery weeks', '4'],
  ['Gallery months', '3'],
  ['e-Transfer email', 'hello@rojr.co'],
  ['Reply draft', "Thanks again for reaching out about a {session}. I'd love to set up a quick chat to talk ideas, outfits, location and timing. What days and times work for you this week?\n\nTalk soon,\nJR"],
];

/* ---------- install ---------- */

/** Run once from the Apps Script editor (opened from the Sheet). */
function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Open this script from the "rojr clients" Sheet: Extensions › Apps Script.');
  PropertiesService.getScriptProperties().setProperty('SHEET_ID', ss.getId());

  const clients = ss.getSheetByName('Clients');
  const have = clients.getRange(1, 1, 1, Math.max(1, clients.getLastColumn())).getValues()[0].map(String);
  const missing = COLUMNS.filter((c) => have.indexOf(c) === -1);
  if (missing.length) {
    const start = have.filter(Boolean).length + 1;
    clients.getRange(1, start, 1, missing.length).setValues([missing]).setFontWeight('bold');
  }
  const settings = ss.getSheetByName('Settings');
  const keys = settings.getDataRange().getValues().map((r) => String(r[0]));
  DEFAULT_SETTINGS.concat(POLISH_SETTINGS).forEach((r) => { if (keys.indexOf(r[0]) === -1) settings.appendRow(r); });
  contractsSheet_();
  galleriesSheet_();
  waitlistSheet_();
  installDailyTimer_();
  Logger.log('Client manager ready. Added columns: ' + (missing.join(', ') || 'none'));
}

/* ---------- the page ---------- */

function doGet() {
  return HtmlService.createHtmlOutputFromFile('Index')
    .setTitle('rojr clients')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setFaviconUrl(CONFIG.site + '/email/logo.png');
}

/** Everything the page needs in one call. */
function getData() {
  const ss = book_();
  return {
    clients: readClients_(),
    contracts: contractSummaries_(),
    galleries: gallerySummaries_(),
    settings: settings_(),
    sheetUrl: ss.getUrl(),
    today: fmt_(new Date()),
    statuses: STATUSES,
  };
}

/** Saves edits from a client page. Fills in the total and deposit from the length when needed. */
function saveClient(id, patch) {
  return withRow_(id, (row) => {
    const s = settings_();
    EDITABLE.forEach((k) => { if (patch && k in patch) row[k] = patch[k]; });
    const priced = ['hours', 'travel', 'discountAmount', 'session'].some((k) => patch && k in patch);
    const p = price_(row.hours, s, row.session);
    if (priced && !('total' in patch)) row.total = p === '' ? '' : p + (Number(row.travel) || 0) - (Number(row.discountAmount) || 0);
    if (priced || (patch && 'total' in patch)) {
      row.deposit = row.total === '' ? '' : round2_(Number(row.total) * Number(s['Deposit %']) / 100);
    }
    if (patch && patch.status && STATUSES.indexOf(patch.status) === -1) throw new Error('Unknown status: ' + patch.status);
    return row;
  });
}

/** Adds a client by hand (a booking that came by Instagram or text, say). */
function addClient(fields) {
  const f = fields || {};
  if (!String(f.name || '').trim()) throw new Error('Add a name.');
  const sheet = clientsSheet_();
  const head = header_(sheet);
  const id = newId_();
  const row = new Array(head.length).fill('');
  head.forEach((h, i) => {
    if (h === 'ID') row[i] = id;
    if (h === 'Received') row[i] = new Date();
    if (h === 'Status') row[i] = STATUSES.indexOf(f.status) > -1 ? f.status : 'Chatted';
  });
  sheet.appendRow(row);
  const patch = Object.assign({}, f);
  delete patch.status;   // already set on the new row
  return saveClient(id, patch);
}

/** Marks the deposit or balance paid today. A paid deposit moves an early booking to Booked. With `receipt`, emails the client. */
function markPaid(id, which, method, receipt) {
  const before = readClients_().find((x) => x.id === id);
  const saved = withRow_(id, (row) => {
    const today = fmt_(new Date());
    if (which === 'deposit') {
      row.depositPaid = row.depositPaid || today;
      if (['New', 'Chatted'].indexOf(row.status) > -1) row.status = 'Booked';
    } else if (which === 'balance') {
      row.balancePaid = row.balancePaid || today;
      if (!row.depositPaid) row.depositPaid = today;   // paid in full at once
    } else {
      throw new Error('Pick deposit or balance.');
    }
    if (method) row.method = method;
    return row;
  });
  if (receipt && saved.email && saved.total !== '') {
    const total = Number(saved.total), dep = Number(saved.deposit) || 0;
    const amount = which === 'deposit' ? dep : (before && before.depositPaid ? total - dep : total);
    const left = which === 'deposit' ? total - dep : 0;
    const c = Object.assign({}, saved, { paidOn: which === 'deposit' ? saved.depositPaid : saved.balancePaid });
    MailApp.sendEmail({
      to: saved.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
      subject: (which === 'deposit' ? 'Deposit received' : 'Payment received') + ' · ' + CONFIG.senderName,
      htmlBody: paymentEmail_(c, which, amount, left), body: paymentText_(c, which, amount, left),
    });
  }
  return saved;
}

/** Undo for a paid mark tapped by mistake. */
function clearPaid(id, which) {
  return withRow_(id, (row) => {
    if (which === 'deposit') row.depositPaid = '';
    if (which === 'balance') row.balancePaid = '';
    return row;
  });
}

/** Makes a Gmail draft reply to the client from the "Reply draft" wording in Settings. */
function replyDraft(id) {
  const c = readClients_().find((x) => x.id === id);
  if (!c) throw new Error('Client not found.');
  if (!c.email) throw new Error('This client has no email address yet.');
  const s = settings_();
  const body = 'Hi ' + firstName_(c.name) + ',\n\n' + fill_(s['Reply draft'], { first_name: firstName_(c.name), session: sessionPhrase_(c.session) });
  const subject = 'Re: ' + clientSubject_(c.id);
  const draft = GmailApp.createDraft(c.email, subject, body, { name: CONFIG.senderName, replyTo: CONFIG.ownerEmail });
  const msgId = draft.getMessage().getId();
  return { url: 'https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(CONFIG.ownerEmail) + '#drafts?compose=' + msgId };
}

/** Emails to and from this client, newest first, for the client page. */
function emailHistory(email) {
  const e = String(email || '').trim().toLowerCase();
  if (!/^[^\s@"()]+@[^\s@"()]+\.[^\s@"()]+$/.test(e)) return [];
  const threads = GmailApp.search('(to:' + e + ' OR from:' + e + ') -in:trash', 0, 15);
  return threads.map((t) => ({
    subject: t.getFirstMessageSubject() || '(no subject)',
    date: fmt_(t.getLastMessageDate()),
    count: t.getMessageCount(),
    url: 'https://mail.google.com/mail/u/?authuser=' + encodeURIComponent(CONFIG.ownerEmail) + '#all/' + t.getId(),
  }));
}

/* ---------- Sheet access ---------- */

function book_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (id) return SpreadsheetApp.openById(id);
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('Run setup() first.');
  return ss;
}

function clientsSheet_() { return book_().getSheetByName('Clients'); }
function settingsSheet_() { return book_().getSheetByName('Settings'); }

function header_(sheet) {
  return sheet.getRange(1, 1, 1, sheet.getLastColumn()).getValues()[0].map(String);
}

function readClients_() {
  const sheet = clientsSheet_();
  const values = sheet.getDataRange().getValues();
  const head = values.shift().map(String);
  return values.filter((r) => r[head.indexOf('ID')]).map((r) => toClient_(head, r));
}

function toClient_(head, r) {
  const c = {};
  Object.keys(FIELDS).forEach((k) => {
    const i = head.indexOf(FIELDS[k]);
    let v = i > -1 ? r[i] : '';
    if (v instanceof Date) v = k === 'startTime' ? Utilities.formatDate(v, CONFIG.tz, 'HH:mm') : fmt_(v);
    else if (DATE_FIELDS.indexOf(k) > -1) v = toIsoDate_(v);
    else if (k === 'startTime') v = String(v || '').replace(/^'+/, '');
    c[k] = v === null || v === undefined ? '' : (typeof v === 'number' ? v : String(v));
  });
  if (!c.status) c.status = 'New';
  return c;
}

/** Finds the client's row, lets fn change it, writes it back and returns the client. */
function withRow_(id, fn) {
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const sheet = clientsSheet_();
    const values = sheet.getDataRange().getValues();
    const head = values[0].map(String);
    const idCol = head.indexOf('ID');
    const r = values.findIndex((row, i) => i > 0 && String(row[idCol]) === String(id));
    if (r < 1) throw new Error('Client not found.');
    const row = toClient_(head, values[r]);
    const before = Object.assign({}, row);
    const out = fn(row) || row;
    out.updated = fmt_(new Date());
    try { out.calendarId = syncCalendar_(out, before); } catch (e) { console.error('calendar sync', e); }
    const line = values[r].slice();
    Object.keys(FIELDS).forEach((k) => {
      const i = head.indexOf(FIELDS[k]);
      if (i === -1 || k === 'id' || k === 'received') return;
      line[i] = toCell_(k, out[k]);
    });
    sheet.getRange(r + 1, 1, 1, line.length).setValues([line]);
    return toClient_(head, line);
  } finally {
    lock.releaseLock();
  }
}

function toCell_(k, v) {
  if (v === undefined || v === null || v === '') return '';
  if (DATE_FIELDS.indexOf(k) > -1 && /^\d{4}-\d{2}-\d{2}$/.test(String(v))) {
    const p = String(v).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  if (NUMBER_FIELDS.indexOf(k) > -1) {
    const n = Number(v);
    return isNaN(n) ? '' : n;
  }
  if (k === 'startTime') return "'" + String(v).slice(0, 5);   // stays as typed, e.g. 15:30
  if (k === 'invoice') return "'" + String(v);                // 2026-001, never a date
  return cell_(String(v).slice(0, 5000));
}

function settings_() {
  const out = {};
  DEFAULT_SETTINGS.concat(POLISH_SETTINGS).forEach((r) => { out[r[0]] = r[1]; });
  book_().getSheetByName('Settings').getDataRange().getValues().slice(1)
    .forEach((r) => { if (r[0]) out[String(r[0])] = String(r[1]); });
  return out;
}

/* ---------- helpers ---------- */

/** $200 for the first hour, then $50 per extra 30 minutes (from Settings). */
/** Brand & editorial shoots have their own rates (creative brief and planning included). */
function rates_(s, session) {
  const brand = /brand/i.test(String(session || ''));
  return {
    brand: brand,
    base: Number(brand ? s['Brand base price'] || 500 : s['Base price']),
    extra: Number(brand ? s['Brand extra 30 min'] || s['Extra 30 min'] : s['Extra 30 min']),
  };
}

function price_(hours, s, session) {
  const h = Number(hours);
  if (!h || h <= 0) return '';
  const extra = Math.max(0, Math.ceil((h - 1) * 2 - 1e-9));
  const r = rates_(s, session);
  return r.base + extra * r.extra;
}

function round2_(n) { return Math.round(n * 100) / 100; }

function fmt_(d) { return Utilities.formatDate(d, CONFIG.tz, 'yyyy-MM-dd'); }

function toIsoDate_(v) {
  const s = String(v || '').trim();
  return /^\d{4}-\d{2}-\d{2}/.test(s) ? s.slice(0, 10) : s;
}

function fill_(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}

/** Same subject as the client's confirmation email, so replies stay in one thread. */
function clientSubject_(id) {
  return 'Your inquiry with ' + CONFIG.senderName + ' · ' + id;
}

/** Stops text that starts with =, +, - or @ from running as a spreadsheet formula. */
function cell_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function sessionPhrase_(session) {
  const map = { 'portraits': 'portrait session', 'couples & engagements': 'couples session', 'families': 'family session', 'brand & editorial': 'brand session', 'models': 'model session' };
  return map[String(session).toLowerCase()] || 'shoot';
}

function firstName_(name) {
  const f = String(name || '').trim().split(/\s+/)[0];
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : 'there';
}

function newId_() {
  const d = Utilities.formatDate(new Date(), CONFIG.tz, 'yyMMdd');
  return 'RJ-' + d + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
}
