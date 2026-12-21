/**
 * Mini sessions, shared by both scripts: paste the same copy into "rojr client system"
 * and "rojr client manager" (like Emails.gs and Docs.gs).
 *
 * - JR sets up a mini day and turns minis on or off on the client manager's Waitlist page.
 *   Settings live in the "Minis" tab; bookings in the "Mini bookings" tab.
 * - rojr.co/book/ asks the inquiry script for the current state (doGet ?minis=1). Off: the
 *   mini sessions card stays the waitlist. On: it shows the open times, made from the settings,
 *   minus anything already booked or busy on hello@rojr.co's calendar.
 * - Booking (doPost kind=minibook) holds the time on the calendar, adds a row marked Held and
 *   emails the e-Transfer details. JR marks it Paid in the manager (confirmation email);
 *   unpaid holds are released by the hourly timer, and paid clients get a reminder 2 days before.
 */

const MINIS_TZ = 'America/Winnipeg';
const MINIS_TAB = 'Minis';
const MINI_BOOKINGS_TAB = 'Mini bookings';
const MINI_COLUMNS = ['ID', 'Booked on', 'Event', 'Start', 'End', 'Name', 'Email', 'Phone', 'People', 'Notes',
  'Status', 'Amount', 'Pay by', 'Calendar event', 'Confirmed on', 'Reminder sent', 'Client ID'];
const MINI_STATUS = { HELD: 'Held', PAID: 'Paid', RELEASED: 'Released', CANCELLED: 'Cancelled' };

/** Every setting on the manager's Mini sessions panel. */
const MINIS_FIELDS = [
  { key: 'open', label: 'Minis are open', type: 'bool', def: false },
  { key: 'name', label: 'Event name', type: 'text', def: 'Winter minis', group: 'The day' },
  { key: 'date', label: 'Date', type: 'date', def: '', group: 'The day' },
  { key: 'location', label: 'Location', type: 'text', def: '', group: 'The day' },
  { key: 'start', label: 'First session starts', type: 'time', def: '10:00', group: 'The day' },
  { key: 'end', label: 'Last session ends by', type: 'time', def: '14:00', group: 'The day' },
  { key: 'length', label: 'Session length (minutes)', type: 'number', def: 20, group: 'The day' },
  { key: 'gap', label: 'Break between sessions (minutes)', type: 'number', def: 10, group: 'The day' },
  { key: 'people', label: 'Max people per session', type: 'number', def: 6, group: 'The day' },
  { key: 'notice', label: 'Booking closes (hours before)', type: 'number', def: 24, group: 'The day' },
  { key: 'price', label: 'Price ($)', type: 'number', def: 150, group: 'Price and payment' },
  { key: 'includes', label: 'What’s included', type: 'text', def: '10 edited photos', group: 'Price and payment' },
  { key: 'deposit', label: 'Deposit ($, 0 = pay in full to book)', type: 'number', def: 0, group: 'Price and payment' },
  { key: 'payHours', label: 'Hours to pay before the time is released', type: 'number', def: 24, group: 'Price and payment' },
  { key: 'terms', label: 'Terms shown when booking', type: 'textarea', group: 'Words',
    def: 'Your time is held once you book and confirmed when payment arrives. Any deposit is non-refundable. Your gallery stays online for 3 months after delivery.' },
  { key: 'prep', label: 'Before the shoot (in the confirmation and reminder)', type: 'textarea', def: '', group: 'Words' },
  { key: 'earlyUntil', label: 'Waitlist-only until (blank = open to everyone)', type: 'datetime', def: '', group: 'Waitlist first' },
  { key: 'accessCode', label: 'Early access code', type: 'readonly', def: '', group: 'Waitlist first' },
];

/* ---------- Sheet ---------- */

function minisSS_() {
  const id = PropertiesService.getScriptProperties().getProperty('SHEET_ID');
  if (!id) throw new Error('Run setup() first.');
  return SpreadsheetApp.openById(id);
}

