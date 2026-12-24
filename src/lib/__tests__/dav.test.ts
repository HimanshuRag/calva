import { describe, expect, it } from 'vitest';
import { parseMultistatusXml } from '../dav';

describe('CalDAV / CardDAV WebDAV XML parser', () => {
  it('extracts calendar and addressbook collections from 207 Multi-Status XML', () => {
    const xml = `<?xml version="1.0" encoding="utf-8"?>
      <D:multistatus xmlns:D="DAV:" xmlns:C="urn:ietf:params:xml:ns:caldav" xmlns:CARD="urn:ietf:params:xml:ns:carddav" xmlns:IC="http://apple.com/ns/ical/">
        <D:response>
          <D:href>/radicale/user/personal/</D:href>
          <D:propstat>
            <D:prop>
              <D:resourcetype><D:collection/><C:calendar/></D:resourcetype>
              <D:displayname>Personal</D:displayname>
              <IC:calendar-color>#4f46e5ff</IC:calendar-color>
            </D:prop>
          </D:propstat>
        </D:response>
        <D:response>
          <D:href>/radicale/user/contacts/</D:href>
          <D:propstat>
            <D:prop>
              <D:resourcetype><D:collection/><CARD:addressbook/></D:resourcetype>
              <D:displayname>Contacts</D:displayname>
            </D:prop>
          </D:propstat>
        </D:response>
      </D:multistatus>`;

    const items = parseMultistatusXml(xml, 'https://dav.example.com/radicale/user/');
    expect(items).toHaveLength(2);
    expect(items[0].href).toBe('https://dav.example.com/radicale/user/personal/');
    expect(items[0].displayName).toBe('Personal');
    expect(items[0].color).toBe('#4f46e5ff');
    expect(items[0].resourceTypes).toContain('calendar');

    expect(items[1].href).toBe('https://dav.example.com/radicale/user/contacts/');
    expect(items[1].resourceTypes).toContain('addressbook');
  });
});
