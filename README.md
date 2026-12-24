# Calva

**A modern, lightweight, self-hosted CalDAV & CardDAV web client for Calendar and Contacts.**

[![License: MIT](https://img.shields.io/badge/License-MIT-indigo.svg)](./LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-20%2B-emerald.svg)](https://nodejs.org/)
[![Docker](https://img.shields.io/badge/Docker-Ready-blue.svg)](./Dockerfile)

---

## Why We Built Calva

People who want to leave Google Calendar and Google Contacts for a self-hosted setup usually hit the same wall:

- **Full suites like Nextcloud** are heavy if you only want calendars and contacts.
- **Lightweight CalDAV/CardDAV backends** like **Radicale** and **Baïkal** are fast, reliable, and easy to run—but they lack a polished, modern web UI for daily use.
- **Existing standalone web frontends** often feel dated, miss mobile responsiveness, or struggle with drag-and-drop scheduling and recurring events (`RRULE`).

**Calva** solves this by focusing exclusively on an **excellent Calendar & Contacts UX**—a fast, responsive, offline-capable PWA with a tiny zero-dependency Node.js proxy so it connects cleanly to any standard CalDAV/CardDAV server.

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

## Compatible Backends

| Server | Protocol | Status |
| :--- | :--- | :--- |
| **Radicale** | CalDAV + CardDAV | Supported |
| **Baïkal** | CalDAV + CardDAV | Supported |
| **SabreDAV** | CalDAV + CardDAV | Supported |
| **Nextcloud** | CalDAV + CardDAV | Supported |
| **Cyrus IMAP** | CalDAV + CardDAV | Supported |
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