function minisTab_(name) {
  const ss = minisSS_();
  let sh = ss.getSheetByName(name);
  if (!sh) {
    sh = ss.insertSheet(name);
    const head = name === MINIS_TAB ? ['Key', 'Value'] : MINI_COLUMNS;
    sh.getRange(1, 1, 1, head.length).setValues([head]).setFontWeight('bold');
    sh.setFrozenRows(1);
    if (name === MINIS_TAB) sh.getRange('A:B').setNumberFormat('@');
  } else if (name === MINI_BOOKINGS_TAB) {
    // Columns added in later versions go on the end, so nothing existing moves.
    const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
    const missing = MINI_COLUMNS.filter((c) => head.indexOf(c) === -1);
    if (missing.length) sh.getRange(1, head.filter(Boolean).length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  }
  return sh;
}

function minisSettings_() {
  const map = {};
  minisTab_(MINIS_TAB).getDataRange().getDisplayValues().slice(1).forEach((r) => { if (r[0]) map[r[0]] = r[1]; });
  const s = {};
  MINIS_FIELDS.forEach((f) => {
    let v = f.key in map && map[f.key] !== '' ? map[f.key] : f.def;
    if (f.type === 'bool') v = String(v).toUpperCase() === 'TRUE';
    else if (f.type === 'number') v = Number(v) || 0;
    else v = String(v).trim();
    s[f.key] = v;
  });
  return s;
}

function minisSaveSettings_(values) {
  const cur = minisSettings_();
  const rows = MINIS_FIELDS.map((f) => {
    let v = f.key in values ? values[f.key] : cur[f.key];
    if (f.type === 'bool') v = v === true || String(v).toUpperCase() === 'TRUE' ? 'TRUE' : 'FALSE';
    if (f.type === 'datetime') v = String(v || '').replace('T', ' ').slice(0, 16);
    return [f.key, String(v == null ? '' : v)];
  });
  const sh = minisTab_(MINIS_TAB);
  sh.getRange(2, 1, Math.max(sh.getMaxRows() - 1, rows.length), 2).clearContent();
  sh.getRange(2, 1, rows.length, 2).setNumberFormat('@').setValues(rows);
}

function minisRows_() {
  const sh = minisTab_(MINI_BOOKINGS_TAB);
  const vals = sh.getDataRange().getValues();
  const head = vals.shift().map(String);
  return vals.map((r, i) => {
    const o = { _row: i + 2 };
    head.forEach((k, j) => { o[k] = r[j]; });
    return o;
  }).filter((o) => o.ID);
}

function minisSet_(row, values) {
  const sh = minisTab_(MINI_BOOKINGS_TAB);
  const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  Object.keys(values).forEach((k) => {
    const c = head.indexOf(k);
    if (c > -1) sh.getRange(row, c + 1).setValue(values[k]);
  });
}

/* ---------- dates and times ---------- */

function minisAt_(date, time) { return Utilities.parseDate(date + ' ' + time, MINIS_TZ, 'yyyy-MM-dd HH:mm'); }
function minisFmt_(d, p) { return Utilities.formatDate(d, MINIS_TZ, p); }
function minisDay_(d) { return minisFmt_(d, 'EEEE, MMMM d'); }
function minisTime_(d) { return minisFmt_(d, 'h:mm a').replace('AM', 'am').replace('PM', 'pm'); }
function minisWhen_(d) { return minisDay_(d) + ' at ' + minisTime_(d); }
function minisMoney_(n) { const v = Number(n) || 0; return '$' + (v % 1 ? v.toFixed(2) : v); }

/** When waitlist-only booking ends, or null when it isn't on (or has passed). */
function minisEarly_(s) {
  const m = /^(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})/.exec(s.earlyUntil || '');
  if (!m) return null;
  const d = minisAt_(m[1], m[2]);
  return d.getTime() > Date.now() ? d : null;
}

function minisAllowed_(s, access) {
  return !minisEarly_(s) || (!!s.accessCode && access === s.accessCode);
}

/** The link to send the waitlist: with the early access code while waitlist-only booking is on. */
function minisLink_(s) {
  return CONFIG.site + '/book/' + (minisEarly_(s) && s.accessCode ? '?access=' + encodeURIComponent(s.accessCode) : '') + '#minis';
}

/* ---------- times ---------- */

function minisAllSlots_(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s.date) || !s.start || !s.end || s.length <= 0) return [];
  const from = minisAt_(s.date, s.start).getTime(), to = minisAt_(s.date, s.end).getTime();
  const len = s.length * 60000, step = (s.length + Math.max(0, s.gap)) * 60000;
  const out = [];
  for (let t = from; t + len <= to; t += step) out.push({ start: new Date(t), end: new Date(t + len) });
  return out;
}

