# rojr.co: JR Francisco Photography

This repository is the whole website. There is no CMS: JR manages content by asking Claude, and every change pushed to `main` publishes automatically through GitHub Actions to GitHub Pages (about 2 minutes).

## How the site is built

- Astro static site. `npm run build` to check, `npm run dev` to preview.
- Design: Prairie palette (bone `#ECE5D8`, ink `#1C1A17`, rust `#A8432A`), Dela Gothic One headings, Archivo body. Fonts are self-hosted in `src/assets/fonts/`. All styles are in `src/styles/global.css`.
- Pages: `src/pages/` (home, `work/` index, `work/[slug]` shoot template, about, book, 404). Layout, header and footer: `src/layouts/Base.astro`.
- Scroll motion (inspired by littleghost.ca): `src/scripts/motion.ts` plus the "Scroll motion" block in `global.css`. Add `data-reveal` (fade up; `style="--i:N"` to delay), `data-stagger` on a parent (children reveal one after another), `data-wipe` on an `overflow:hidden` box with an image (uncovers from the bottom and zooms 125%→100% with scroll), or `data-drift="1|-1"` (sideways drift). It only runs when JS is on and the visitor hasn't asked for reduced motion; otherwise everything shows normally.
- No third-party services: no form service, no image CDN, no Google Fonts. Keep it that way unless JR asks. The one exception, at JR's request (Dec 2026), is Cloudflare Web Analytics: a cookie-free script at the end of `Base.astro`, site `rojr.co` in JR's Cloudflare account (GitHub sign-in). It's left off `noindex` pages so private gallery and contract codes never reach it.

## Content: where things live

### Shoots: `src/content/shoots/<slug>/`
One folder per shoot: an `index.md` plus its photos. The folder name is the URL (`/work/<slug>/`).

`index.md` front matter:
- `title`: shown everywhere. Use ` · ` to add a client or agency (e.g. `Brynn · Swish Models`); the bento label shows the part before it.
- `summary`: one sentence, used for search engines and link previews.
- `tags`: the small line under titles, lowercase, `type / detail`.
- `categories`: any of `Portraits`, `Models`, `Couples`, `Families`, `Brands`, `Minis`. These drive the filters on Every shoot. To add a new category, add it to the enum in `src/content.config.ts` and the list in `src/pages/work/index.astro`.
- `order`: position in lists, lowest first. Renumber the others when inserting.
- `cover`: filename of the cover photo in the folder. It opens the shoot page, so a landscape photo works best there.
- `photos`: optional list of filenames to show. **Every gallery shows at most 10 photos, cover included** (`MAX_PHOTOS` in `src/lib/shoots.ts`, JR's rule). Without `photos`, it's the cover plus the next ones in filename order. Extra files in the folder are kept but not shown or published.
- `featured`: `true` puts the shoot in the homepage bento ("Fresh from the lab"). Exactly 4 should be featured; the first 4 by `order` are used. Below the bento, the homepage lists the next 6 shoots by `order` that aren't featured, then a "See all N shoots" link to Work.
- `hidden`: `true` removes the shoot from the site without deleting it.
- Optional: `session`, `season`, `location` (shown in the details list).
- `review` (optional): `quote` and `name`, a client's own words shown under the gallery. Only add one JR confirms the client agreed to share, and keep their wording. The page adds the quote marks; the opening one hangs outside the text edge (JR's preference for pull quotes, `text-indent` on `.review blockquote`). It also joins the rotating "Kind words" section at the bottom of the homepage (`src/components/Reviews.astro`) by itself; add `photo` (a file in the folder, best at 4:5) to pick the picture shown there, otherwise it uses the cover.
- Body: the story, in Markdown, in JR's words. Never invent details about clients or shoots; ask JR.

Photos show in filename order, so they're numbered `01-`, `02-`, ... Store web versions only: max 2000 px long edge, JPEG ~84 quality. The build makes responsive WebP sizes.

### Adding a shoot
1. Get the photos (from a folder JR shares, attachments, or a link he gives).
2. `npm run add-photos -- <slug> <folder> --title "Title"` resizes and numbers them, and writes a starter `index.md`.
3. Fill in `index.md` with JR's details. Ask for anything missing rather than guessing (categories, story, client name).
4. Pick the cover with JR, or suggest a strong landscape shot and say which.
5. Update `order` (new work usually goes first) and `featured` if it should be on the homepage.
6. `npm run build` to check, then commit and push to `main`.

### Everything else: `src/data/site.json`
Contact details, tagline, homepage intro, hero icons (shoot and photo for each; for a vertical photo add `side` with its backdrop colour, so wide screens show it on the right, clear of the headline), the three steps, About (bio, bio2 second paragraph, start year, one-liner, portrait; the photo box is hidden until a portrait is set), session cards (name, price, details, photo), booking terms (deposit, travel), the mini sessions waitlist card (`minis`; set it to `null` to hide, or replace it with a real session card when minis run), and FAQ.

