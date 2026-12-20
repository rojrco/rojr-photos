import type { APIRoute } from 'astro';
import { getShoots, url } from '../lib/shoots';

// Lists every public page so search engines find them. Hidden shoots stay out.
export const GET: APIRoute = async ({ site }) => {
  const shoots = await getShoots();
  const paths = ['', 'work/', 'about/', 'book/', ...shoots.map((s) => `work/${s.slug}/`)];
  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${paths.map((p) => `  <url><loc>${new URL(url(p), site).href}</loc></url>`).join('\n')}
</urlset>
`;
  return new Response(body, { headers: { 'Content-Type': 'application/xml' } });
};
