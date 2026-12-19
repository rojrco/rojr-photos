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

## Changing it later

- Email wording: edit the **Settings** tab in the "rojr clients" Sheet. `{first_name}` and `{session}` fill in automatically. No code change needed.
- Code changes: Claude updates the files here; paste them into the Apps Script editor, then **Deploy › Manage deployments › Edit (pencil) › Version: New version › Deploy**. The web app URL stays the same.
- If the script is ever unreachable, the Book page falls back to opening the visitor's email app, so no inquiry is lost.
