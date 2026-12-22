/**
 * rojr client system, phase 1: inquiries.
 *
 * Receives the Book page form and the mini sessions waitlist from rojr.co,
 * saves each one to the "rojr clients" Google Sheet, emails JR, and sends the
 * visitor a branded reply. Runs in JR's Google account (hello@rojr.co); nothing
 * else is involved.
 *
 * Phase 3 adds contracts: the contract page on rojr.co reads a contract by its
 * private code (doGet ?contract=) and posts the client's acceptance here, which
 * saves a signed PDF to Drive and emails it to the client and JR.
 *
 * Mini sessions (Minis.gs): the Book page reads the minis state (doGet ?minis=1) and books a
 * time here (kind=minibook).
 *
 * Phase 4 adds galleries: rojr.co/gallery reads a gallery by its code (doGet
 * ?gallery=) and posts the client's favourites (kind=fav) and their note about the
 * experience (kind=note) here.
 *
 * Install: see README.md in this folder. Run setup() once, then deploy as a web app.
 */

const CONFIG = {
  ownerEmail: 'hello@rojr.co',
  senderName: 'JR Francisco Photography',
  site: 'https://www.rojr.co',
  sheetName: 'rojr clients',
  minFillMs: 3000,        // forms filled faster than this are treated as bots
  repeatWindowSec: 60,    // one submission per email address per minute
  // Gmail files mail you send to yourself under Sent only. Alerts from the
  // script come from hello@rojr.co to hello@rojr.co, so after sending we move
  // them into the Inbox, unread.
  alertToInbox: true,
};

const TABS = {
  Clients: ['ID', 'Received', 'Name', 'Email', 'Session', 'Preferred date', 'Location idea', 'Message', 'Status', 'Shoot date', 'Notes'],
  Waitlist: ['Received', 'Email', 'Note'],
  Settings: ['Key', 'Value'],
};

const DEFAULT_SETTINGS = [
  ['Reply greeting', 'Thanks, {first_name}.'],
  ['Reply intro', "Got your message about a {session}. I'll be in touch within two days to set up a quick chat, where we'll talk ideas, outfits, location and timing."],
  ['Reply sign-off', 'Talk soon,'],
  ['Waitlist reply', "You're on the list. You'll hear first when mini sessions open."],
  ['Note tags', 'Great communication, Well organized, Made me feel comfortable, Easy to work with, Creative ideas, Fun shoot, Love the photos'],
];

/** Run once from the Apps Script editor: creates the Sheet and remembers it. */
function setup() {
  const props = PropertiesService.getScriptProperties();
  let ss;
  const existing = props.getProperty('SHEET_ID');
  if (existing) {
    ss = SpreadsheetApp.openById(existing);
  } else {
    ss = SpreadsheetApp.create(CONFIG.sheetName);
    props.setProperty('SHEET_ID', ss.getId());
  }
  Object.keys(TABS).forEach((name) => {
    const sheet = ss.getSheetByName(name) || ss.insertSheet(name);
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(TABS[name]);
      sheet.getRange(1, 1, 1, TABS[name].length).setFontWeight('bold');
      sheet.setFrozenRows(1);
    }
  });
  const first = ss.getSheetByName('Sheet1');
  if (first && ss.getSheets().length > 1) ss.deleteSheet(first);
  const settings = ss.getSheetByName('Settings');
  if (settings.getLastRow() === 1) DEFAULT_SETTINGS.forEach((r) => settings.appendRow(r));
  const statuses = SpreadsheetApp.newDataValidation()
    .requireValueInList(['New', 'Chatted', 'Booked', 'Shot', 'Editing', 'Delivered', 'Declined', 'Archived'], true).build();
  ss.getSheetByName('Clients').getRange('I2:I').setDataValidation(statuses);
  Logger.log('Sheet ready: ' + ss.getUrl());
  return ss.getUrl();
}

