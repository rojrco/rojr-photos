import { defineConfig } from 'astro/config';

// The site lives at https://rojr.co (custom domain set in Settings › Pages, DNS at GoDaddy).
const site = process.env.SITE_URL || 'https://rojr.co';
const base = process.env.BASE_PATH || '/';

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  image: {
    // Photos are resized at build time; nothing is sent to an outside image service.
    responsiveStyles: false,
  },
});
