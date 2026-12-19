// Add photos to a shoot, resized for the web.
//
//   npm run add-photos -- <shoot-slug> <folder-of-photos> [--title "Shoot title"]
//
// - Creates src/content/shoots/<shoot-slug>/ (and a starter index.md) if it doesn't exist.
// - Resizes each photo to at most 2000 px on the long edge, JPEG quality 84, rotation applied.
// - Numbers files after the photos already in the shoot, in filename order of the source folder.
import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const args = process.argv.slice(2);
const titleIdx = args.indexOf('--title');
const title = titleIdx >= 0 ? args.splice(titleIdx, 2)[1] : null;
const [slug, src] = args;
if (!slug || !src || !/^[a-z0-9-]+$/.test(slug)) {
  console.error('Usage: npm run add-photos -- <shoot-slug> <folder> [--title "Title"]  (slug: lowercase-words-with-dashes)');
  process.exit(1);
}

const dir = path.join('src/content/shoots', slug);
fs.mkdirSync(dir, { recursive: true });
const isPhoto = (f) => /\.(jpe?g|png|webp|tiff?|heic)$/i.test(f);
const existing = fs.readdirSync(dir).filter(isPhoto);
let n = existing.reduce((m, f) => Math.max(m, parseInt(f, 10) || 0), 0);

const incoming = fs.readdirSync(src).filter(isPhoto).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
if (!incoming.length) { console.error(`No photos found in ${src}`); process.exit(1); }

const added = [];
for (const f of incoming) {
  n += 1;
  const base = path.parse(f).name.replace(/[^A-Za-z0-9_-]+/g, '-');
  const out = path.join(dir, `${String(n).padStart(2, '0')}-${base}.jpg`);
  await sharp(path.join(src, f)).rotate().resize(2000, 2000, { fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 84, progressive: true, mozjpeg: true }).toFile(out);
  added.push(path.basename(out));
}

const md = path.join(dir, 'index.md');
if (!fs.existsSync(md)) {
  const t = title ?? slug.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  fs.writeFileSync(md, `---
title: ${JSON.stringify(t)}
summary: "[One sentence describing the shoot.]"
tags: "[type / detail]"
categories: ["Portraits"]
order: 0
cover: ${JSON.stringify(added[0])}
featured: false
---

[A few sentences about the shoot.]
`);
  console.log(`Created ${md}: fill in summary, tags, categories and order.`);
}
console.log(`Added ${added.length} photo(s) to ${dir}:\n  ${added.join('\n  ')}`);