/** The contract page asks for a contract here (?contract=<code>). Otherwise a quick check that the web app is live. */
function doGet(e) {
  if (e && e.parameter && e.parameter.minis) {
    try { return json_(minisState_(String(e.parameter.access || ''))); } catch (err) { console.error(err); return json_({ ok: false }); }
  }
  const gcode = String((e && e.parameter && e.parameter.gallery) || '');
  if (gcode) return galleryJson_(gcode);
  const code = String((e && e.parameter && e.parameter.contract) || '');
  if (!code) return ContentService.createTextOutput('rojr inquiries are running.');
  if (!/^[a-f0-9]{16}$/.test(code)) return json_({ ok: false });
  const k = findContract_(code);
  if (!k || ['Draft', 'Sent', 'Accepted'].indexOf(k.status) === -1) return json_({ ok: false });
  return json_({ ok: true, status: k.status, acceptedName: k.acceptedName, acceptedOn: k.accepted, contract: JSON.parse(k.data) });
}

/** The form posts here. */
function doPost(e) {
  const p = (e && e.parameter) || {};
  try {
    if (p.kind === 'accept') return handleAccept_(p);
    if (p.kind === 'fav') return handleFavourite_(p);
    if (p.kind === 'note') return handleNote_(p);
    if (p.kind === 'minibook') return json_(minisBook_(p));         // mini session booking (Minis.gs)
    if (p.website) return ok_();                                   // honeypot filled in: a bot
    if (Number(p.t || 0) < CONFIG.minFillMs) return ok_();          // filled too fast: a bot
    const email = clean_(p.email, 200).toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json_({ ok: false, error: 'email' });

    const cache = CacheService.getScriptCache();
    const key = 'seen:' + email;
    if (cache.get(key)) return ok_();                               // repeat within a minute
    cache.put(key, '1', CONFIG.repeatWindowSec);

    const lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      if (p.kind === 'waitlist') handleWaitlist_(email, p);
      else handleInquiry_(email, p);
    } finally {
      lock.releaseLock();
    }
    return ok_();
  } catch (err) {
    console.error(err);
    return json_({ ok: false, error: 'server' });
  }
}

function handleInquiry_(email, p) {
  const inquiry = {
    id: newId_(),
    received: new Date(),
    name: clean_(p.name, 120),
    email: email,
    session: clean_(p.session, 80) || 'Not sure yet',
    date: clean_(p.date, 20),
    location: clean_(p.location, 200),
    message: clean_(p.message, 5000),
  };
  sheet_('Clients').appendRow([
    inquiry.id, inquiry.received, cell_(inquiry.name), cell_(inquiry.email), cell_(inquiry.session),
    cell_(inquiry.date), cell_(inquiry.location), cell_(inquiry.message), 'New', '', '',
  ]);

  // To JR: reply goes straight to the client.
  MailApp.sendEmail({
    to: CONFIG.ownerEmail,
    replyTo: inquiry.email,
    name: 'rojr inquiries',
    subject: 'New inquiry: ' + (inquiry.name || inquiry.email) + ', ' + inquiry.session + ' (' + inquiry.id + ')',
    htmlBody: ownerInquiryEmail_(inquiry, sheet_('Clients').getParent().getUrl()),
    body: ownerInquiryText_(inquiry),
  });
  alertToInbox_(inquiry.id);

  // To the client: the branded "inquiry received" email.
  const s = settings_();
  const vars = { first_name: firstName_(inquiry.name), session: sessionPhrase_(inquiry.session) };
  MailApp.sendEmail({
    to: inquiry.email,
    replyTo: CONFIG.ownerEmail,
    name: CONFIG.senderName,
    subject: clientSubject_(inquiry.id),
    htmlBody: clientInquiryEmail_(inquiry, s, vars),
    body: clientInquiryText_(inquiry, s, vars),
  });
}

function handleWaitlist_(email, p) {
  sheet_('Waitlist').appendRow([new Date(), cell_(email), cell_(clean_(p.note, 300))]);
  MailApp.sendEmail({
    to: CONFIG.ownerEmail,
    name: 'rojr inquiries',
    subject: 'Mini sessions waitlist: ' + email,
    body: email + ' joined the mini sessions waitlist.',
  });
  alertToInbox_('Mini sessions waitlist: ' + email);
  MailApp.sendEmail({
    to: email,
    replyTo: CONFIG.ownerEmail,
    name: CONFIG.senderName,
    subject: "You're on the mini sessions list",
    htmlBody: clientWaitlistEmail_(settings_()),
    body: settings_()['Waitlist reply'] + '\n\nJR\nhello@rojr.co · ' + CONFIG.site,
  });
}

