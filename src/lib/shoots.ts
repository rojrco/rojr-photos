import { getCollection, type CollectionEntry } from 'astro:content';
import type { ImageMetadata } from 'astro';

// Every photo in every shoot folder, found at build time.
const files = import.meta.glob<{ default: ImageMetadata }>(
  '/src/content/shoots/*/*.{jpg,jpeg,png,webp,JPG,JPEG,PNG,WEBP}',
  { eager: true }
);

// Every gallery shows at most this many photos, cover included.
export const MAX_PHOTOS = 10;

export type Shoot = CollectionEntry<'shoots'> & {
  slug: string;
  photos: { name: string; img: ImageMetadata }[];
  allPhotos: { name: string; img: ImageMetadata }[];
  coverImg: ImageMetadata;
};

const slugOf = (entry: CollectionEntry<'shoots'>) =>
  (entry.filePath ?? entry.id).replace(/\\/g, '/').split('/').slice(-2, -1)[0] || entry.id.split('/')[0];

export function photosFor(slug: string) {
  return Object.entries(files)
    .filter(([path]) => path.split('/').slice(-2, -1)[0] === slug)
    .map(([path, mod]) => ({ name: path.split('/').pop()!, img: mod.default }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

export function photo(slug: string, name: string): ImageMetadata {
  const hit = photosFor(slug).find((p) => p.name === name);
  if (!hit) throw new Error(`Photo "${name}" not found in shoot "${slug}"`);
  return hit.img;
}

export async function getShoots(): Promise<Shoot[]> {
  const entries = await getCollection('shoots', (e) => !e.data.hidden);
  return entries
    .map((e) => {
      const slug = slugOf(e);
      const allPhotos = photosFor(slug);
      let chosen: typeof allPhotos;
      if (e.data.photos?.length) {
        const names = new Set([e.data.cover, ...e.data.photos]);
        chosen = allPhotos.filter((p) => names.has(p.name));
        const missing = [...names].filter((n) => !allPhotos.some((p) => p.name === n));
        if (missing.length) throw new Error(`Shoot "${slug}" lists photos that aren't in its folder: ${missing.join(', ')}`);
      } else {
        chosen = [allPhotos.find((p) => p.name === e.data.cover)!, ...allPhotos.filter((p) => p.name !== e.data.cover)];
      }
      const keep = new Set(chosen.slice(0, MAX_PHOTOS).map((p) => p.name));
      const photos = allPhotos.filter((p) => keep.has(p.name));
      return { ...e, slug, photos, allPhotos, coverImg: photo(slug, e.data.cover) };
    })
    .sort((a, b) => a.data.order - b.data.order);
}

export const url = (path = '') => {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '');
  return `${base}/${path.replace(/^\//, '')}`;
};
