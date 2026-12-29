import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

// One folder per shoot in src/content/shoots/<slug>/ holding index.md and its photos.
// Photos show in filename order, so number them (01-, 02-, ...).
const shoots = defineCollection({
  loader: glob({ pattern: '*/index.md', base: './src/content/shoots' }),
  schema: z.object({
    title: z.string(),
    summary: z.string(),
    tags: z.string(),
    categories: z.array(z.enum(['Portraits', 'Models', 'Couples', 'Families', 'Brands', 'Minis'])),
    order: z.number(),
    cover: z.string(),
    // Optional: filenames of the photos to show (up to 10, cover included). Without it,
    // the cover plus the next photos in filename order are shown.
    photos: z.array(z.string()).max(10).optional(),
    featured: z.boolean().default(false),
    hidden: z.boolean().default(false),
    session: z.string().optional(),
    season: z.string().optional(),
    location: z.string().optional(),
    // A client's own words about the shoot, shown under the gallery. Only with their OK.
    review: z.object({ quote: z.string(), name: z.string(), photo: z.string().optional() }).optional(),
  }),
});

export const collections = { shoots };
