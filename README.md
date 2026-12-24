# Calva

**A modern, lightweight, self-hosted CalDAV & CardDAV web client for Calendar and Contacts.**

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-emerald.svg)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg)](./Dockerfile)

---

## What's new in the reliability beta

| Area | Upgrade |
| --- | --- |
| Calendar | Named time zones follow daylight saving. A moved recurrence keeps its UID and saves in one request. Ordinal weekdays, BYMONTH and BYSETPOS support patterns such as the last weekday of each month. |
| Data preservation | Renaming records retains unedited properties such as guests, reminders and contact photo references. Import previews skip likely duplicates. |
| Offline edits | Saves and deletes queue separately by server and username. Repeated edits replace the same pending draft. A version conflict stops replay. |
| Accounts | Save shortcuts for multiple servers and usernames. One account is active at a time. Passwords stay in memory and legacy stored passwords are cleared on startup. |
| Everyday use | Calendar shortcuts, a duplicate contact filter, delete confirmations and storage warnings. |
| Hosting | Optional origin restrictions, same-origin discovery checks, request timeouts and disabled proxy redirects. |

### Verification

The production build and 28 automated tests passed locally. Chromium tests at 1440 × 900, 390 × 844 and 360 × 800 covered creating an event, reloading, searching contacts and opening settings. A separate test staged an offline appointment against a cached test profile and verified it after reload. The small screens were emulated. DAV write and conflict tests use simulated responses.

The [CI workflow](.github/workflows/check.yml) is configured for pushes and pull requests. Live Radicale and Baïkal interoperability, physical phones, the Docker image and an independent security review remain unverified.

### Working offline and switching accounts

1. Connect in **Settings & Sync** using the final server URL. After reloading, reconnect with your app password.
2. When the browser reports offline or credentials are absent, edits are staged in this browser. Keep browser storage intact. A failure during an online request can still require manual retry.
3. Coming back online with an active session triggers replay. Manual sync or reconnect also retries. If a conflict stops replay, open **Review pending changes**, export the draft before discarding it, sync the latest server copy and reapply the desired fields. JSON exports are for reference.
4. To switch accounts, select a saved shortcut and enter its password. Forgetting shortcuts does not erase pending work. Use a separate browser profile on shared devices.

### Deployment

Set **DAV_ORIGINS** to a comma-separated list of exact server origins, for example **https://dav.example.org,http://radicale:5232**. Leaving it empty permits arbitrary HTTP(S) origins. Restrict access to the entire service with an authenticated reverse proxy and run it on a trusted network.

## Why We Built Calva

People who want to leave Google Calendar and Google Contacts for a self-hosted setup usually hit the same wall:

- **Full suites like Nextcloud** are heavy if you only want calendars and contacts.
- **Lightweight CalDAV/CardDAV backends** like **Radicale** and **Baïkal** are fast, reliable, and easy to run—but they lack a polished, modern web UI for daily use.
- **Existing standalone web frontends** often feel dated, miss mobile responsiveness, or struggle with drag-and-drop scheduling and recurring events (`RRULE`).

**Calva** solves this by focusing exclusively on an **excellent Calendar & Contacts UX**—a fast, responsive, offline-capable PWA with a tiny zero-dependency Node.js proxy for connecting to CalDAV/CardDAV servers.

---

## What Calva Gives You

### Calendar
- **4 Views**: Month, Week, Day, and Agenda views with clean typography and mobile-first responsiveness.
- **Drag-and-Drop & Resize**: Drag events across days or 15-minute time slots; drag the bottom edge of any timed event to resize its duration.
- **Full Recurring Events (RFC 5545 `RRULE`)**: Daily, Weekly (with weekday selector), Monthly, Yearly, custom intervals, end count/date, and `EXDATE` single-occurrence vs. series editing/deleting.
- **Multi-Calendar Support**: Toggle individual calendars, pick custom colors, create new calendars, and jump dates with the mini-month sidebar.

### Contacts
- **Clean CardDAV / vCard Experience**: Searchable alphabetical contact list, group/category filters, and favorites.
- **Quick Actions**: One-click copy for emails and phone numbers, create/edit/delete contacts, and `.vcf` import/export.

