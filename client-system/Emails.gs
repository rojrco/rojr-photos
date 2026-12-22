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

/* ---------- client: contract and invoice (phase 3) ---------- */

function contractEmail_(d, link, invoice) {
  const first = firstName_(d.client.name);
  const inner =
    p_('Your contract for your ' + esc_(sessionPhrase_(d.session)) + ' is ready. Have a read, and if it all looks good, accept it on the page. Your invoice (' + esc_(invoice) + ') is attached.') +
    summary_('Your shoot', [['Date', d.shoot.dateShort], ['Time', d.shoot.time], ['Where', d.shoot.location], ['Total', money_(d.price.total)], ['Deposit to hold your date', money_(d.price.deposit)]]) +
    button_('Review and accept', link) +
    p_('Once you accept, send the ' + money_(d.price.deposit) + ' deposit by Interac e-Transfer to <b>' + esc_(d.etransfer) + '</b> with <b>“' + esc_(d.reference) + '”</b> in the message. The ' + money_(d.price.balance) + ' balance is due on shoot day.') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Any questions, just reply.<br><b>JR</b></p>';
  return frame_('Contract ready', 'your contract, ' + first.toLowerCase() + '.', inner);
}

function contractText_(d, link, invoice) {
  return [
    'Hi ' + firstName_(d.client.name) + ',', '',
    'Your contract for your ' + sessionPhrase_(d.session) + ' is ready. Read and accept it here:', link, '',
    'Date: ' + d.shoot.dateShort, 'Time: ' + d.shoot.time, 'Where: ' + d.shoot.location,
    'Total: ' + money_(d.price.total), 'Deposit to hold your date: ' + money_(d.price.deposit), '',
    'Once you accept, send the deposit by Interac e-Transfer to ' + d.etransfer + ' with "' + d.reference + '" in the message. The balance is due on shoot day.',
    'Invoice ' + invoice + ' is attached.', '', 'JR', CONFIG.ownerEmail,
  ].join('\n');
}

/* ---------- client and JR: contract accepted ---------- */

function acceptedClientEmail_(d, acc) {
  const inner =
    p_('Thanks for accepting your contract. A PDF copy is attached for your records.') +
    summary_('Next: your deposit', [['Amount', money_(d.price.deposit)], ['Send by e-Transfer to', d.etransfer], ['Message', d.reference]]) +
    p_('Your date is held as soon as the deposit arrives. I’ll confirm by email.') +
    summary_('Your shoot', [['Date', d.shoot.dateShort], ['Time', d.shoot.time], ['Where', d.shoot.location], ['Balance on the day', money_(d.price.balance)]]) +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Talk soon,<br><b>JR</b></p>';
  return frame_('Contract accepted', "you're all set.", inner);
}

function acceptedClientText_(d, acc) {
  return ['Thanks for accepting your contract. A PDF copy is attached.', '',
    'Next: send the ' + money_(d.price.deposit) + ' deposit by Interac e-Transfer to ' + d.etransfer + ' with "' + d.reference + '" in the message. Your date is held as soon as it arrives.', '',
    'Shoot: ' + d.shoot.dateShort + ', ' + d.shoot.time + ', ' + d.shoot.location, 'Balance on the day: ' + money_(d.price.balance), '', 'JR', CONFIG.ownerEmail].join('\n');
}

function acceptedOwnerEmail_(d, acc) {
  return frame_('Contract accepted', 'contract accepted.',
    summary_(d.title, [['Accepted by', acc.name], ['When', acc.at], ['Contract', d.id], ['Shoot', d.shoot.dateShort + ', ' + d.shoot.time], ['Deposit to watch for', money_(d.price.deposit) + ' · “' + d.reference + '”']]) +
    '<p style="margin:0;font-size:14px;color:' + C.muted + ';">The signed PDF is attached and saved in Drive (rojr client files › Contracts). Mark the deposit paid in the client manager when it arrives.</p>');
}

/* ---------- client: payment received ---------- */

function paymentEmail_(c, which, amount, left) {
  const isDeposit = which === 'deposit';
  const rows = [['Amount', money_(amount)], ['Received', prettyDate_(c.paidOn)], ['Paid by', c.method]];
  rows.push(['Still to pay', left > 0 ? money_(left) + (c.shootDate ? ', due ' + prettyDate_(c.shootDate) : '') : 'Nothing, you’re all paid up']);
  const inner =
    p_(isDeposit ? 'Your deposit arrived, so your date is officially held. Thank you!' : 'Your payment arrived. Thank you!') +
    summary_('Receipt' + (c.invoice ? ' · invoice ' + c.invoice : ''), rows) +
    (isDeposit && c.shootDate ? p_('See you on ' + esc_(prettyDate_(c.shootDate)) + (c.location ? ' at ' + esc_(c.location) : '') + '.') : '') +
    '<p style="margin:0;font-size:15px;line-height:1.6;"><b>JR</b></p>';
  return frame_('Payment received', 'thanks, ' + firstName_(c.name).toLowerCase() + '.', inner);
}

