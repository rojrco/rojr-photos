/**
 * Branded emails, matching the designs on the rojr client manager canvas.
 * Built the old-school way (tables, inline styles) so Gmail, Outlook and
 * Apple Mail all show them properly. Custom fonts don't load in most inboxes,
 * so headings use a heavy system font that echoes Dela Gothic One.
 */

const C = { bone: '#ECE5D8', card: '#F6F1E8', ink: '#1C1A17', rust: '#A8432A', muted: '#5E574D', line: '#D6CCBA' };
const HEAD = "font-family:'Arial Black','Helvetica Neue',Arial,sans-serif;font-weight:900;";
const BODY = "font-family:Archivo,'Helvetica Neue',Helvetica,Arial,sans-serif;";

function esc_(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function frame_(eyebrow, heading, inner) {
  return '<!doctype html><html><body style="margin:0;padding:0;background:' + C.bone + ';">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:' + C.bone + ';"><tr><td align="center" style="padding:32px 16px;">' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;">' +
    '<tr><td style="padding:0 4px 20px;"><img src="' + CONFIG.site + '/email/logo.png" width="44" height="44" alt="JR" style="display:block;border:0;border-radius:12px;"></td></tr>' +
    '<tr><td style="background:' + C.card + ';border-radius:24px;padding:40px 36px;' + BODY + 'color:' + C.ink + ';">' +
    '<p style="margin:0 0 16px;font-size:12px;font-weight:700;letter-spacing:1.2px;text-transform:uppercase;color:' + C.rust + ';">' + esc_(eyebrow) + '</p>' +
    '<h1 style="margin:0 0 20px;' + HEAD + 'font-size:34px;line-height:1.05;color:' + C.ink + ';">' + esc_(heading) + '</h1>' +
    inner +
    '</td></tr>' +
    '<tr><td align="center" style="padding:20px 8px 0;' + BODY + 'font-size:12px;line-height:1.7;color:' + C.muted + ';">JR Francisco Photography · Winnipeg, Manitoba<br>' +
    '<a href="mailto:' + CONFIG.ownerEmail + '" style="color:' + C.rust + ';">' + CONFIG.ownerEmail + '</a> · <a href="https://www.instagram.com/rojr.photos/" style="color:' + C.rust + ';">Instagram</a></td></tr>' +
    '</table></td></tr></table></body></html>';
}

function p_(html) {
  return '<p style="margin:0 0 20px;font-size:16px;line-height:1.6;">' + html + '</p>';
}

function button_(label, href) {
  return '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:4px 0 24px;"><tr><td style="background:' + C.rust + ';border-radius:999px;">' +
    '<a href="' + href + '" style="display:inline-block;padding:14px 26px;' + BODY + 'font-size:15px;font-weight:700;color:#F4F1EC;text-decoration:none;">' + esc_(label) + '</a></td></tr></table>';
}

function summary_(title, rows) {
  const trs = rows.filter((r) => r[1]).map((r) =>
    '<tr><td style="padding:6px 0;font-size:14px;color:' + C.muted + ';">' + esc_(r[0]) + '</td>' +
    '<td align="right" style="padding:6px 0;font-size:14px;font-weight:700;">' + esc_(r[1]) + '</td></tr>').join('');
  return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:2px solid ' + C.ink + ';border-radius:18px;margin:0 0 24px;"><tr><td style="padding:18px 22px;' + BODY + '">' +
    '<p style="margin:0 0 6px;font-size:15px;font-weight:700;">' + esc_(title) + '</p>' +
    '<table role="presentation" width="100%" cellpadding="0" cellspacing="0">' + trs + '</table></td></tr></table>';
}

function prettyDate_(iso) {
  if (!iso) return '';
  const d = new Date(iso + 'T12:00:00');
  return isNaN(d) ? iso : Utilities.formatDate(d, 'America/Winnipeg', 'EEE, MMM d');
}

/* ---------- client: inquiry received ---------- */

function clientInquiryEmail_(q, s, vars) {
  const steps = [
    'We chat and plan the shoot together, with a shared Pinterest board for ideas.',
    'A 25% deposit holds your date. The rest is due on shoot day.',
    'Your edited gallery arrives within 2 to 4 weeks.',
  ].map((t, i) =>
    '<tr><td valign="top" style="padding:0 14px 12px 0;' + HEAD + 'font-size:18px;color:' + C.rust + ';">' + (i + 1) + '</td>' +
    '<td style="padding:0 0 12px;font-size:15px;line-height:1.5;">' + esc_(t) + '</td></tr>').join('');
  const inner =
    p_(esc_(fill_(s['Reply intro'], vars))) +
    summary_('What you sent', [['Session', q.session], ['Preferred date', prettyDate_(q.date) || 'Flexible'], ['Thinking', q.location], ['Inquiry ID', q.id]]) +
    '<p style="margin:0 0 12px;font-size:15px;font-weight:700;">How it works</p>' +
    '<table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 0 16px;' + BODY + '">' + steps + '</table>' +
    button_('See recent work', CONFIG.site + '/work/') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">' + esc_(s['Reply sign-off']) + '<br><b>JR</b></p>';
  return frame_('Inquiry received', fill_(s['Reply greeting'], vars).toLowerCase(), inner);
}

function clientInquiryText_(q, s, vars) {
  return [
    fill_(s['Reply greeting'], vars), '',
    fill_(s['Reply intro'], vars), '',
    'What you sent',
    'Session: ' + q.session,
    'Preferred date: ' + (prettyDate_(q.date) || 'Flexible'),
    q.location ? 'Thinking: ' + q.location : '',
    'Inquiry ID: ' + q.id, '',
    'How it works',
    '1. We chat and plan the shoot together, with a shared Pinterest board for ideas.',
    '2. A 25% deposit holds your date. The rest is due on shoot day.',
    '3. Your edited gallery arrives within 2 to 4 weeks.', '',
    'See recent work: ' + CONFIG.site + '/work/', '',
    s['Reply sign-off'], 'JR', CONFIG.ownerEmail,
  ].filter((l, i, a) => !(l === '' && a[i - 1] === '')).join('\n');
}

/* ---------- client: waitlist ---------- */

function clientWaitlistEmail_(s) {
  return frame_('Mini sessions', "you're on the list.",
    p_(esc_(s['Waitlist reply'])) +
    button_('See recent work', CONFIG.site + '/work/') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Talk soon,<br><b>JR</b></p>');
}

/* ---------- JR: new inquiry ---------- */

function ownerInquiryEmail_(q, sheetUrl) {
  const msg = q.message ? '<div style="background:' + C.bone + ';border-radius:14px;padding:16px 18px;margin:0 0 24px;font-size:15px;line-height:1.6;white-space:pre-wrap;">' + esc_(q.message) + '</div>' : '';
  const inner =
    summary_(q.name || q.email, [['Email', q.email], ['Session', q.session], ['Preferred date', prettyDate_(q.date) || 'Flexible'], ['Thinking', q.location], ['ID', q.id]]) +
    msg +
    button_('Reply to ' + firstName_(q.name), 'mailto:' + q.email + '?subject=' + encodeURIComponent('Re: ' + clientSubject_(q.id)) + '&body=' + encodeURIComponent('Hi ' + firstName_(q.name) + ',\n\n')) +
    '<p style="margin:0;font-size:14px;color:' + C.muted + ';">Saved in <a href="' + sheetUrl + '" style="color:' + C.rust + ';">rojr clients</a> as New. Use the button so your reply joins the client\'s confirmation thread with ' + esc_(q.id) + ' in the subject.</p>';
  return frame_('New inquiry', 'new inquiry.', inner);
}

function ownerInquiryText_(q) {
  return [
    'New inquiry (' + q.id + ')',
    'Name: ' + q.name, 'Email: ' + q.email, 'Session: ' + q.session,
    'Preferred date: ' + (q.date || 'Flexible'), 'Thinking: ' + (q.location || '-'), '',
    q.message || '(no message)', '',
    'Reply subject to use: Re: ' + clientSubject_(q.id),
  ].join('\n');
}
