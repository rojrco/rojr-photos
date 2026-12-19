/**
 * rojr client system, phase 1: inquiries.
 *
 * Receives the Book page form and the mini sessions waitlist from rojr.co,
 * saves each one to the "rojr clients" Google Sheet, emails JR, and sends the
 * visitor a branded reply. Runs in JR's Google account (hello@rojr.co); nothing
 * else is involved.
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

/** A quick check that the web app is live: open its URL in a browser. */
function doGet() {
  return ContentService.createTextOutput('rojr inquiries are running.');
}

/** The form posts here. */
function doPost(e) {
  const p = (e && e.parameter) || {};
  try {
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
