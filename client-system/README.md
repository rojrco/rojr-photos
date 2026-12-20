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

## Changing it later

- Email wording and prices: edit the **Settings** tab in the "rojr clients" Sheet. `{first_name}` and `{session}` fill in automatically. No code change needed.
- Code changes: Claude updates the files here; paste them into the matching Apps Script project (inquiries: the standalone "rojr client system"; client manager: Extensions › Apps Script in the Sheet), then **Deploy › Manage deployments › Edit (pencil) › Version: New version › Deploy**. The web app URL stays the same.
- If the script is ever unreachable, the Book page falls back to opening the visitor's email app, so no inquiry is lost.
