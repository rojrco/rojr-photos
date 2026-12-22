/**
 * Phase 5: the finishing touches, client manager side.
 *
 * - dailyJobs() runs every morning (setup() installs the timer): shoot reminders for
 *   tomorrow, "gallery closes in a week" emails, note requests a week after delivery, and closing expired galleries.
 * - syncCalendar_() keeps one Google Calendar event per booking on hello@rojr.co's calendar.
 * - emailPreviews() / sendTestEmail(): every email, filled with a sample client.
 * - getWaitlist() / sendMinis(): the "minis are open" email to the waitlist.
 */

const POLISH_SETTINGS = [
  ['Reminder note', 'Wear what we planned, bring any outfit changes or props, and arrive a few minutes early so we can use every minute.'],
  ['Calendar sync', 'Yes'],
  ['Daily emails', 'Yes'],
  ['Note request email', 'Yes'],
  ['Note request days', '7'],
  ['Note tags', 'Great communication, Well organized, Made me feel comfortable, Easy to work with, Creative ideas, Fun shoot, Love the photos'],
];

/* ---------- the daily timer ---------- */

/** Installs the 8 am daily timer (replacing an old one). Called by setup(). */
function installDailyTimer_() {
  ScriptApp.getProjectTriggers().filter((t) => t.getHandlerFunction() === 'dailyJobs').forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('dailyJobs').timeBased().everyDays(1).atHour(8).inTimezone(CONFIG.tz).create();
}

/** Runs every morning. Each part is separate, so one problem doesn't stop the others. */
function dailyJobs() {
  const s = settings_();
  const log = [];
  if (String(s['Daily emails']).toLowerCase() !== 'no') {
    try { log.push(sendShootReminders_(s)); } catch (e) { console.error('reminders', e); }
    try { log.push(sendClosingReminders_()); } catch (e) { console.error('closing', e); }
    try { log.push(sendNoteRequests_(s)); } catch (e) { console.error('note requests', e); }
  }
  try { log.push(closeExpiredGalleries_()); } catch (e) { console.error('expire', e); }
  console.log(log.filter(Boolean).join(' · ') || 'Nothing to do today.');
}

/** Emails each booked client whose shoot is tomorrow. */
function sendShootReminders_(s) {
  const tomorrow = Utilities.formatDate(new Date(Date.now() + 864e5), CONFIG.tz, 'yyyy-MM-dd');
  const due = readClients_().filter((c) => c.shootDate === tomorrow && c.email && !c.reminderSent && ['Booked', 'Chatted'].indexOf(c.status) > -1);
  due.forEach((c) => {
    const r = reminderData_(c, s);
    MailApp.sendEmail({
      to: c.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
      subject: 'See you tomorrow · ' + CONFIG.senderName,
      htmlBody: reminderEmail_(r, s['Reminder note']), body: reminderText_(r, s['Reminder note']),
    });
    withRow_(c.id, (row) => { row.reminderSent = fmt_(new Date()); return row; });
  });
  return due.length ? due.length + ' shoot reminder(s)' : '';
}

function reminderData_(c, s) {
  const total = Number(c.total) || 0, dep = Number(c.deposit) || 0;
  const start = String(c.startTime || '').slice(0, 5);
  const when = Utilities.formatDate(day_(c.shootDate), CONFIG.tz, 'EEEE, MMMM d') + (start ? ' at ' + time12_(start) : '');
  return Object.assign({}, c, {
    when: when,
    length: c.hours ? hoursText_(Number(c.hours)) : '',
    balanceDue: c.balancePaid ? 0 : total - (c.depositPaid ? dep : 0),
    etransfer: s['e-Transfer email'] || CONFIG.ownerEmail,
  });
}

/** One week before a gallery closes, reminds the client to download. */
function sendClosingReminders_() {
  const today = fmt_(new Date()), inWeek = fmt_(new Date(Date.now() + 7 * 864e5));
  const clients = readClients_();
  let n = 0;
  readGalleries_().filter((g) => g.status === 'Sent' && g.expires && g.expires >= today && g.expires <= inWeek && !g.closingSent).forEach((g) => {
    const c = clients.find((x) => x.id === g.clientId);
    if (!c || !c.email) return;
    const info = { name: c.name, expires: g.expires, link: CONFIG.site + '/gallery/?g=' + g.code, hasZip: !!g.zip };
    MailApp.sendEmail({
      to: c.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
      subject: 'Your gallery closes on ' + prettyDate_(g.expires) + ' · ' + CONFIG.senderName,
      htmlBody: galleryClosingEmail_(info), body: galleryClosingText_(info),
    });
    setGallery_(g.clientId, { 'Closing reminder sent': new Date() });
    n++;
  });
  return n ? n + ' gallery closing reminder(s)' : '';
}