/* ---------- contracts (phase 3) ---------- */

function handleAccept_(p) {
  const code = String(p.code || '');
  const name = clean_(p.name, 120).replace(/\s+/g, ' ');
  if (!/^[a-f0-9]{16}$/.test(code) || p.agree !== '1' || name.length < 3) return json_({ ok: false, error: 'input' });
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let k;
  try {
    k = findContract_(code);
    if (!k) return json_({ ok: false });
    if (k.status === 'Accepted') return ok_();                      // already done: nothing to repeat
    if (k.status !== 'Sent') return json_({ ok: false, error: 'not-sent' });
    const at = Utilities.formatDate(new Date(), 'America/Winnipeg', "MMMM d, yyyy 'at' h:mm a z");
    setContractRow_(k.row, { 'Accepted on': new Date(), 'Accepted name': cell_(name), Status: 'Accepted' });
    k.acc = { name: name, at: at };
  } finally {
    lock.releaseLock();
  }
  // The acceptance is recorded; the PDF and emails follow. A failure here never undoes it.
  try {
    const d = JSON.parse(k.data);
    const pdf = pdfBlob_(contractHtml_(d, k.acc), 'Contract ' + d.id + ' - ' + d.title + ' (accepted).pdf');
    let url = '';
    try { url = savePdf_(pdf.copyBlob().setName(pdf.getName()), 'Contracts'); } catch (err) { console.error('PDF not saved to Drive', err); }
    if (url) setContractRow_(k.row, { PDF: url });
    MailApp.sendEmail({
      to: d.client.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
      subject: 'Contract accepted · ' + CONFIG.senderName,
      htmlBody: acceptedClientEmail_(d, k.acc), body: acceptedClientText_(d, k.acc), attachments: [pdf],
    });
    MailApp.sendEmail({
      to: CONFIG.ownerEmail, name: 'rojr contracts',
      subject: 'Contract accepted: ' + d.title + ' (' + d.id + ')',
      htmlBody: acceptedOwnerEmail_(d, k.acc), body: k.acc.name + ' accepted contract ' + d.id + ' on ' + k.acc.at + '.', attachments: [pdf.copyBlob().setName(pdf.getName())],
    });
    alertToInbox_(d.id);
  } catch (err) {
    console.error('accept follow-up', err);
  }
  return ok_();
}

function findContract_(code) {
  const sh = sheet_('Contracts');
  if (!sh) return null;
  const rows = sh.getDataRange().getValues();
  const head = rows[0].map(String);
  const i = rows.findIndex((r, n) => n > 0 && String(r[head.indexOf('Code')]) === code);
  if (i < 1) return null;
  const get = (n) => { const v = rows[i][head.indexOf(n)]; return v instanceof Date ? Utilities.formatDate(v, 'America/Winnipeg', 'yyyy-MM-dd') : String(v == null ? '' : v); };
  return { row: i + 1, status: get('Status'), data: get('Data'), accepted: get('Accepted on'), acceptedName: get('Accepted name') };
}

function setContractRow_(row, values) {
  const sh = sheet_('Contracts');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  Object.keys(values).forEach((k) => sh.getRange(row, head.indexOf(k) + 1).setValue(values[k]));
}

function settingsSheet_() { return sheet_('Settings'); }

/* ---------- galleries (phase 4) ---------- */

