# rojr client system

Google Apps Script that runs JR's client side of rojr.co inside his Google Workspace (hello@rojr.co). The plan lives in the "rojr client system plan" doc; designs are on the "rojr client manager" canvas.

## Phase 1: inquiries (this folder)

- `Code.gs`: receives the Book page form and the mini sessions waitlist, saves them to the "rojr clients" Sheet, emails JR, sends the visitor a reply.
- `Emails.gs`: the branded HTML emails (inquiry received, waitlist, new-inquiry alert to JR).
- `appsscript.json`: settings (Winnipeg time zone, permissions: Sheets and sending email only).

Spam protection: a hidden "website" field, a 3-second minimum fill time, and one submission per email address per minute. Typed text that starts with `=`, `+`, `-` or `@` is stored as plain text, never as a formula.

## Install (once, about 10 minutes, signed in as hello@rojr.co)

1. Go to script.google.com and click **New project**. Rename it "rojr client system".
2. Replace the contents of `Code.gs` with this folder's `Code.gs`.
3. Click **+** next to Files, choose **Script**, name it `Emails`, and paste `Emails.gs`.
4. Click the gear (**Project Settings**), tick **Show "appsscript.json" manifest file**, go back to the editor, open `appsscript.json` and paste this folder's version.
5. In the editor, pick the `setup` function in the toolbar and click **Run**. Approve the permissions (it's your own script; Google shows a warning because it isn't published to the store: **Advanced › Go to rojr client system**). The log shows the new Sheet's link.
6. Click **Deploy › New deployment**, type **Web app**, Execute as **Me (hello@rojr.co)**, Who has access **Anyone**. Click **Deploy** and copy the **Web app URL** (ends in `/exec`).
7. Give that URL to Claude. It goes in `formEndpoint` in `src/data/site.json`, and the Book page starts sending inquiries straight to the Sheet.

## Phase 2: client manager (`manager/`)

JR's private page for running bookings: a pipeline board (drag cards between New → Delivered), a client page (money with the price maths, shoot details, gallery due date, notes, contact, their inquiry, emails from Gmail), a **This week** view (replies waiting, shoots in the next 7 days, galleries due in 2 weeks, money to collect), **All clients** with search, and **+ Add client** for bookings that came by Instagram or text.

It's a second, separate script attached to the "rojr clients" Sheet, so it can be locked to JR's account while the inquiry script stays open for the public form.

- `manager/Code.gs`: reads and writes the Clients tab, works out total, deposit and balance from the length ($200 first hour, +$50 per extra 30 min, 25% deposit, all from the Settings tab), marks payments, makes Gmail reply drafts, lists emails with a client.
- `manager/Index.html`: the page (Prairie palette, site fonts loaded from www.rojr.co/fonts).
- `manager/appsscript.json`: access **Only myself**; permissions: this Sheet, Gmail drafts, reading Gmail.

`setup()` adds the new columns to the end of the Clients tab (phone, Instagram, Pinterest, start time, length, location, total, deposit, paid dates, payment method, gallery link, updated) and new Settings rows (Base price, Extra 30 min, Deposit %, Gallery weeks, Reply draft). Nothing existing moves, so the inquiry form keeps working untouched.

### Install (once, about 5 minutes, signed in as hello@rojr.co)