/**
 * A week after a gallery is sent ("Note request days"), asks for a note about the experience.
 * Once per gallery, never if they've already left one, and not for galleries sent over
 * two weeks before that, so older clients aren't emailed when this is first turned on.
 */
function sendNoteRequests_(s) {
  if (String(s['Note request email']).toLowerCase() === 'no') return '';
  const wait = Math.max(1, Number(s['Note request days']) || 7);
  const ago = (n) => fmt_(new Date(Date.now() - n * 864e5));
  const today = fmt_(new Date()), latest = ago(wait), earliest = ago(wait + 14);
  const clients = readClients_();
  let n = 0;
  readGalleries_().filter((g) => g.status === 'Sent' && g.code && g.sent && g.sent <= latest && g.sent >= earliest && (!g.expires || g.expires >= today) && !g.noteOn && !g.noteRequested).forEach((g) => {
    const c = clients.find((x) => x.id === g.clientId);
    if (!c || !c.email || ['Declined', 'Archived'].indexOf(c.status) > -1) return;
    const info = { name: c.name, link: CONFIG.site + '/gallery/?g=' + g.code };
    MailApp.sendEmail({
      to: c.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
      subject: 'How was your shoot? · ' + CONFIG.senderName,
      htmlBody: noteRequestEmail_(info), body: noteRequestText_(info),
    });
    setGallery_(g.clientId, { 'Note request sent': new Date() });
    n++;
  });
  return n ? n + ' note request(s)' : '';
}

/**
 * After the expiry date: turns off link sharing on the photos and moves the folder to
 * Galleries › Archive. Big galleries may take a couple of mornings; it picks up where it left off.
 */
function closeExpiredGalleries_() {
  const started = Date.now(), today = fmt_(new Date());
  let closed = 0;
  readGalleries_().filter((g) => g.status === 'Sent' && g.expires && g.expires < today && g.folderId).some((g) => {
    let folder;
    try { folder = DriveApp.getFolderById(g.folderId); } catch (e) { setGallery_(g.clientId, { Status: 'Expired' }); return false; }
    const files = folder.getFiles();
    while (files.hasNext()) {
      if (Date.now() - started > 4.5 * 60 * 1000) return true;     // out of time: carry on tomorrow
      const f = files.next();
      try { if (f.getSharingAccess() !== DriveApp.Access.PRIVATE) f.setSharing(DriveApp.Access.PRIVATE, DriveApp.Permission.NONE); } catch (e) { console.error('unshare', e); }
    }
    try {
      const parents = folder.getParents();
      const galleries = parents.hasNext() ? parents.next() : null;
      if (galleries) {
        const a = galleries.getFoldersByName('Archive');
        folder.moveTo(a.hasNext() ? a.next() : galleries.createFolder('Archive'));
      }
    } catch (e) { console.error('archive move', e); }
    setGallery_(g.clientId, { Status: 'Expired' });
    closed++;
    return false;
  });
  return closed ? closed + ' gallery(ies) closed' : '';
}

/* ---------- Google Calendar ---------- */

const CAL_FIELDS = ['shootDate', 'startTime', 'hours', 'location', 'status', 'name', 'project', 'session', 'email', 'phone', 'notes'];
const CAL_STATUSES = ['Chatted', 'Booked', 'Shot', 'Editing', 'Delivered'];

/**
 * Creates, updates or removes the booking's event. Returns the event id to keep (or '').
 * A booking still at Chatted shows as "Hold"; Declined or Archived removes the event.
 */