/** Times nobody holds, that don't clash with anything else on the calendar, and that aren't too soon. */
function minisFreeSlots_(s) {
  const all = minisAllSlots_(s);
  if (!all.length) return [];
  const busy = CalendarApp.getDefaultCalendar().getEvents(all[0].start, all[all.length - 1].end)
    .filter((e) => !e.isAllDayEvent() && e.getMyStatus() !== CalendarApp.GuestStatus.NO)
    .map((e) => [e.getStartTime().getTime(), e.getEndTime().getTime()]);
  minisRows_().forEach((b) => {
    if ((b.Status === MINI_STATUS.HELD || b.Status === MINI_STATUS.PAID) && b.Start instanceof Date && b.End instanceof Date) {
      busy.push([b.Start.getTime(), b.End.getTime()]);
    }
  });
  const cutoff = Date.now() + s.notice * 3600000;
  return all.filter((x) => x.start.getTime() >= cutoff &&
    !busy.some((b) => x.start.getTime() < b[1] && b[0] < x.end.getTime()));
}

/* ---------- rojr.co: state and booking (inquiry script) ---------- */

const MINIS_CACHE_SECONDS = 20; // how stale the Book page's view can be; a booking clears it at once

function minisCacheKey_(access) { return 'minis:' + (access ? 'a:' + String(access).slice(0, 40) : 'public'); }

/** What the Book page needs, remembered briefly so most visits skip the calendar and Sheet. */
function minisState_(access) {
  const cache = CacheService.getScriptCache();
  const key = minisCacheKey_(access);
  const hit = cache.get(key);
  if (hit) return JSON.parse(hit);
  const out = minisStateFresh_(access);
  try { cache.put(key, JSON.stringify(out), MINIS_CACHE_SECONDS); } catch (e) { console.error(e); }
  return out;
}

/** What the Book page needs. Never includes anyone's booking details. */
function minisStateFresh_(access) {
  const s = minisSettings_();
  if (!s.open || !minisAllSlots_(s).length) return { ok: true, open: false };
  const first = minisAt_(s.date, s.start);
  const out = {
    ok: true, open: true,
    event: {
      name: s.name, day: minisDay_(first), location: s.location,
      hours: minisTime_(first) + '–' + minisTime_(minisAt_(s.date, s.end)),
      length: s.length, price: s.price, includes: s.includes, deposit: s.deposit,
      people: s.people, payHours: s.payHours, terms: s.terms,
    },
  };
  const early = minisEarly_(s);
  if (!minisAllowed_(s, access)) {
    out.early = true;
    out.opens = minisWhen_(early);
    return out;
  }
  // Every time of the day, with the ones already taken (or too soon to book) marked, never who took them.
  const free = minisFreeSlots_(s).map((x) => x.start.getTime());
  out.slots = minisAllSlots_(s).map((x) => ({ start: x.start.toISOString(), label: minisTime_(x.start), taken: free.indexOf(x.start.getTime()) === -1 }));
  return out;
}