### Self-Hosting & UX
- **Built-in CORS & Auth Proxy**: Zero-dependency Node.js server (`/api/proxy`) handles `PROPFIND`, `REPORT`, `MKCALENDAR`, `PUT`, and `DELETE` requests so browsers can talk to any DAV server without CORS configuration headaches.
- **Works Out of the Box**: Starts in **Local / Offline PWA** mode with realistic demo data—connect your CalDAV/CardDAV server anytime from **Settings & Sync**.
- **Themes & Dark Mode**: Light, Dark, and System themes plus 5 accent color presets.
- **One-Command Docker Deploy**: Multi-stage Alpine container with built-in `/api/health` endpoint.

---

## Beta testing

Try local mode or a disposable address book and calendar first. Back up the original resources before connecting personal data. The automated suite uses fixtures and simulated DAV responses. The server list below is a test plan.

### Everyday controls

Use **C** to create an event, **T** for today, **M**, **W**, **D** or **A** to switch views, and **/** to focus the desktop event filter. Shortcuts pause while typing.

In Contacts, choose **Possible duplicates** to review shared identifiers, phone numbers or email addresses. Shared family numbers can produce false matches. Import previews skip likely matches without merging or deleting existing contacts. Calendar imports skip known UIDs. Imports write one resource at a time and can partially complete.

### Data and sync

- Passwords stay in the current application session. Reconnect after reloading. Cached events, contacts, raw records, account name and server URL remain in browser storage. Use a trusted browser profile.
- Local mode works without a DAV server. Queued edits require a connection and active credentials to reach the server. If a version changed, sync and review before reapplying edits. A server that omits ETags may require a refresh or prevent edits.
- Imported IANA time zones use the browser time-zone database. VTIMEZONE aliases with a recognized X-LIC-LOCATION are supported. Arbitrary custom transition definitions and some recurrence rules remain unsupported. Do not rely on unsupported series for scheduling.
- Renaming a meeting preserves unedited properties such as attendees and alarms. A single occurrence is stored in its parent resource. Calva does not send meeting invitations.
- Keep the service behind authenticated access on a trusted network. The bundled proxy is not designed for anonymous public hosting.

See [the verification checklist](CONTRIBUTING.md) for release tests.

## Compatible Backends

| Server | Protocol | Status |
| :--- | :--- | :--- |
| **Radicale** | CalDAV + CardDAV | Awaiting live verification |
| **Baïkal** | CalDAV + CardDAV | Awaiting live verification |
| **SabreDAV** | CalDAV + CardDAV | Awaiting live verification |
| **Nextcloud** | CalDAV + CardDAV | Awaiting live verification |
| **Cyrus IMAP** | CalDAV + CardDAV | Awaiting live verification |
| **Local / Offline Mode** | Browser Storage + PWA | Built-in |

---

## Quick Start (Docker)

```bash
git clone https://github.com/HimanshuRag/calva.git
cd calva
docker compose up -d --build
```

Open **http://localhost:8080** in your browser.

> **Tip:** To run a complete self-hosted stack in one command, uncomment the `radicale` service in [`docker-compose.yml`](./docker-compose.yml), run `docker compose up -d`, and connect to `http://radicale:5232/` inside Calva's **Settings & Sync** modal.

---

## Local Development

**Prerequisites:** Node.js 20+ and npm.

```bash
npm install
npm run dev
```

To run the production build with the built-in CalDAV/CardDAV proxy:

```bash
npm run build
npm start
```

---

## Testing & Verification

```bash
npm run typecheck   # TypeScript strict check
npm test            # Vitest unit & UI integration tests
npm run build       # Production bundle
```

---

## Project Structure

```text
calva/
├── src/
│   ├── components/
│   │   ├── calendar/    # MonthView, TimeGridView (Week/Day), AgendaView, EventModal
│   │   ├── contacts/    # ContactsView & ContactFormModal
│   │   ├── layout/      # Responsive Sidebar & Mini-Month picker
│   │   └── settings/    # CalDAV/CardDAV connection, Theme & .ics Import/Export
│   ├── context/         # AppProvider (offline persistence, sync, theme, CRUD)
│   └── lib/
│       ├── ics.ts       # RFC 5545 iCalendar parser/serializer & RRULE expander
│       ├── vcard.ts     # vCard 3.0/4.0 (.vcf) parser/serializer
│       └── dav.ts       # CalDAV/CardDAV PROPFIND/REPORT/PUT/DELETE client
├── server/
│   └── index.js         # Zero-dependency Node.js static server & /api/proxy
├── public/              # PWA manifest, SVG icon, Service Worker
├── Dockerfile
└── docker-compose.yml
```

---

## License

MIT — see [LICENSE](./LICENSE).