function syncCalendar_(c, before) {
  if (String(settings_()['Calendar sync']).toLowerCase() === 'no') return c.calendarId || '';
  const changed = !before || CAL_FIELDS.some((k) => String(before[k]) !== String(c[k]));
  if (!changed && c.calendarId) return c.calendarId;
  const cal = CalendarApp.getDefaultCalendar();
  let ev = null;
  if (c.calendarId) { try { ev = cal.getEventById(c.calendarId); } catch (e) { ev = null; } }
  const wanted = c.shootDate && CAL_STATUSES.indexOf(c.status) > -1;
  if (!wanted) {
    if (ev) { try { ev.deleteEvent(); } catch (e) { console.error('calendar delete', e); } }
    return '';
  }
  const title = (c.status === 'Chatted' ? 'Hold · ' : '') + 'Shoot: ' + (c.project || c.name || c.email) + (c.session ? ' (' + c.session + ')' : '');
  const desc = [c.name, c.email, c.phone, c.notes ? '\n' + c.notes : ''].filter(Boolean).join('\n');
  const start = String(c.startTime || '').slice(0, 5);
  let s, e;
  if (/^\d{2}:\d{2}$/.test(start)) {
    const p = c.shootDate.split('-').map(Number), t = start.split(':').map(Number);
    s = new Date(p[0], p[1] - 1, p[2], t[0], t[1]);
    e = new Date(s.getTime() + Math.round((Number(c.hours) || 1) * 60) * 60000);
  }
  try {
    if (ev) {
      ev.setTitle(title); ev.setLocation(c.location || ''); ev.setDescription(desc);
      if (s) ev.setTime(s, e); else ev.setAllDayDate(day_(c.shootDate));
    } else {
      ev = s ? cal.createEvent(title, s, e, { location: c.location || '', description: desc })
        : cal.createAllDayEvent(title, day_(c.shootDate), { location: c.location || '', description: desc });
    }
    return ev.getId();
  } catch (err) {
    console.error('calendar', err);
    return c.calendarId || '';
  }
}

/* ---------- email previews ---------- */

/** Every email the system sends, filled with a sample client, for the preview page. */
function emailPreviews() {
  const s = settings_();
  const q = { id: 'RJ-270412-SAMP', name: 'Priya Shah', email: 'priya@example.com', session: 'Couples & engagements', date: '2027-04-12', location: 'Assiniboine Park', message: 'Hi JR! We just got engaged and would love photos this spring.' };
  const vars = { first_name: 'Priya', session: sessionPhrase_(q.session) };
  const sample = { name: 'Priya Shah', email: q.email, session: q.session, shootDate: '2027-04-12', startTime: '17:30', hours: 1.5, location: 'Assiniboine Park', total: 250, deposit: 62.5, project: '', notes: '' };
  const d = contractData_(Object.assign({ id: q.id, people: 'Priya Shah and Marcus Bell', licence: '' }, sample), q.id + '-C1', s);
  const acc = { name: 'Priya Shah', at: 'April 1, 2027 at 7:42 PM CDT' };
  const link = CONFIG.site + '/contract/?c=sample';
  const pay = Object.assign({}, sample, { method: 'e-Transfer', invoice: '2027-004', paidOn: '2027-04-02' });
  const rem = reminderData_(Object.assign({}, sample, { depositPaid: '2027-04-02' }), s);
  const g = { name: 'Priya Shah', project: '', link: CONFIG.site + '/gallery/?g=sample', count: 30, expires: '2027-08-10', cover: '', hasZip: true };
  const note = { name: 'Priya Shah', project: '', text: 'This is where the client’s note appears.', tags: 'Great communication, Well organized', share: true };
  const m = { heading: 'minis are open.', message: 'Spring mini sessions are booking now: 20 minutes, 10 edited photos, at a park in Winnipeg.\n\nSpots go fast, so grab yours soon.', link: CONFIG.site + '/book/' };
  const list = [
    ['inquiry', 'Inquiry received', 'To the client when they send the form', clientSubject_(q.id), clientInquiryEmail_(q, s, vars), clientInquiryText_(q, s, vars)],
    ['alert', 'New inquiry', 'To you when someone sends the form', 'New inquiry: Priya Shah, Couples & engagements (' + q.id + ')', ownerInquiryEmail_(q, book_().getUrl()), ownerInquiryText_(q)],
    ['waitlist', 'Waitlist signup', 'To someone who joins the minis list', "You're on the list · " + CONFIG.senderName, clientWaitlistEmail_(s), s['Waitlist reply'] || ''],
    ['contract', 'Contract and invoice', 'Send contract', 'Your contract and invoice · ' + CONFIG.senderName, contractEmail_(d, link, '2027-004'), contractText_(d, link, '2027-004')],
    ['accepted', 'Contract accepted', 'To the client when they accept', 'Contract accepted · ' + CONFIG.senderName, acceptedClientEmail_(d, acc), acceptedClientText_(d, acc)],
    ['accepted-jr', 'Contract accepted (you)', 'To you when a client accepts', 'Contract accepted: ' + d.title, acceptedOwnerEmail_(d, acc), ''],
    ['deposit', 'Deposit received', 'Mark deposit paid, with receipt', 'Deposit received · ' + CONFIG.senderName, paymentEmail_(pay, 'deposit', 62.5, 187.5), paymentText_(pay, 'deposit', 62.5, 187.5)],
    ['balance', 'Payment received', 'Mark balance paid, with receipt', 'Payment received · ' + CONFIG.senderName, paymentEmail_(pay, 'balance', 187.5, 0), paymentText_(pay, 'balance', 187.5, 0)],
    ['reminder', 'Shoot reminder', 'The morning before the shoot', 'See you tomorrow · ' + CONFIG.senderName, reminderEmail_(rem, s['Reminder note']), reminderText_(rem, s['Reminder note'])],
    ['gallery', 'Gallery ready', 'Send gallery', 'Your gallery is ready · ' + CONFIG.senderName, galleryEmail_(g), galleryText_(g)],
    ['note', 'How was your shoot?', 'A week after the gallery is sent, if they haven’t left a note', 'How was your shoot? · ' + CONFIG.senderName, noteRequestEmail_(g), noteRequestText_(g)],
    ['note-jr', 'Client note (you)', 'To you when a client leaves a note', 'New client note: Priya Shah', ownerNoteEmail_(note), ownerNoteText_(note)],
    ['closing', 'Gallery closing soon', 'One week before a gallery closes', 'Your gallery closes on ' + prettyDate_(g.expires) + ' · ' + CONFIG.senderName, galleryClosingEmail_(g), galleryClosingText_(g)],
    ['minis', 'Minis are open', 'Waitlist › Send', 'Mini sessions are open · ' + CONFIG.senderName, minisEmail_(m), minisText_(m)],
  ];
  return list.map((x) => ({ key: x[0], name: x[1], when: x[2], subject: x[3], html: x[4], text: x[5] }));
}

