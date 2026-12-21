/**
 * Mini sessions, client manager side (uses Minis.gs).
 *
 * - getMinis() / saveMinis(): the Mini sessions panel on the Waitlist page, including the on/off switch.
 * - setMiniStatus(): Paid (sends the confirmation) or Cancelled (frees the time) from the bookings list.
 * - minisHourly(): releases holds that weren't paid in time and sends reminders 2 days before.
 *   saveMinis() installs it the first time you save.
 */

/** Everything the panel needs. */
function getMinis() {
  const s = minisSettings_();
  minisTab_(MINI_BOOKINGS_TAB);
  let total = 0, free = 0, problem = '';
  try {
    total = minisAllSlots_(s).length;
    free = total ? minisFreeSlots_(s).length : 0;
  } catch (e) { problem = e.message; }
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const bookings = minisRows_()
    .filter((b) => b.Start instanceof Date && b.Start >= today && (b.Status === MINI_STATUS.HELD || b.Status === MINI_STATUS.PAID))
    .sort((a, b) => a.Start - b.Start)
    .map((b) => ({
      id: String(b.ID), name: String(b.Name), email: String(b.Email), phone: String(b.Phone || ''),
      people: b.People, notes: String(b.Notes || ''), status: String(b.Status), amount: Number(b.Amount) || 0,
      event: String(b.Event || ''), day: minisFmt_(b.Start, 'EEE, MMM d'), time: minisTime_(b.Start),
      payBy: b['Pay by'] instanceof Date ? minisFmt_(b['Pay by'], 'EEE h:mm a') : '',
      // Winnipeg wall-clock date and minutes, so the page's preview never depends on the browser's time zone.
      ymd: minisFmt_(b.Start, 'yyyy-MM-dd'), sMin: minisMin_(b.Start), eMin: minisMin_(b.End instanceof Date ? b.End : b.Start),
    }));
  const early = minisEarly_(s);
  return {
    calendar: minisCalendarBusy_(s.date, bookings),
    now: { ymd: minisFmt_(new Date(), 'yyyy-MM-dd'), min: minisMin_(new Date()) },
    fields: MINIS_FIELDS,
    settings: s,
    stats: {
      total: total, free: free, problem: problem,
      paid: bookings.filter((b) => b.status === MINI_STATUS.PAID).length,
      held: bookings.filter((b) => b.status === MINI_STATUS.HELD).length,
    },
    bookings: bookings,
    early: early ? minisWhen_(early) : '',
    link: minisLink_(s),
    summary: s.date && s.location ? s.name + ' are on ' + minisDay_(minisAt_(s.date, s.start)) + ' at ' + s.location + '. Each session is ' +
      s.length + ' minutes, ' + minisMoney_(s.price) + (s.includes ? ', with ' + s.includes : '') + '.' : '',
  };
}

/** Saves the panel. Turning minis on needs a date, a location and at least one session time. */
function saveMinis(values) {
  const v = values || {};
  const cur = minisSettings_();
  const next = Object.assign({}, cur, v);
  if (next.date && !/^\d{4}-\d{2}-\d{2}$/.test(next.date)) throw new Error('Pick a date.');
  if (next.start && next.end && next.end <= next.start) throw new Error('The last session needs to end after the first one starts.');
  if (Number(next.length) <= 0) throw new Error('Session length needs to be more than 0 minutes.');
  if (next.open === true || String(next.open).toUpperCase() === 'TRUE') {
    if (!next.date) throw new Error('Add a date before turning minis on.');
    if (!next.location) throw new Error('Add a location before turning minis on.');
    const n = Object.assign({}, next, { length: Number(next.length), gap: Number(next.gap) });
    if (!minisAllSlots_(n).length) throw new Error('Those times don’t fit a single session. Check the start, end and length.');
  }
  delete v.accessCode; // made here, never typed
  if (next.earlyUntil && !cur.accessCode) v.accessCode = Utilities.getUuid().replace(/-/g, '').slice(0, 8);
  minisSaveSettings_(v);
  minisEnsureTimer_();
  return getMinis();
}