Current pricing (JR's): $200 for 1 hour with at least 20 edited photos, +$50 per extra 30 minutes (+10 photos). Brand & editorial shoots start at $500 (creative brief and planning included) and show "Custom quote" on the Book page instead of a price (`price: null`, `priceNote`); the client manager uses the `Brand base price` and `Brand extra 30 min` Settings rows for them. 25% deposit, balance on shoot day. Gallery in 2–4 weeks. Travel inside the Perimeter included; outside is quoted (no set rate yet). Mini sessions are switched on and off by JR in the client manager (Waitlist page › Mini sessions), not here: while off, the minis card is the waitlist; while on, the Book page loads the event and open times from the inquiry script and shows the booking section (`#mini-times`). See "Mini sessions" in `client-system/README.md`. Photos here are referenced by shoot slug and filename, and the build fails if one is missing, which is good. Replace `[BRACKETED]` placeholders only with JR's own words.

The About portrait lives in the hidden shoot `about-jr`. To change it, add the new photo there and update `"portrait": { "shoot", "photo", "alt" }`. The box is 2:3 (`.portrait` in `global.css`), so a vertical photo shows uncropped.

## Search engines (SEO)
- `Base.astro` sets the title, description, canonical link, share image (a page's own, otherwise the first featured shoot's cover) and, on the homepage, the business details as structured data (ProfessionalService in Winnipeg, Instagram and LinkedIn links).
- `src/pages/sitemap.xml.ts` lists every public page and shoot (hidden shoots stay out); `src/pages/robots.txt.ts` points to it. Client galleries (`/gallery/`), contracts (`/contract/`) and the 404 page stay out of search through a `noindex` tag, not robots.txt, so Google can read it.
- Google Search Console: property `rojr.co` (Domain type) under JR's Google account, sitemap `https://www.rojr.co/sitemap.xml` submitted Dec 19, 2026.
- A shoot's `summary` is its search description; its story is the page's main text, so a few sentences naming the place and kind of shoot help it rank.

## Publishing

- Pushing to `main` builds and deploys (`.github/workflows/deploy.yml`). Check the Actions tab if a deploy fails.
- The site lives at https://www.rojr.co; rojr.co redirects there (custom domain `www.rojr.co` in Settings › Pages, `public/CNAME`). Base path is `/`. Always build links with `url()` from `src/lib/shoots.ts`, never hard-coded `/` paths, so a base path change stays easy.
- DNS is at GoDaddy (GoDaddy nameservers ns47/ns48.domaincontrol.com): four A records on `@` to GitHub Pages (185.199.108-111.153), `www` CNAME to `rojrco.github.io`, Google Workspace MX `smtp.google.com` and SPF TXT, DKIM TXT on `google._domainkey`, and a `google-site-verification=` TXT on `@` for Google Search Console. Never remove the Google records: they carry hello@rojr.co email and keep Search Console verified. JR makes DNS changes in GoDaddy.
- Squarespace is cancelled; Google Workspace is billed directly by Google.

## Limits to watch
- GitHub Pages sites should stay under about 1 GB. At web size that's roughly 2,000+ photos; mention it to JR if the repo grows past ~600 MB.
- The inquiry form and minis waitlist post to JR's own Google Apps Script (`client-system/`, see its README) when `formEndpoint` in `site.json` holds the web app URL; the script saves to the "rojr clients" Sheet and sends the emails. With `formEndpoint` empty, or if the script can't be reached, the forms fall back to opening the visitor's email app. No third-party form service.
- The client manager (`client-system/manager/`) is a second Apps Script attached to the Sheet, deployed with access "Only myself". It loads the site fonts from `public/fonts/`, so keep those files at those paths.
- Contracts: `src/pages/contract.astro` (rojr.co/contract/?c=<code>, kept out of search) holds no client data; it loads the contract from the inquiry script and posts the acceptance back. Contract wording lives in `client-system/manager/Contracts.gs`; `client-system/Emails.gs` and `Docs.gs` are shared by both scripts.
- Galleries: `src/pages/gallery.astro` (rojr.co/gallery/?g=<code>, kept out of search) holds no client data; it loads the photo list from the inquiry script and the photos from Google Drive. Publishing and sending happen in the client manager (`client-system/manager/Galleries.gs`).
- Client notes: the "how was it?" pop-up on the gallery page, opened by Leave a review in its sticky header (`kind=note`), saved in the Galleries tab with permission to share. Only notes marked OK to share may go on the site, first name only, word for word. See "Client notes" in `client-system/README.md`.
- Mini sessions (`client-system/Minis.gs`, shared by both scripts, plus `client-system/manager/MinisAdmin.gs`): settings and bookings live in the Sheet's Minis and Mini bookings tabs; the Book page reads `?minis=1` and books with `kind=minibook`.
- Phase 5 (`client-system/manager/Polish.gs`): an 8 am daily timer sends shoot reminders and gallery-closing reminders and archives expired galleries; bookings sync to hello@rojr.co's Google Calendar; the manager has Email previews and a Waitlist page for the "minis are open" email. See `client-system/README.md`.
- Apps Script code lives in `client-system/`. It doesn't deploy with the site: after changing it, JR pastes the files into the Apps Script editor and deploys a new version (same URL).
