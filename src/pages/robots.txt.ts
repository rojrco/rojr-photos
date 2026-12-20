import type { APIRoute } from 'astro';
import { url } from '../lib/shoots';

// Lets every search engine in and points it to the sitemap. Client galleries (/gallery/) stay out of search.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nDisallow: ${url('gallery/')}\n\nSitemap: ${new URL(url('sitemap.xml'), site).href}\n`, {
    headers: { 'Content-Type': 'text/plain' },
  });
