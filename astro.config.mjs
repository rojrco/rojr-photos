import { defineConfig } from 'astro/config';

// While the site lives at https://rojrco.github.io/rojr-photos/ it needs a base path.
// Once rojr.co points here, set SITE_URL=https://www.rojr.co and BASE_PATH=/ in the
// GitHub workflow (or just change the defaults below).
const site = process.env.SITE_URL || 'https://rojrco.github.io';
const base = process.env.BASE_PATH || '/rojr-photos';

export default defineConfig({
  site,
  base,
  trailingSlash: 'ignore',
  image: {
    // Photos are resized at build time; nothing is sent to an outside image service.
    responsiveStyles: false,
  },
});
