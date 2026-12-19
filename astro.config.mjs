import { defineConfig } from 'astro/config';

// The site lives at https://www.rojr.co (custom domain www.rojr.co in Settings › Pages, DNS at GoDaddy).
const site = process.env.SITE_URL || 'https://www.rojr.co';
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
