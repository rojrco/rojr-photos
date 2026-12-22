import type { APIRoute } from 'astro';
import { url } from '../lib/shoots';

// Lets every search engine in and points it to the sitemap. Client galleries (/gallery/) and contracts (/contract/) stay out of search
// through their own noindex tag, so they are not blocked here: a blocked page's noindex can't be read.
export const GET: APIRoute = ({ site }) =>
  new Response(`User-agent: *\nAllow: /\n\nSitemap: ${new URL(url('sitemap.xml'), site).href}\n`, {
    headers: { 'Content-Type': 'text/plain' },
  });
