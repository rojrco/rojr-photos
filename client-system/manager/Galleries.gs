/**
 * Client galleries (phase 4), client manager side.
 *
 * 1. "Make Drive folder" creates rojr client files › Galleries › <client, shoot date>.
 *    Export the edited JPGs from Lightroom into it, plus one ZIP of them.
 * 2. "Publish gallery" reads the folder, turns on "anyone with the link can view"
 *    for the folder and its photos, and saves the photo list with a private code
 *    in the Galleries tab. The client sees it at rojr.co/gallery/?g=<code>.
 * 3. "Send gallery" emails the link, starts the 3-month window and moves the
 *    client to Delivered. The client's hearts (favourites) show up here.
 * 4. The client can leave a note about their experience from the gallery's Leave a review button.
 *    It shows on their client page, with whether it's OK to share.
 * 5. "Choose cover" picks the photo at the top of the gallery and in the gallery email.
 *    Without one (or if that photo leaves the folder), the first photo is used.
 */

const GALLERY_COLUMNS = ['Gallery ID', 'Client ID', 'Code', 'Folder ID', 'Created', 'Sent on', 'Expires on', 'Opened on', 'Photos', 'ZIP', 'Favourites', 'Status', 'Closing reminder sent',
  'Client note', 'Note tags', 'Note OK to share', 'Note left on', 'Note request sent', 'Cover'];
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

/** Makes the client's Drive folder and returns its link. */
function makeGalleryFolder(clientId) {
  const c = readClients_().find((x) => x.id === clientId);
  if (!c) throw new Error('Client not found.');
  const k = galleryFor_(clientId);
  if (k && k.folderId) return { url: 'https://drive.google.com/drive/folders/' + k.folderId };
  const parent = filesFolder_();
  const subs = parent.getFoldersByName('Galleries');
  const galleries = subs.hasNext() ? subs.next() : parent.createFolder('Galleries');
  const name = (c.project || c.name || c.email) + (c.shootDate ? ', ' + c.shootDate : '');
  const folder = galleries.createFolder(name);
  setGallery_(clientId, { 'Folder ID': folder.getId(), Created: new Date(), Status: 'Folder' });
  return { url: folder.getUrl() };
}

/** Reads the folder and publishes the gallery (or refreshes it after adding photos). */
function publishGallery(clientId, folderLink) {
  const c = readClients_().find((x) => x.id === clientId);
  if (!c) throw new Error('Client not found.');
  let k = galleryFor_(clientId);
  const fromLink = folderIdFrom_(folderLink);
  const folderId = fromLink || (k && k.folderId);
  if (!folderId) throw new Error('Make the Drive folder first, or paste a folder link.');
  let folder;
  try { folder = DriveApp.getFolderById(folderId); } catch (e) { throw new Error('That Drive folder can’t be opened from this account.'); }

  const photos = [];
  let zip = null;
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    if (f.isTrashed()) continue;
    const type = f.getMimeType();
    if (PHOTO_TYPES.indexOf(type) > -1) photos.push({ id: f.getId(), name: f.getName(), f: f });
    else if (type === 'application/zip' || type === 'application/x-zip-compressed' || /\.zip$/i.test(f.getName())) {
      if (!zip || f.getSize() > zip.size) zip = { id: f.getId(), name: f.getName(), size: f.getSize(), f: f };
    }
  }
  if (!photos.length) throw new Error('No JPG or PNG photos in that folder yet.');
  const order = orderPhotos_(photos, folderId);

  // Viewable by anyone with the link, like a Lightroom shared album. The folder itself stays unlisted.
  const share = (item) => { try { item.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { console.error('sharing', e); throw new Error('Google Workspace blocked link sharing. In admin.google.com › Apps › Drive › Sharing settings, allow sharing outside rojr.co.'); } };
  photos.forEach((p) => share(p.f));
  if (zip) share(zip.f);

  const values = {
    'Folder ID': folderId,
    Photos: JSON.stringify(photos.map((p) => (p.w && p.h ? [p.id, p.name, p.w, p.h] : [p.id, p.name]))),
    ZIP: zip ? JSON.stringify([zip.id, zip.name, zip.size]) : '',
  };
  if (!k || !k.code) {
    values.Code = Utilities.getUuid().replace(/-/g, '').slice(0, 20);
    values.Created = new Date();
  }
  if (!k || ['Folder', ''].indexOf(k.status) > -1) values.Status = 'Ready';
  setGallery_(clientId, values);
  return Object.assign(galleryFor_(clientId), { order: order });
}