/** Marks a booking Paid (and emails the confirmation) or Cancelled (and frees the time). */
function setMiniStatus(id, status) {
  if ([MINI_STATUS.PAID, MINI_STATUS.CANCELLED].indexOf(status) === -1) throw new Error('Unknown status.');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const b = minisRows_().filter((r) => String(r.ID) === String(id))[0];
    if (!b) throw new Error('Booking not found.');
    const s = minisSettings_();
    if (status === MINI_STATUS.PAID) {
      minisSet_(b._row, { Status: MINI_STATUS.PAID });
      if (!b['Confirmed on']) {
        const x = minisPlain_(b);
        minisSend_(x.email, 'You’re booked: mini session · ' + CONFIG.senderName, minisConfirmedEmail_(s, x), minisConfirmedText_(s, x));
        minisSet_(b._row, { 'Confirmed on': new Date() });
      }
      const ev = minisEvent_(b);
      if (ev) ev.setTitle('Mini: ' + b.Name + ' (paid)');
    } else {
      const ev = minisEvent_(b);
      if (ev) ev.deleteEvent();
      minisSet_(b._row, { Status: MINI_STATUS.CANCELLED, 'Calendar event': '' });
    }
  } finally {
    lock.releaseLock();
  }
  return getMinis();
}

/** Runs every hour. */
function minisHourly() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(30000)) return;
  try {
    const s = minisSettings_();
    const now = Date.now();
    minisRows_().forEach((b) => {
      try {
        const start = b.Start instanceof Date ? b.Start.getTime() : 0;
        if (b.Status === MINI_STATUS.HELD && b['Pay by'] instanceof Date && b['Pay by'].getTime() < now) {
          const ev = minisEvent_(b);
          if (ev) ev.deleteEvent();
          minisSet_(b._row, { Status: MINI_STATUS.RELEASED, 'Calendar event': '' });
          const x = minisPlain_(b);
          minisSend_(x.email, 'Your mini session hold was released · ' + CONFIG.senderName, minisReleasedEmail_(s, x), minisReleasedText_(s, x));
        } else if (b.Status === MINI_STATUS.PAID && !b['Reminder sent'] && start > now && start - now <= 48 * 3600000) {
          const booked = b['Booked on'] instanceof Date ? b['Booked on'].getTime() : 0;
          if (start - booked < 72 * 3600000) {
            minisSet_(b._row, { 'Reminder sent': 'Not needed (booked late)' });
          } else {
            const x = minisPlain_(b);
            minisSend_(x.email, 'See you soon: your mini session · ' + CONFIG.senderName, minisReminderEmail_(s, x), minisReminderText_(s, x));
            minisSet_(b._row, { 'Reminder sent': new Date() });
          }
        }
      } catch (e) { console.error('minis ' + b.ID, e); }
    });
  } finally {
    lock.releaseLock();
  }
}

/** Everything else on hello@rojr.co's calendar that day (mini bookings left out), for the slot preview. */
function minisCalendarBusy_(date, bookings) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return { date: '', events: [] };
  try {
    const ids = minisRows_().map((b) => String(b['Calendar event'] || '')).filter(String);
    const from = minisAt_(date, '00:00'), to = new Date(from.getTime() + 864e5);
    const events = CalendarApp.getDefaultCalendar().getEvents(from, to)
      .filter((e) => !e.isAllDayEvent() && e.getMyStatus() !== CalendarApp.GuestStatus.NO && ids.indexOf(e.getId()) === -1)
      .map((e) => ({
        sMin: e.getStartTime() < from ? 0 : minisMin_(e.getStartTime()),
        eMin: e.getEndTime() >= to ? 1440 : minisMin_(e.getEndTime()),
        title: e.getTitle(),
      }));
    return { date: date, events: events };
  } catch (e) {
    console.error(e);
    return { date: date, events: [], problem: e.message };
  }
}

function minisMin_(d) { return Number(minisFmt_(d, 'H')) * 60 + Number(minisFmt_(d, 'm')); }

function minisEnsureTimer_() {
  if (ScriptApp.getProjectTriggers().some((t) => t.getHandlerFunction() === 'minisHourly')) return;
  ScriptApp.newTrigger('minisHourly').timeBased().everyHours(1).create();
}

function minisEvent_(b) {
  if (!b['Calendar event']) return null;
  try { return CalendarApp.getDefaultCalendar().getEventById(String(b['Calendar event'])); } catch (e) { return null; }
}

function minisPlain_(b) {
  return { id: String(b.ID), name: String(b.Name), email: String(b.Email), people: b.People, start: b.Start, end: b.End,
    amount: b.Amount, payBy: b['Pay by'] };
}
