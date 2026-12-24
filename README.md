# Calva

**A modern, lightweight, self-hosted CalDAV & CardDAV web client for Calendar and Contacts.**

Calva gives you a fast, polished, Google Calendar–caliber experience on top of lightweight self-hosted backends like **Radicale**, **Baïkal**, **SabreDAV**, **Cyrus**, or **Nextcloud**—without the bloat.

---

## Features

- **4 Calendar Views**: Month, Week, Day, and Agenda views with clean typography and responsive mobile layout.
- **Drag-and-Drop & Resize**: Drag events across days or 15-minute time slots; drag the bottom edge of any timed event to resize its duration.
- **Full Recurring Events (RFC 5545 `RRULE`)**: Daily, Weekly (with weekday picker), Monthly, Yearly, custom intervals, end count/date, and `EXDATE` single-occurrence vs. series editing/deleting.
- **Multi-Calendar Support**: Toggle individual calendars, custom colors, create new calendars, and mini-month sidebar navigation.
- **Clean Contacts Manager (CardDAV / vCard)**: Searchable alphabetical list, group/category filters, favorites, one-click copy for emails/phones, create/edit/delete, and `.vcf` import/export.
- **CalDAV & CardDAV Sync + Built-in Proxy**: Includes a zero-dependency Node.js proxy (`/api/proxy`) so browsers can talk to any CalDAV/CardDAV server without CORS headaches.
- **Local / Offline-First PWA**: Works out-of-the-box in local mode with realistic demo data, persists state offline, and installs as a Progressive Web App.
- **Themes & Dark Mode**: Light, Dark, and System themes plus 5 accent color presets.
- **One-Command Docker Deploy**: Multi-stage Alpine container (~100 MB) with built-in `/api/health` check.

---

## Quick Start (Docker)

```bash
docker compose up -d --build
```

Open **http://localhost:8080** in your browser.

To pair with **Radicale**, uncomment the `radicale` service in `docker-compose.yml`, start both containers, and connect to `http://radicale:5232/` in Calva's **Settings & Sync** modal.

---

## Local Development

**Prerequisites:** Node.js 20+ and npm.

```bash
npm install
npm run dev
```

For full-stack local testing (with the CalDAV/CardDAV proxy enabled):

```bash
npm run build
npm start
```

---

## Testing & Verification

```bash
npm run typecheck
npm test
npm run build
```

---

## Architecture

```text
calva/
├── src/
│   ├── components/
│   │   ├── calendar/    # MonthView, TimeGridView (Week/Day), AgendaView, EventModal
│   │   ├── contacts/    # ContactsView + ContactFormModal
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