function paymentText_(c, which, amount, left) {
  return ['Hi ' + firstName_(c.name) + ',', '',
    (which === 'deposit' ? 'Your deposit arrived, so your date is officially held.' : 'Your payment arrived.') + ' Thank you!', '',
    'Amount: ' + money_(amount), 'Received: ' + prettyDate_(c.paidOn), 'Paid by: ' + c.method,
    'Still to pay: ' + (left > 0 ? money_(left) : 'nothing'), c.invoice ? 'Invoice: ' + c.invoice : '', '', 'JR', CONFIG.ownerEmail].filter((l) => l !== null).join('\n');
}

/* ---------- client: gallery ready (phase 4) ---------- */

function galleryEmail_(g) {
  const cover = g.cover ? '<img src="https://drive.google.com/thumbnail?id=' + encodeURIComponent(g.cover) + '&sz=w1120" width="100%" alt="" style="display:block;width:100%;max-width:488px;height:auto;border:0;border-radius:18px;margin:0 0 24px;">' : '';
  const inner = cover +
    p_('Hi ' + esc_(firstName_(g.name)) + ', your photos are ready! Take your time looking through them.') +
    summary_(g.project || 'Your gallery', [['Photos', g.count + ' edited'], ['Available until', prettyDate_(g.expires)]]) +
    button_('View your gallery', g.link) +
    p_('Download them ' + (g.hasZip ? 'all as a ZIP, or ' : '') + 'one at a time. Tap the heart on your favourites and I’ll see your picks. If you share on Instagram, tag @rojr.photos so I can cheer you on.') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Thanks,<br><b>JR</b></p>';
  return frame_('Your gallery is ready', 'it’s here.', inner);
}

function galleryText_(g) {
  return ['Hi ' + firstName_(g.name) + ',', '', 'Your photos are ready! Take your time looking through them.', '',
    (g.project ? g.project + ': ' : '') + 'View your gallery: ' + g.link, g.count + ' edited photos, available until ' + prettyDate_(g.expires) + '.', '',
    'Download them ' + (g.hasZip ? 'all as a ZIP, or ' : '') + 'one at a time, and tap the heart on your favourites so I can see your picks.', '',
    'Thanks,', 'JR', CONFIG.ownerEmail].join('\n');
}

/* ---------- client: a note about the experience, a week after delivery ---------- */

function noteRequestEmail_(g) {
  const inner =
    p_('Hi ' + esc_(firstName_(g.name)) + ', I hope you’re enjoying your photos.') +
    p_('If you have a minute, I’d love to hear how the experience was for you. Pick a few tags, write a sentence or two, or both. It helps me make the next shoot better.') +
    button_('Leave a note', g.link + '#note') +
    p_('It’s at the bottom of your gallery. I may share notes on rojr.co with your first name. If you’d rather keep yours between us, just reply to this email instead.') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Thanks,<br><b>JR</b></p>';
  return frame_('Your experience', 'how was it?', inner);
}

function noteRequestText_(g) {
  return ['Hi ' + firstName_(g.name) + ',', '', 'I hope you’re enjoying your photos.', '',
    'If you have a minute, I’d love to hear how the experience was for you. Pick a few tags, write a sentence or two, or both. It helps me make the next shoot better.', '',
    'Leave a note at the bottom of your gallery: ' + g.link + '#note', '', 'I may share notes on rojr.co with your first name. If you’d rather keep yours between us, just reply to this email instead.', '', 'Thanks,', 'JR', CONFIG.ownerEmail].join('\n');
}

/* ---------- JR: a client left a note ---------- */

function ownerNoteEmail_(n) {
  return frame_('Client note', firstName_(n.name).toLowerCase() + ' left a note.',
    (n.text ? '<div style="background:' + C.bone + ';border-radius:14px;padding:16px 18px;margin:0 0 24px;font-size:15px;line-height:1.6;white-space:pre-wrap;">' + esc_(n.text) + '</div>' : '') +
    (n.tags ? p_('<b>Tags:</b> ' + esc_(n.tags)) : '') +
    summary_(n.name, [['Project', n.project], ['OK to share on rojr.co', n.share ? 'Yes, with their first name' : 'No, private']]) +
    '<p style="margin:0;font-size:14px;color:' + C.muted + ';">Saved on their client page in the client manager.</p>');
}