1. Open the **rojr clients** Sheet, then **Extensions › Apps Script**. Rename the project "rojr client manager".
2. Replace `Code.gs` with `manager/Code.gs`.
3. Click **+** next to Files, choose **HTML**, name it `Index` (no extension), and paste `manager/Index.html`.
4. Gear (**Project Settings**) › tick **Show "appsscript.json"**, then paste `manager/appsscript.json` into it.
5. Pick `setup` in the toolbar and click **Run**. Approve the permissions (**Advanced › Go to rojr client manager**).
6. **Deploy › New deployment › Web app**: Execute as **Me**, Who has access **Only myself**. Deploy, open the **Web app URL**, and bookmark it (add it to your phone's home screen too).

If the page says you need access, your browser is signed in to more than one Google account: open the link in a window where hello@rojr.co is the only (or first) account.

## Phase 3: contracts and invoices

- **Contract wording**: `manager/Contracts.gs`, `CONTRACT_SECTIONS` (from the "rojr photography contract template" doc). Personal or Commercial licence is picked automatically (Brand & editorial session, or a business name) and can be overridden per client.
- **Create contract** (client page) fills it from the booking and saves it in a new **Contracts** tab with a private 16-character code. **Preview** opens `www.rojr.co/contract/?c=<code>`. **Update with changes** makes a new version; the old link stops working.
- **Send contract** emails the link with a PDF invoice attached (numbered 2026-001, 2026-002, …; the last number is the "Last invoice" row in Settings). Invoices are also saved to Drive › rojr client files › Invoices.
- **Accepting**: the client ticks the box, types their name and selects Accept on the contract page. The inquiry script records the name and time, saves a PDF with an acceptance page to Drive › rojr client files › Contracts, and emails it to the client (with deposit instructions) and to hello@rojr.co. An accepted contract can't be changed or replaced.
- **Mark paid** asks whether to email a receipt ("Deposit received" / "Payment received").
- `Docs.gs` builds the contract and invoice PDFs, and `Emails.gs` holds every email. Both scripts use the same two files, so paste the same copy into each.
- Settings rows: `Gallery months` (3), `e-Transfer email` (hello@rojr.co), `Files folder ID` (filled in automatically), `Last invoice`.

### Updating to phase 3

Inquiry script ("rojr client system", script.google.com):
1. Replace `Code.gs` and `Emails.gs`; add a new script file `Docs` and paste `Docs.gs`; replace `appsscript.json`.
2. Run `setup` once to approve the new Drive permission.
3. **Deploy › Manage deployments › pencil › Version: New version › Deploy** (same URL).

Client manager (Sheet › Extensions › Apps Script):
1. Replace `Code.gs` (from `manager/`), `Index.html` and `appsscript.json`; add script files `Contracts` (`manager/Contracts.gs`), `Emails` (`Emails.gs`) and `Docs` (`Docs.gs`).
2. Run `setup` (adds the contract columns, Settings rows and the Contracts tab; approve sending email and Drive).
3. **Deploy › Manage deployments › pencil › Version: New version › Deploy** (same URL).

## Phase 4: client galleries

- **Make Drive folder** (client page › gallery) creates Drive › rojr client files › Galleries › <client, shoot date> and opens it. Export the edited JPGs from Lightroom into it, plus one ZIP of them (the Google Drive desktop app makes this a normal folder on the Mac). A folder that already exists can be used instead: paste its link.
- **Publish gallery** (`manager/Galleries.gs`) lists the JPG/PNG photos in the order they were taken (capture time from each photo, read through the Drive API that `appsscript.json` turns on; if any photo has no capture time, the whole gallery falls back to file-name order). Lightroom export: Metadata › Include must keep the capture date (anything but "Copyright Only") and the largest ZIP, turns on "anyone with the link can view" for them, and saves the list with a private 20-character code in a new **Galleries** tab. **Preview** opens `www.rojr.co/gallery/?g=<code>` (hearts are off until it's sent). **Refresh photos** picks up files added or removed later.
- **Choose cover** (client page › gallery, once published) picks the photo that opens the gallery and tops the gallery email, before or after sending. It's saved in the Galleries tab's `Cover` column (added by itself). Without one, or if that photo leaves the folder, the first photo is used. Refresh photos keeps the choice.
- **Send gallery** emails the client (cover photo, "View your gallery", expiry), sets **Expires on** to today + `Gallery months` (3), and moves the client to Delivered.
- The gallery page (`src/pages/gallery.astro`) loads photos from Google Drive: web-size previews in the grid and viewer, full size for each Download, and the ZIP for Download all. Hearts post back to the inquiry script and show as favourites on the client page, with a button to copy the file names for a Lightroom search.
- After the expiry date the page says the gallery has closed. The files stay in Drive until you delete or archive them.
- If publishing says link sharing is blocked: admin.google.com › Apps › Google Workspace › Drive and Docs › Sharing settings › allow sharing outside rojr.co.

### Updating to phase 4

Inquiry script: replace `Code.gs` and `Emails.gs`, then **Deploy › Manage deployments › pencil › New version › Deploy**.

Client manager: replace `Code.gs`, `Index.html` and `Emails.gs`; add a script file `Galleries` (`manager/Galleries.gs`). Run `setup` (adds the Galleries tab), then **Deploy › Manage deployments › pencil › New version › Deploy**.

## Client notes (reviews)

- The gallery's header stays at the top of the screen with **Leave a review** and **Download all**. Leave a review opens a **how was it?** pop-up (the review email's link, `#note`, opens it directly; the button goes away once they've left one): tags to tap, one text field and a line above Send saying that sending it means JR can share it on rojr.co with their first name (or email him to keep it private). Keep that line next to the button: it is the consent, recorded as Note OK to share = Yes. If a client later asks to keep theirs private, change that cell to No. One note per gallery. The page shows it only once the Galleries tab has the note columns, and it's switched off in previews.
- A note is saved in the Galleries tab (Client note, Note tags, Note OK to share, Note left on), emailed to hello@rojr.co, and shown in the gallery panel on the client page. The page never shows the note back, since anyone with the link could read it.
- The daily timer emails clients who haven't left one, once, `Note request days` (7) after the gallery was sent. `Note request email` = No turns it off. Galleries sent more than two weeks before that are skipped.
- `Note tags` (Settings tab): the tags clients can tap, separated by commas, up to 12. Edit them any time, no deploy needed; blank hides them. A note can be tags, words or both.

To install: inquiry script: `Code.gs`, `Emails.gs`. Client manager: `Emails.gs`, `Galleries.gs`, `Polish.gs`, `Index.html`; run `setup` (adds the columns and settings). Then deploy a new version of both.

## Phase 5: finishing touches (`manager/Polish.gs`)

- **Every morning at 8** (a timer `setup()` installs), the client manager:
  - emails a **shoot reminder** to each Booked (or Chatted) client whose shoot is tomorrow: when, where, length, balance due, and the `Reminder note` from Settings. Sent once; the date goes in the **Reminder sent** column.
  - emails a **"gallery closes in a week"** reminder (once, logged in Galleries › Closing reminder sent).
  - **closes expired galleries**: turns off link sharing on the photos and moves the folder to Drive › rojr client files › Galleries › Archive, then marks it Expired. Very big galleries may take two mornings.
  - Set `Daily emails` to `No` in Settings to pause the reminder emails.
- **Google Calendar**: each booking with a shoot date gets one event on hello@rojr.co's calendar ("Hold · …" while Chatted), updated when the date, time, length, location or name changes and removed when the booking is Declined or Archived. The event id is in the **Calendar event** column. `Calendar sync` = `No` in Settings turns it off.
- **Email previews** (sidebar › Tools, or the buttons under This week on a phone): every email filled in with a sample client, with **Send a test to hello@rojr.co**.
- **Waitlist** (sidebar › Tools): everyone who joined the minis list, and a "minis are open" email (heading, subject, message, button) with a live preview. Each person gets their own email; **Notified on** in the Waitlist tab records who was sent it, so a second send only goes to new signups unless "Also email people who were already emailed" is ticked. Duplicate and invalid addresses are skipped.

### Updating to phase 5

Client manager: replace `Code.gs`, `Galleries.gs`, `Index.html`, `appsscript.json` and `Emails.gs`; add a script file `Polish` (`manager/Polish.gs`). Run `setup` (adds the new columns and Settings rows, installs the 8 am timer; approve Calendar and timer permissions), then **Deploy › Manage deployments › pencil › New version › Deploy**. The inquiry script doesn't change.

## Custom gallery due date

The gallery panel on a client page has **Custom due date**. Leave it blank and the due date is `Gallery weeks` (4) after the shoot; set it (say, a bigger brand shoot) and that date is used everywhere: the pipeline card, This week, the late warning, and the contract's "delivered by" date (for contracts made after it's set). It's the **Gallery due** column in Clients.

## Project names

Each booking (one row in Clients) can have a **Project** name, set in the client page's shoot panel or when adding a client. When set, it's the gallery title, the Drive gallery folder name, the contract heading and the name on cards and lists; the client's name still shows underneath. A returning client gets a new row (**+ New project for …** on their page copies the name and email), and the shoot panel links their other bookings.

## Changing it later

- Email wording and prices: edit the **Settings** tab in the "rojr clients" Sheet. `{first_name}` and `{session}` fill in automatically. No code change needed.
- Code changes: Claude updates the files here; paste them into the matching Apps Script project (inquiries: the standalone "rojr client system"; client manager: Extensions › Apps Script in the Sheet), then **Deploy › Manage deployments › Edit (pencil) › Version: New version › Deploy**. The web app URL stays the same.
- If the script is ever unreachable, the Book page falls back to opening the visitor's email app, so no inquiry is lost.

## Mini sessions

Set up and run from the client manager's **Waitlist** page:

- **Mini sessions panel**: the on/off switch, and the day's settings (event name, date, location, first and last session, length, break, max people, how long before booking closes, price, what's included, deposit, hours to pay, the terms shown when booking, notes for the confirmation and reminder, and optional waitlist-only booking until a date). Saved in the Sheet's **Minis** tab.
- **Speed**: the inquiry script remembers the Book page's view for 20 seconds (a new booking clears it), the page starts the check as it loads, and a returning visitor sees the last state at once while the live one loads. So switching minis on or off can take up to 20 seconds to show.
- **Off**: the mini sessions card on the Book page is the waitlist, as before. **On**: the card shows the price and day with **Pick a time**, and the Book page shows the open times and a booking form. Times are made from the settings, minus anything booked or busy on hello@rojr.co's calendar.
- **Booking**: holds the time on the calendar ("Mini: Name (unpaid)"), adds a row to **Mini bookings** marked Held, emails the client the e-Transfer details (the `e-Transfer email` setting) and emails JR.
- **Mini bookings panel**: **Mark paid** (when the deposit, or the full price with no deposit, arrives) sends the confirmation and adds them to the pipeline as **Booked**: session "Mini session", the mini price as the total, the deposit marked paid, the balance under money to collect, the mini's calendar event reused, and no contract box. The regular day-before shoot reminder covers them. **Cancel** frees the time and marks their client row Declined (let the client know yourself). The deposit is always described as non-refundable on the Book page, in the checkbox they agree to, and in the emails.
- **Hourly timer** (`minisHourly`, installed on the first save): releases holds that weren't paid in time (and emails the client), and sends paid clients a reminder 2 days before.
- **Waitlist first**: set "Waitlist-only until". The "minis are open" email then links to the Book page with a private access code; everyone else sees when booking opens.

Files: `Minis.gs` goes in **both** scripts (like `Emails.gs`); `manager/MinisAdmin.gs` in the client manager only. The inquiry script answers `doGet ?minis=1` and `doPost kind=minibook`.