function galleryJson_(code) {
  if (!/^[a-f0-9]{20}$/.test(code)) return json_({ ok: false });
  const g = findGallery_(code);
  if (!g || ['Ready', 'Sent'].indexOf(g.status) === -1) return json_({ ok: false });
  const today = Utilities.formatDate(new Date(), 'America/Winnipeg', 'yyyy-MM-dd');
  if (g.expires && g.expires < today) return json_({ ok: false, expired: true, expires: g.expires });
  if (g.status === 'Sent' && !g.opened) setGalleryRow_(g.row, { 'Opened on': new Date() });
  const client = findClient_(g.clientId) || {};
  const zip = g.zip ? JSON.parse(g.zip) : null;
  return json_({
    ok: true,
    preview: g.status !== 'Sent',
    title: client.project || client.name || 'Your gallery',
    session: client.session || '',
    date: client.shootDate || '',
    expires: g.expires,
    cover: g.cover,   // the photo chosen in the client manager; blank means the first one
    photos: JSON.parse(g.photos || '[]').map((p) => ({ id: p[0], name: p[1], w: p[2] || 0, h: p[3] || 0 })),
    zip: zip ? { id: zip[0], name: zip[1], size: zip[2] } : null,
    favourites: JSON.parse(g.favourites || '[]'),
    // The note box shows only when this is here. The note itself is never sent back: anyone with the link could read it.
    note: g.notesReady ? { left: !!g.noteOn, tags: noteTags_() } : null,
  });
}

/** A heart on a photo, from the gallery page. Only photos in that gallery count. */
function handleFavourite_(p) {
  const code = String(p.code || ''), id = String(p.id || '');
  if (!/^[a-f0-9]{20}$/.test(code) || !/^[\w-]{10,80}$/.test(id)) return json_({ ok: false });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const g = findGallery_(code);
    if (!g || g.status !== 'Sent') return json_({ ok: false });
    const ids = JSON.parse(g.photos || '[]').map((x) => x[0]);
    if (ids.indexOf(id) === -1) return json_({ ok: false });
    const favs = JSON.parse(g.favourites || '[]').filter((x) => ids.indexOf(x) > -1 && x !== id);
    if (p.on === '1') favs.push(id);
    setGalleryRow_(g.row, { Favourites: JSON.stringify(favs) });
    return json_({ ok: true, favourites: favs });
  } finally {
    lock.releaseLock();
  }
}

/** The client's note about their experience (tags, words or both), from the gallery page. One per gallery. */
function handleNote_(p) {
  const code = String(p.code || ''), text = clean_(p.note, 2000), share = p.share === '1';
  const picked = clean_(p.tags, 1000).split('|');
  const tags = noteTags_().filter((t) => picked.indexOf(t) > -1);   // only tags from the list count
  if (!/^[a-f0-9]{20}$/.test(code) || (text.length < 2 && !tags.length)) return json_({ ok: false, error: 'input' });
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  let g;
  try {
    g = findGallery_(code);
    const today = Utilities.formatDate(new Date(), 'America/Winnipeg', 'yyyy-MM-dd');
    if (!g || g.status !== 'Sent' || !g.notesReady || (g.expires && g.expires < today)) return json_({ ok: false });
    if (g.noteOn) return ok_();                                      // already left: keep the first one
    setGalleryRow_(g.row, { 'Client note': cell_(text), 'Note tags': cell_(tags.join(', ')), 'Note OK to share': share ? 'Yes' : 'No', 'Note left on': new Date() });
  } finally {
    lock.releaseLock();
  }
  // The note is saved; a problem with the alert never undoes it.
  try {
    const client = findClient_(g.clientId) || {};
    const n = { name: client.name || 'A client', project: client.project || '', text: text, tags: tags.join(', '), share: share };
    const subject = 'New client note: ' + n.name + ' (' + g.clientId + ')';
    MailApp.sendEmail({ to: CONFIG.ownerEmail, name: 'rojr galleries', subject: subject, htmlBody: ownerNoteEmail_(n), body: ownerNoteText_(n) });
    alertToInbox_(subject);
  } catch (err) {
    console.error('note alert', err);
  }
  return ok_();
}

/** The tags a client can pick, from "Note tags" in Settings (separated by commas). Blank means no tags. */
function noteTags_() {
  return String(settings_()['Note tags'] || '').split(',').map((t) => t.trim()).filter(Boolean).slice(0, 12);
}

