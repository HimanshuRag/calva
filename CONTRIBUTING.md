# Testing Calva

Use Node 22 and run npm ci, npm run typecheck, npm test and npm run build. Include a failing fixture for each parsing or sync bug. Use synthetic data and omit credentials from issues.

## Before claiming backend support

1. Start a disposable Radicale or Baïkal instance. Record server version, browser, time zone and collection URLs with personal details removed.
2. Create a weekly 09:00 London meeting crossing both clock changes. Inspect it in India time. Move one occurrence and verify it in a second client. Delete the moved instance and verify the series survives.
3. Rename a meeting with attendees and a reminder, then compare downloaded ICS fields. Edit a vCard with a photo, multiple phones and custom fields. Compare the original and final files.
4. Edit the same record in two clients. Confirm the older version cannot overwrite the newer one. Disconnect during sync and confirm the previous snapshot remains visible.
5. Reload to verify reconnection. Confirm a local calendar survives switching to DAV and back. Test an empty collection and an account without contacts.
6. Check mobile layout, keyboard navigation, offline reload and installation. Run the Docker health check. Record actual results in the compatibility table.

## Browser checks

After the production build, install Playwright in an isolated Python environment with python -m pip install playwright and python -m playwright install chromium. Run python tests/browser.py from the project root. It starts a temporary loopback server on port 18088 and uses disposable browser contexts.

## Next engineering work

Prioritize live backend testing, conflict comparison, multi-account overlays, custom zone transitions and browser testing on physical devices.