function minisBook_(p) {
  if (p.website) return { ok: true };
  const clean = (v, max) => String(v == null ? '' : v).replace(/[\u0000-\u001F]/g, ' ').trim().slice(0, max);
  const safe = (v) => (/^[=+\-@]/.test(v) ? "'" + v : v);
  const name = clean(p.name, 120), email = clean(p.email, 200).toLowerCase();
  const phone = clean(p.phone, 40), notes = clean(p.notes, 1000), start = clean(p.slot, 40);
  const people = Math.max(1, parseInt(p.people, 10) || 1);
  if (!name) return { ok: false, error: 'Please add your name.' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: 'Please check your email address.' };
  if (!start) return { ok: false, error: 'Please choose a time.' };
  if (p.terms !== 'yes') return { ok: false, error: 'Please tick the box to agree to the terms.' };

  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return { ok: false, error: 'Lots of people are booking right now. Please try again in a moment.' };
  let b, s;
  try {
    s = minisSettings_();
    if (!s.open) return { ok: false, error: 'Mini sessions aren’t booking right now.' };
    if (!minisAllowed_(s, String(p.access || ''))) return { ok: false, error: 'Booking is open to the waitlist first for now.' };
    if (s.people && people > s.people) return { ok: false, error: 'Mini sessions are for up to ' + s.people + ' people.' };
    const slot = minisFreeSlots_(s).filter((x) => x.start.toISOString() === start)[0];
    if (!slot) return { ok: false, taken: true, error: 'Sorry, that time was just taken. Please pick another.' };

    const now = new Date();
    const amount = s.deposit > 0 ? s.deposit : s.price;
    const payBy = new Date(Math.min(now.getTime() + s.payHours * 3600000, slot.start.getTime() - 3600000));
    const id = 'MINI-' + minisFmt_(now, 'yyMMdd') + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();
    const ev = CalendarApp.getDefaultCalendar().createEvent('Mini: ' + name + ' (unpaid)', slot.start, slot.end, {
      location: s.location,
      description: [s.name, id, email, phone, people + (people === 1 ? ' person' : ' people'), notes,
        'Owes ' + minisMoney_(amount) + ' by ' + minisWhen_(payBy)].filter(String).join('\n'),
    });
    const row = { ID: id, 'Booked on': now, Event: s.name, Start: slot.start, End: slot.end, Name: safe(name), Email: email,
      Phone: safe(phone), People: people, Notes: safe(notes), Status: MINI_STATUS.HELD, Amount: amount, 'Pay by': payBy,
      'Calendar event': ev.getId() };
    minisTab_(MINI_BOOKINGS_TAB).appendRow(MINI_COLUMNS.map((k) => (k in row ? row[k] : '')));
    SpreadsheetApp.flush();
    try { CacheService.getScriptCache().removeAll([minisCacheKey_(''), minisCacheKey_(String(p.access || ''))]); } catch (e) { console.error(e); }
    b = { id: id, name: name, email: email, phone: phone, people: people, notes: notes, start: slot.start, end: slot.end, amount: amount, payBy: payBy };
  } finally {
    lock.releaseLock();
  }

  const et = minisEtransfer_();
  minisSend_(b.email, 'Your mini session is held · ' + CONFIG.senderName, minisHeldEmail_(s, b, et), minisHeldText_(s, b, et));
  try {
    MailApp.sendEmail({ to: CONFIG.ownerEmail, replyTo: b.email, name: 'rojr minis',
      subject: 'Mini booked: ' + b.name + ', ' + minisWhen_(b.start) + ' (' + b.id + ')',
      body: [b.name + ' · ' + b.email + (b.phone ? ' · ' + b.phone : ''), minisWhen_(b.start) + ' · ' + b.people + (b.people === 1 ? ' person' : ' people'),
        b.notes ? 'Notes: ' + b.notes : '', 'Owes ' + minisMoney_(b.amount) + ' by e-Transfer by ' + minisWhen_(b.payBy) + '.',
        'Mark it paid on the Waitlist page of your client manager when it arrives.'].filter(String).join('\n') });
  } catch (err) { console.error(err); }
  return { ok: true, id: b.id, when: minisWhen_(b.start), amount: b.amount, payBy: minisWhen_(b.payBy), etransfer: et };
}

/* ---------- emails ---------- */

function minisEtransfer_() {
  try { return settings_()['e-Transfer email'] || CONFIG.ownerEmail; } catch (e) { return CONFIG.ownerEmail; }
}

function minisSend_(to, subject, html, text) {
  MailApp.sendEmail({ to: to, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName, subject: subject, htmlBody: html, body: text });
}

function minisFirst_(name) {
  const f = String(name || '').trim().split(/\s+/)[0];
  return f ? f.charAt(0).toUpperCase() + f.slice(1) : 'there';
}

function minisSignoff_() { return '<p style="margin:0;font-size:15px;line-height:1.6;">See you soon,<br><b>JR</b></p>'; }
function minisSignoffText_() { return ['', 'See you soon,', 'JR', CONFIG.ownerEmail].join('\n'); }

function minisDetails_(s, b) {
  return summary_(s.name, [['When', minisWhen_(b.start)], ['Where', s.location], ['Length', s.length + ' minutes'],
    ['People', String(b.people || '')], ['Booking', b.id]]);
}

function minisHeldEmail_(s, b, et) {
  const rest = s.deposit > 0 ? ' This deposit is non-refundable.' + (s.price > s.deposit ? ' The other ' + minisMoney_(s.price - s.deposit) + ' is due on the day.' : '') : '';
  return frame_('Mini session', 'your time is held.',
    p_('Hi ' + esc_(minisFirst_(b.name)) + ', thanks for booking. Here’s your mini session:') +
    minisDetails_(s, b) +
    p_('To confirm it, send <b>' + esc_(minisMoney_(b.amount)) + '</b> by Interac e-Transfer to <b>' + esc_(et) + '</b> by <b>' +
      esc_(minisWhen_(b.payBy)) + '</b>, with <b>' + esc_(b.id) + '</b> in the message.' + esc_(rest)) +
    p_('If it hasn’t arrived by then, the time goes back on the page for someone else. Questions? Just reply.') +
    minisSignoff_());
}