function findGallery_(code) {
  const sh = sheet_('Galleries');
  if (!sh) return null;
  const rows = sh.getDataRange().getValues();
  const head = rows[0].map(String);
  const i = rows.findIndex((r, n) => n > 0 && String(r[head.indexOf('Code')]) === code);
  if (i < 1) return null;
  const get = (n) => { const v = rows[i][head.indexOf(n)]; return v instanceof Date ? Utilities.formatDate(v, 'America/Winnipeg', 'yyyy-MM-dd') : String(v == null ? '' : v); };
  return { row: i + 1, clientId: get('Client ID'), status: get('Status'), expires: get('Expires on'), opened: get('Opened on'), photos: get('Photos'), zip: get('ZIP'), favourites: get('Favourites'), cover: get('Cover'),
    notesReady: ['Client note', 'Note tags', 'Note OK to share', 'Note left on'].every((n) => head.indexOf(n) > -1), noteOn: get('Note left on') };
}

function setGalleryRow_(row, values) {
  const sh = sheet_('Galleries');
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  Object.keys(values).forEach((k) => sh.getRange(row, head.indexOf(k) + 1).setValue(values[k]));
}

/** Name, session and shoot date for a gallery's heading. */
function findClient_(id) {
  const rows = sheet_('Clients').getDataRange().getValues();
  const head = rows[0].map(String);
  const r = rows.find((x, n) => n > 0 && String(x[head.indexOf('ID')]) === id);
  if (!r) return null;
  const d = r[head.indexOf('Shoot date')];
  const col = (n) => (head.indexOf(n) > -1 ? String(r[head.indexOf(n)] || '') : '');
  return { project: col('Project'), name: String(r[head.indexOf('Name')] || ''), session: String(r[head.indexOf('Session')] || ''), shootDate: d instanceof Date ? Utilities.formatDate(d, 'America/Winnipeg', 'yyyy-MM-dd') : String(d || '') };
}

/* ---------- helpers ---------- */

/** Finds the alert just sent to yourself and puts it in the Inbox, unread. */
function alertToInbox_(marker) {
  if (!CONFIG.alertToInbox) return;
  try {
    for (let i = 0; i < 5; i++) {
      Utilities.sleep(1500);
      const threads = GmailApp.search('in:sent newer_than:1d "' + marker.replace(/"/g, '') + '"', 0, 1);
      if (threads.length) {
        threads[0].moveToInbox();
        threads[0].markUnread();
        return;
      }
    }
  } catch (err) {
    console.error('alertToInbox_', err);   // never block the inquiry over this
  }
}

function sheet_(name) {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id).getSheetByName(name);
}

function settings_() {
  const rows = sheet_('Settings').getDataRange().getValues().slice(1);
  const out = {};
  DEFAULT_SETTINGS.forEach((r) => { out[r[0]] = r[1]; });
  rows.forEach((r) => { if (r[0]) out[String(r[0])] = String(r[1]); });
  return out;
}

function fill_(text, vars) {
  return String(text).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
}

function clean_(v, max) {
  return String(v == null ? '' : v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '').trim().slice(0, max);
}

/** Subject of the client's confirmation; JR's reply button reuses it so the thread stays together. */
function clientSubject_(id) {
  return 'Your inquiry with ' + CONFIG.senderName + ' · ' + id;
}

/** Stops typed text that starts with =, +, - or @ from running as a spreadsheet formula. */
function cell_(v) {
  const s = String(v == null ? '' : v);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

/** "Portraits" → "portrait session", "Something else" → "shoot", for the reply's first line. */
function sessionPhrase_(session) {
  const map = { 'portraits': 'portrait session', 'couples & engagements': 'couples session', 'families': 'family session', 'brand & editorial': 'brand session', 'models': 'model session' };
  return map[String(session).toLowerCase()] || 'shoot';
}

function firstName_(name) {
  const f = String(name || '').trim().split(/\s+/)[0];
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : 'there';
}

function newId_() {
  const d = Utilities.formatDate(new Date(), 'America/Winnipeg', 'yyMMdd');
  return 'RJ-' + d + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
}

function ok_() { return json_({ ok: true }); }

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