function ownerNoteText_(n) {
  return [n.name + ' left a note' + (n.project ? ' about ' + n.project : '') + ':', '', n.text || '(no written note)', n.tags ? 'Tags: ' + n.tags : '', '', 'OK to share on rojr.co: ' + (n.share ? 'yes, with their first name' : 'no, private')].join('\n');
}

/* ---------- client: shoot reminder, the day before (phase 5) ---------- */

function reminderEmail_(c, note) {
  const left = c.balanceDue > 0 ? money_(c.balanceDue) : '';
  const inner =
    p_('Hi ' + esc_(firstName_(c.name)) + ', just a reminder that your shoot is tomorrow. I can’t wait!') +
    summary_(c.project || 'Your shoot', [['When', c.when], ['Where', c.location || 'As we planned'], ['Length', c.length]].concat(left ? [['Balance due on the day', left + ' (e-Transfer to ' + c.etransfer + ' or cash)']] : [])) +
    (note ? p_(esc_(note)) : '') +
    p_('Running late or something came up? Just reply to this email.') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">See you soon,<br><b>JR</b></p>';
  return frame_('Shoot reminder', 'see you tomorrow.', inner);
}

function reminderText_(c, note) {
  return ['Hi ' + firstName_(c.name) + ',', '', 'Just a reminder that your shoot is tomorrow.', '',
    'When: ' + c.when, 'Where: ' + (c.location || 'As we planned'), 'Length: ' + c.length,
    c.balanceDue > 0 ? 'Balance due on the day: ' + money_(c.balanceDue) + ' (e-Transfer to ' + c.etransfer + ' or cash)' : '',
    '', note || '', '', 'Running late or something came up? Just reply to this email.', '', 'See you soon,', 'JR', CONFIG.ownerEmail].join('\n');
}

/* ---------- client: gallery closes in a week ---------- */

function galleryClosingEmail_(g) {
  const inner =
    p_('Hi ' + esc_(firstName_(g.name)) + ', a quick heads-up: your gallery closes on <b>' + esc_(prettyDate_(g.expires)) + '</b>. If you haven’t saved your photos yet, now’s a good time.') +
    button_('Download your photos', g.link) +
    p_('Use the Download buttons for full quality' + (g.hasZip ? ', or Download all to get every photo at once' : '') + '. Keep a copy somewhere safe, like your computer or a cloud backup.') +
    '<p style="margin:0;font-size:15px;line-height:1.6;">Thanks again,<br><b>JR</b></p>';
  return frame_('Gallery closing soon', 'one week left.', inner);
}

function galleryClosingText_(g) {
  return ['Hi ' + firstName_(g.name) + ',', '', 'A quick heads-up: your gallery closes on ' + prettyDate_(g.expires) + '. If you haven’t saved your photos yet, now’s a good time.', '',
    g.link, '', 'Use the Download buttons for full quality' + (g.hasZip ? ', or Download all for every photo at once' : '') + '.', '', 'Thanks again,', 'JR', CONFIG.ownerEmail].join('\n');
}

/* ---------- waitlist: mini sessions are open ---------- */

function minisEmail_(m) {
  const paras = String(m.message || '').split(/\n\s*\n/).map((t) => p_(esc_(t.trim()).replace(/\n/g, '<br>'))).join('');
  const inner = paras + button_(m.button || 'Book a mini session', m.link || CONFIG.site + '/book/') +
    '<p style="margin:0 0 18px;font-size:15px;line-height:1.6;"><b>JR</b></p>' +
    '<p style="margin:0;font-size:12px;line-height:1.5;color:' + C.muted + ';">You’re getting this because you joined the mini session list on rojr.co. Reply “remove me” and I’ll take you off it.</p>';
  return frame_('Mini sessions', String(m.heading || 'minis are open.').toLowerCase(), inner);
}

function minisText_(m) {
  return [String(m.message || ''), '', (m.button || 'Book a mini session') + ': ' + (m.link || CONFIG.site + '/book/'), '', 'JR', CONFIG.ownerEmail, '',
    'You’re getting this because you joined the mini session list on rojr.co. Reply "remove me" and I’ll take you off it.'].join('\n');
}