function minisHeldText_(s, b, et) {
  return ['Hi ' + minisFirst_(b.name) + ', thanks for booking.', '', s.name + ': ' + minisWhen_(b.start), s.location, '',
    'To confirm it, send ' + minisMoney_(b.amount) + ' by Interac e-Transfer to ' + et + ' by ' + minisWhen_(b.payBy) + ', with ' + b.id + ' in the message.',
    s.deposit > 0 ? 'This deposit is non-refundable.' + (s.price > s.deposit ? ' The other ' + minisMoney_(s.price - s.deposit) + ' is due on the day.' : '') : '',
    'If it hasn’t arrived by then, the time goes back on the page for someone else.', minisSignoffText_()].join('\n');
}

function minisConfirmedEmail_(s, b) {
  return frame_('Mini session', 'you’re booked.',
    p_('Hi ' + esc_(minisFirst_(b.name)) + ', ' + (minisOwing_(s, b) ? 'your deposit is in' : 'payment received') + ', thank you. You’re all set:') +
    minisDetails_(s, b) +
    (minisOwing_(s, b) ? p_('Your ' + esc_(minisMoney_(b.amount)) + ' deposit is non-refundable. The other <b>' + esc_(minisMoney_(minisOwing_(s, b))) + '</b> is due on the day.') : '') +
    (s.prep ? p_(esc_(s.prep).replace(/\n/g, '<br>')) : '') +
    p_('Please arrive a few minutes early so we can use every minute' + (s.includes ? '. Your session includes ' + esc_(s.includes) : '') + '.') +
    button_('Add to your calendar', minisCalLink_(s, b)) +
    minisSignoff_());
}

function minisConfirmedText_(s, b) {
  return ['Hi ' + minisFirst_(b.name) + ', ' + (minisOwing_(s, b) ? 'your deposit is in' : 'payment received') + ', thank you. You’re all set:', '', s.name + ': ' + minisWhen_(b.start), s.location, '',
    minisOwing_(s, b) ? 'Your ' + minisMoney_(b.amount) + ' deposit is non-refundable. The other ' + minisMoney_(minisOwing_(s, b)) + ' is due on the day.' : '',
    s.prep || '', 'Please arrive a few minutes early.', 'Add to your calendar: ' + minisCalLink_(s, b), minisSignoffText_()].join('\n');
}

/** What's still owed after the amount paid at booking (0 when it was the full price). */
function minisOwing_(s, b) { return Math.max(0, (Number(s.price) || 0) - (Number(b.amount) || 0)); }

function minisReminderEmail_(s, b) {
  return frame_('Mini session', 'see you ' + minisFmt_(b.start, 'EEEE').toLowerCase() + '.',
    p_('Hi ' + esc_(minisFirst_(b.name)) + ', a quick reminder about your mini session:') +
    minisDetails_(s, b) +
    (s.prep ? p_(esc_(s.prep).replace(/\n/g, '<br>')) : '') +
    p_('If anything changes, reply as soon as you can.') + minisSignoff_());
}

function minisReminderText_(s, b) {
  return ['Hi ' + minisFirst_(b.name) + ', a quick reminder about your mini session:', '', minisWhen_(b.start), s.location, '', s.prep || '',
    'If anything changes, reply as soon as you can.', minisSignoffText_()].join('\n');
}

function minisReleasedEmail_(s, b) {
  return frame_('Mini session', 'your hold was released.',
    p_('Hi ' + esc_(minisFirst_(b.name)) + ', I didn’t receive payment for your mini session on ' + esc_(minisWhen_(b.start)) +
      ', so the time is open again.') +
    p_('Already sent it, or still want a spot? Reply and I’ll sort it out.') +
    (s.open ? button_('See open times', CONFIG.site + '/book/#minis') : '') + minisSignoff_());
}

function minisReleasedText_(s, b) {
  return ['Hi ' + minisFirst_(b.name) + ', I didn’t receive payment for your mini session on ' + minisWhen_(b.start) + ', so the time is open again.',
    '', 'Already sent it, or still want a spot? Reply and I’ll sort it out.', s.open ? CONFIG.site + '/book/#minis' : '', minisSignoffText_()].join('\n');
}

function minisCalLink_(s, b) {
  const f = (d) => Utilities.formatDate(d, 'UTC', "yyyyMMdd'T'HHmmss'Z'");
  return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Mini session with JR') +
    '&dates=' + f(b.start) + '/' + f(b.end) + '&location=' + encodeURIComponent(s.location || '');
}