/**
 * Puts photos in the order they were taken, using the capture time Drive reads from
 * each photo (camera EXIF). If any photo has no capture time (or Drive hasn't read it
 * yet), falls back to file-name order for the whole gallery and says how many were missing.
 */
function orderPhotos_(photos, folderId) {
  const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });
  const meta = photoMeta_(folderId);
  photos.forEach((p) => { const m = meta[p.id] || {}; p.time = m.time || ''; p.w = m.w || 0; p.h = m.h || 0; });
  const missing = photos.filter((p) => !p.time).length;
  if (!missing) {
    photos.sort((a, b) => (a.time < b.time ? -1 : a.time > b.time ? 1 : byName(a, b)));
    return { by: 'time' };
  }
  photos.sort(byName);
  return { by: 'name', missing: missing };
}

/** Capture time and pixel size per file id, via the Drive API (enabled in appsscript.json). Empty if unavailable. */
function photoMeta_(folderId) {
  const out = {};
  if (typeof Drive === 'undefined' || !Drive.Files) return out;
  try {
    let token;
    do {
      const res = Drive.Files.list({
        q: "'" + folderId + "' in parents and trashed = false",
        fields: 'nextPageToken, files(id, imageMediaMetadata(time, width, height, rotation))',
        pageSize: 1000,
        pageToken: token,
      });
      (res.files || []).forEach((f) => {
        const m = f.imageMediaMetadata;
        if (!m) return;
        const turned = m.rotation === 1 || m.rotation === 3;   // 90° or 270°: width and height swap
        out[f.id] = { time: m.time || '', w: (turned ? m.height : m.width) || 0, h: (turned ? m.width : m.height) || 0 };
      });
      token = res.nextPageToken;
    } while (token);
  } catch (e) {
    console.error('photo details', e);
  }
  return out;
}

/** The chosen cover's file id, or the first photo's when none is chosen or it's no longer in the gallery. */
function coverId_(cover, photos) {
  return photos.some((p) => p[0] === cover) ? cover : photos.length ? photos[0][0] : '';
}

/** Every photo in the gallery, for the cover picker. */
function galleryPhotos(clientId) {
  const k = galleryFor_(clientId);
  const photos = JSON.parse((k && k.photos) || '[]');
  if (!photos.length) throw new Error('Publish the gallery first.');
  return { cover: coverId_(k.cover, photos), chosen: photos.some((p) => p[0] === k.cover), photos: photos.map((p) => ({ id: p[0], name: p[1], w: p[2] || 0, h: p[3] || 0 })) };
}

/** Sets the cover photo. A blank id goes back to the first photo. */
function setGalleryCover(clientId, photoId) {
  const k = galleryFor_(clientId);
  const photos = JSON.parse((k && k.photos) || '[]');
  const id = String(photoId || '');
  if (!photos.length) throw new Error('Publish the gallery first.');
  if (id && !photos.some((p) => p[0] === id)) throw new Error('That photo isn’t in the gallery any more. Refresh photos and try again.');
  setGallery_(clientId, { Cover: id });
  return { cover: coverId_(id, photos), chosen: !!id };
}

/** Emails the gallery, sets the expiry and moves the client to Delivered. */
function sendGallery(clientId) {
  const k = galleryFor_(clientId);
  if (!k || !k.code) throw new Error('Publish the gallery first.');
  const c = readClients_().find((x) => x.id === clientId);
  if (!c.email) throw new Error('This client has no email address.');
  const s = settings_();
  const months = Number(s['Gallery months'] || 3);
  const expires = new Date();
  expires.setMonth(expires.getMonth() + months);
  const link = CONFIG.site + '/gallery/?g=' + k.code;
  const photos = JSON.parse(k.photos || '[]');
  const g = { name: c.name, project: c.project, link: link, count: photos.length, expires: fmt_(expires), cover: coverId_(k.cover, photos), hasZip: !!k.zip };
  MailApp.sendEmail({
    to: c.email, replyTo: CONFIG.ownerEmail, name: CONFIG.senderName,
    subject: 'Your gallery is ready · ' + CONFIG.senderName,
    htmlBody: galleryEmail_(g), body: galleryText_(g),
  });
  setGallery_(clientId, { 'Sent on': new Date(), 'Expires on': expires, Status: 'Sent' });
  saveClient(clientId, { status: 'Delivered', galleryLink: link, gallerySent: fmt_(new Date()) });
  return galleryFor_(clientId);
}

/* ---------- Galleries tab ---------- */