/** Sends one preview to hello@rojr.co, marked as a test. */
function sendTestEmail(key) {
  const e = emailPreviews().find((x) => x.key === key);
  if (!e) throw new Error('Unknown email.');
  MailApp.sendEmail({ to: CONFIG.ownerEmail, name: CONFIG.senderName, subject: '[Test] ' + e.subject, htmlBody: e.html, body: e.text || e.subject });
  return true;
}

/* ---------- waitlist ---------- */

function waitlistSheet_() {
  const sh = book_().getSheetByName('Waitlist');
  const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  if (head.indexOf('Notified on') === -1) sh.getRange(1, head.filter(Boolean).length + 1).setValue('Notified on').setFontWeight('bold');
  return sh;
}

/** Everyone on the minis waitlist. */
function getWaitlist() {
  const rows = waitlistSheet_().getDataRange().getValues();
  const head = rows.shift().map(String);
  const get = (r, n) => { const v = r[head.indexOf(n)]; return v instanceof Date ? fmt_(v) : String(v == null ? '' : v); };
  return rows.map((r, i) => ({ row: i + 2, received: get(r, 'Received'), email: get(r, 'Email').trim(), note: get(r, 'Note'), notified: get(r, 'Notified on') }))
    .filter((x) => x.email);
}

/** The minis email as it will look, for the waitlist page. */
function previewMinis(m) { return minisEmail_(m || {}); }

/**
 * Sends the minis email to everyone on the list not yet notified (or everyone, with `all`).
 * Each person gets their own email; nobody sees the others' addresses.
 */
function sendMinis(m, all) {
  if (!m || !String(m.message || '').trim()) throw new Error('Write a message first.');
  const sh = waitlistSheet_();
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  const col = head.indexOf('Notified on') + 1;
  const seen = {};
  const list = getWaitlist().filter((x) => {
    const e = x.email.toLowerCase();
    if (seen[e] || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e)) return false;
    seen[e] = true;
    return all || !x.notified;
  });
  if (list.length > MailApp.getRemainingDailyQuota()) throw new Error('That’s more emails than Google allows today (' + MailApp.getRemainingDailyQuota() + ' left). Try again tomorrow.');
  list.forEach((x) => {
    MailApp.sendEmail({ to: x.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName, subject: m.subject || 'Mini sessions are open · ' + CONFIG.senderName, htmlBody: minisEmail_(m), body: minisText_(m) });
    sh.getRange(x.row, col).setValue(new Date());
  });
  return list.length;
}