function galleriesSheet_() {
  const ss = book_();
  let sh = ss.getSheetByName('Galleries');
  if (!sh) {
    sh = ss.insertSheet('Galleries');
    sh.appendRow(GALLERY_COLUMNS);
    sh.getRange(1, 1, 1, GALLERY_COLUMNS.length).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  const head = sh.getRange(1, 1, 1, Math.max(1, sh.getLastColumn())).getValues()[0].map(String);
  const missing = GALLERY_COLUMNS.filter((c) => head.indexOf(c) === -1);
  if (missing.length) sh.getRange(1, head.filter(Boolean).length + 1, 1, missing.length).setValues([missing]).setFontWeight('bold');
  return sh;
}

function readGalleries_() {
  const rows = galleriesSheet_().getDataRange().getValues();
  const head = rows.shift().map(String);
  const get = (r, n) => { const v = r[head.indexOf(n)]; return v instanceof Date ? fmt_(v) : String(v == null ? '' : v); };
  return rows.filter((r) => get(r, 'Client ID')).map((r) => ({
    id: get(r, 'Gallery ID'), clientId: get(r, 'Client ID'), code: get(r, 'Code'), folderId: get(r, 'Folder ID'),
    created: get(r, 'Created'), sent: get(r, 'Sent on'), expires: get(r, 'Expires on'), opened: get(r, 'Opened on'),
    photos: get(r, 'Photos'), zip: get(r, 'ZIP'), favourites: get(r, 'Favourites'), status: get(r, 'Status'),
    closingSent: head.indexOf('Closing reminder sent') > -1 ? get(r, 'Closing reminder sent') : '',
    note: get(r, 'Client note'), noteTags: get(r, 'Note tags').split(',').map((t) => t.trim()).filter(Boolean), noteShare: get(r, 'Note OK to share') === 'Yes', noteOn: get(r, 'Note left on'), noteRequested: get(r, 'Note request sent'), cover: get(r, 'Cover'),
  }));
}

function galleryFor_(clientId) {
  return readGalleries_().filter((g) => g.clientId === clientId).pop() || null;
}

/** Short form of every gallery, for the page. */
function gallerySummaries_() {
  const out = {};
  readGalleries_().forEach((g) => {
    const photos = JSON.parse(g.photos || '[]');
    const favIds = JSON.parse(g.favourites || '[]');
    out[g.clientId] = {
      status: g.status, sent: g.sent, expires: g.expires, opened: g.opened,
      count: photos.length, zip: !!g.zip, cover: coverId_(g.cover, photos), coverChosen: photos.some((p) => p[0] === g.cover),
      folder: g.folderId ? 'https://drive.google.com/drive/folders/' + g.folderId : '',
      link: g.code ? CONFIG.site + '/gallery/?g=' + g.code : '',
      favourites: photos.filter((p) => favIds.indexOf(p[0]) > -1).map((p) => p[1]),
      note: g.note, noteTags: g.noteTags, noteShare: g.noteShare, noteOn: g.noteOn, noteRequested: g.noteRequested,
    };
  });
  return out;
}

/** Creates or updates the client's gallery row. */
function setGallery_(clientId, values) {
  const sh = galleriesSheet_();
  const lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    const rows = sh.getDataRange().getValues();
    const head = rows[0].map(String);
    let r = -1;
    rows.forEach((row, i) => { if (i > 0 && String(row[head.indexOf('Client ID')]) === clientId) r = i; });
    if (r === -1) {
      sh.appendRow(head.map((h) => (h === 'Client ID' ? clientId : h === 'Gallery ID' ? clientId + '-G' : '')));
      r = sh.getLastRow() - 1;
    }
    Object.keys(values).forEach((k) => sh.getRange(r + 1, head.indexOf(k) + 1).setValue(values[k]));
  } finally {
    lock.releaseLock();
  }
}

function folderIdFrom_(link) {
  const s = String(link || '').trim();
  if (!s) return '';
  const m = /folders\/([\w-]{10,})/.exec(s) || /[?&]id=([\w-]{10,})/.exec(s) || /^([\w-]{10,})$/.exec(s);
  if (!m) throw new Error('That doesn’t look like a Google Drive folder link.');
  return m[1];
}

/** The "rojr client files" folder in Drive, shared with contracts and invoices. */
function filesFolder_() {
  const s = settingsSheet_();
  const rows = s.getDataRange().getValues();
  const r = rows.findIndex((x) => String(x[0]) === 'Files folder ID');
  try { if (r > -1 && rows[r][1]) return DriveApp.getFolderById(String(rows[r][1])); } catch (e) { /* make a new one */ }
  const folder = DriveApp.createFolder('rojr client files');
  if (r > -1) s.getRange(r + 1, 2).setValue(folder.getId());
  else s.appendRow(['Files folder ID', folder.getId()]);
  return folder;
}
