import type { AddressBook, CalendarEvent, CalendarSource, Contact, DavConnectionConfig } from '../types';
import { parseIcsEvents, serializeEventToIcs } from './ics';
import { parseVCards, serializeContactToVCard } from './vcard';

interface ProxyRequestOptions {
  method: string;
  targetUrl: string;
  username: string;
  password: string;
  headers?: Record<string, string>;
  body?: string;
}

interface ProxyResponse {
  status: number;
  headers: Record<string, string>;
  body: string;
}

async function davRequest(opts: ProxyRequestOptions): Promise<ProxyResponse> {
  if (!opts.password) throw new Error('Reconnect in Settings & Sync before editing server data.');
  const res = await fetch('/api/proxy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(opts),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Proxy error (${res.status}): ${errText}`);
  }

  const response:ProxyResponse = await res.json();
  if(response.status===412) throw new Error('Server version changed. Sync and review before retrying.');
  return response;
}

function resolveHref(baseUrl: string, href: string): string {
  const resolved=new URL(href,baseUrl);
  if(resolved.origin!==new URL(baseUrl).origin || resolved.username || resolved.password)
    throw new Error('DAV discovery returned a different origin. Connect directly to the final server.');
  return resolved.toString();
}

function getElementsByLocalName(parent: Element | Document, localName: string): Element[] {
  const all = parent.getElementsByTagName('*');
  const matches: Element[] = [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.localName === localName || el.tagName.split(':').pop() === localName) {
      matches.push(el);
    }
  }
  return matches;
}

function getFirstTextByLocalName(parent: Element, localName: string): string | undefined {
  const els = getElementsByLocalName(parent, localName);
  return els[0]?.textContent?.trim() || undefined;
}

export interface MultistatusItem {
  href: string;
  displayName?: string;
  color?: string;
  ctag?: string;
  etag?: string;
  calendarData?: string;
  addressData?: string;
  resourceTypes: string[];
  principalHref?: string;
  calendarHomeHref?: string;
  addressBookHomeHref?: string;
}

/** Parse a WebDAV 207 Multi-Status XML response into structured items. */
export function parseMultistatusXml(xmlText: string, baseUrl: string): MultistatusItem[] {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, 'application/xml');
  if(doc.querySelector('parsererror') || doc.documentElement.localName!=='multistatus')
    throw new Error('Invalid DAV response. Previous data retained.');
  const responses = getElementsByLocalName(doc, 'response');

  return responses.map((resp) => {
    const rawHref = getFirstTextByLocalName(resp, 'href') || '';
    const href = resolveHref(baseUrl, rawHref);

    const resTypeEl = getElementsByLocalName(resp, 'resourcetype')[0];
    const resourceTypes: string[] = [];
    if (resTypeEl) {
      for (let i = 0; i < resTypeEl.children.length; i++) {
        const child = resTypeEl.children[i];
        resourceTypes.push(child.localName || child.tagName.split(':').pop() || '');
      }
    }

    const principalEl = getElementsByLocalName(resp, 'current-user-principal')[0];
    const principalHref = principalEl
      ? getFirstTextByLocalName(principalEl, 'href')
      : undefined;

    const calHomeEl = getElementsByLocalName(resp, 'calendar-home-set')[0];
    const calendarHomeHref = calHomeEl
      ? getFirstTextByLocalName(calHomeEl, 'href')
      : undefined;

    const addrHomeEl = getElementsByLocalName(resp, 'addressbook-home-set')[0];
    const addressBookHomeHref = addrHomeEl
      ? getFirstTextByLocalName(addrHomeEl, 'href')
      : undefined;

    return {
      href,
      displayName: getFirstTextByLocalName(resp, 'displayname'),
      color: getFirstTextByLocalName(resp, 'calendar-color'),
      ctag: getFirstTextByLocalName(resp, 'getctag'),
      etag: getFirstTextByLocalName(resp, 'getetag')?.replace(/^"|"$/g, ''),
      calendarData: getFirstTextByLocalName(resp, 'calendar-data'),
      addressData: getFirstTextByLocalName(resp, 'address-data'),
      resourceTypes,
      principalHref: principalHref ? resolveHref(baseUrl, principalHref) : undefined,
      calendarHomeHref: calendarHomeHref ? resolveHref(baseUrl, calendarHomeHref) : undefined,
      addressBookHomeHref: addressBookHomeHref ? resolveHref(baseUrl, addressBookHomeHref) : undefined,
    };
  });
}

const PRINCIPAL_PROPFIND = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:">
  <d:prop>
    <d:current-user-principal />
  </d:prop>
</d:propfind>`;

const HOME_SET_PROPFIND = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:card="urn:ietf:params:xml:ns:carddav">
  <d:prop>
    <c:calendar-home-set />
    <card:addressbook-home-set />
  </d:prop>
</d:propfind>`;

const COLLECTIONS_PROPFIND = `<?xml version="1.0" encoding="utf-8"?>
<d:propfind xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav" xmlns:cs="http://calendarserver.org/ns/" xmlns:ic="http://apple.com/ns/ical/">
  <d:prop>
    <d:resourcetype />
    <d:displayname />
    <ic:calendar-color />
    <cs:getctag />
  </d:prop>
</d:propfind>`;

/** Discover CalDAV & CardDAV home-set URLs from a base server URL. */
export async function discoverDavEndpoints(
  config: DavConnectionConfig
): Promise<{ caldavHomeUrl?: string; carddavHomeUrl?: string }> {
  const baseUrl = config.serverUrl.replace(/\/+$/, '');
  const { username, password } = config;

  // 1. Try current-user-principal on baseUrl (or .well-known/caldav)
  let principalUrl = baseUrl;
  const res1 = await davRequest({
    method: 'PROPFIND',
    targetUrl: baseUrl,
    username,
    password,
    headers: { Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' },
    body: PRINCIPAL_PROPFIND,
  });

  if (res1.status === 401) {
    throw new Error('Authentication failed (401). Check your username and password.');
  }

  if (res1.status >= 200 && res1.status < 300) {
    const items = parseMultistatusXml(res1.body, baseUrl);
    if (items[0]?.principalHref) {
      principalUrl = items[0].principalHref;
    }
  }

  // 2. Fetch calendar-home-set & addressbook-home-set from principalUrl
  const res2 = await davRequest({
    method: 'PROPFIND',
    targetUrl: principalUrl,
    username,
    password,
    headers: { Depth: '0', 'Content-Type': 'application/xml; charset=utf-8' },
    body: HOME_SET_PROPFIND,
  });

  if (res2.status >= 200 && res2.status < 300) {
    const items = parseMultistatusXml(res2.body, principalUrl);
    return {
      caldavHomeUrl: items[0]?.calendarHomeHref || baseUrl,
      carddavHomeUrl: items[0]?.addressBookHomeHref || baseUrl,
    };
  }

  return { caldavHomeUrl: baseUrl, carddavHomeUrl: baseUrl };
}

const DEFAULT_CAL_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

/** Fetch calendars and address books from discovered home URLs. */
export async function fetchDavCollections(
  config: DavConnectionConfig
): Promise<{ calendars: CalendarSource[]; addressBooks: AddressBook[] }> {
  const calHome = config.caldavHomeUrl || config.serverUrl;
  const cardHome = config.carddavHomeUrl || config.serverUrl;

  const calRes = await davRequest({
    method: 'PROPFIND',
    targetUrl: calHome,
    username: config.username,
    password: config.password,
    headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
    body: COLLECTIONS_PROPFIND,
  });

  if(calRes.status<200 || calRes.status>=300) throw new Error('Calendar discovery failed.');
  const calItems = calRes.status >= 200 && calRes.status < 300 ? parseMultistatusXml(calRes.body, calHome) : [];
  const calendars: CalendarSource[] = [];
  const addressBooks: AddressBook[] = [];

  calItems.forEach((item, idx) => {
    if (item.resourceTypes.includes('calendar')) {
      const normalizedColor = item.color ? item.color.slice(0, 7) : DEFAULT_CAL_COLORS[idx % DEFAULT_CAL_COLORS.length];
      calendars.push({
        id: item.href,
        name: item.displayName || 'Calendar',
        color: normalizedColor,
        visible: true,
        url: item.href,
        ctag: item.ctag,
      });
    }
    if (item.resourceTypes.includes('addressbook')) {
      addressBooks.push({
        id: item.href,
        name: item.displayName || 'Contacts',
        url: item.href,
      });
    }
  });

  if (cardHome && cardHome !== calHome) {
    const cardRes = await davRequest({
      method: 'PROPFIND',
      targetUrl: cardHome,
      username: config.username,
      password: config.password,
      headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
      body: COLLECTIONS_PROPFIND,
    });
    if(cardRes.status<200 || cardRes.status>=300) throw new Error('Contact discovery failed.');
    const cardItems =
      cardRes.status >= 200 && cardRes.status < 300 ? parseMultistatusXml(cardRes.body, cardHome) : [];
    for (const item of cardItems) {
      if (item.resourceTypes.includes('addressbook') && !addressBooks.some((a) => a.id === item.href)) {
        addressBooks.push({
          id: item.href,
          name: item.displayName || 'Contacts',
          url: item.href,
        });
      }
    }
  }

  return { calendars, addressBooks };
}

/** Fetch all VEVENTs from a CalDAV calendar collection. */
export async function fetchDavEvents(
  config: DavConnectionConfig,
  calendar: CalendarSource
): Promise<CalendarEvent[]> {
  if (!calendar.url) return [];
  const reportBody = `<?xml version="1.0" encoding="utf-8"?>
<c:calendar-query xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:caldav">
  <d:prop>
    <d:getetag />
    <c:calendar-data />
  </d:prop>
  <c:filter>
    <c:comp-filter name="VCALENDAR">
      <c:comp-filter name="VEVENT" />
    </c:comp-filter>
  </c:filter>
</c:calendar-query>`;

  const res = await davRequest({
    method: 'REPORT',
    targetUrl: calendar.url,
    username: config.username,
    password: config.password,
    headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
    body: reportBody,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to fetch events (${res.status})`);
  }

  const items = parseMultistatusXml(res.body, calendar.url);
  const events: CalendarEvent[] = [];
  for (const item of items) {
    if (item.calendarData) {
      events.push(...parseIcsEvents(item.calendarData, calendar.id, item.href, item.etag));
    }
  }
  return events;
}

/** Create or update an event on a CalDAV server. */
export async function saveDavEvent(
  config: DavConnectionConfig,
  calendar: CalendarSource,
  event: CalendarEvent
): Promise<CalendarEvent> {
  if (!calendar.url) return event;
  const targetUrl = event.url || `${calendar.url.replace(/\/+$/, '')}/${encodeURIComponent(event.id)}.ics`;
  const icsBody = serializeEventToIcs(event);

  const headers: Record<string, string> = {
    'Content-Type': 'text/calendar; charset=utf-8',
  };
  if (event.url && !event.etag) throw new Error('Missing version. Sync before updating.');
  if (!event.url) headers['If-None-Match']='*';
  if (event.etag) {
    headers['If-Match'] = `"${event.etag}"`;
  }

  const res = await davRequest({
    method: 'PUT',
    targetUrl,
    username: config.username,
    password: config.password,
    headers,
    body: icsBody,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to save event (${res.status})`);
  }

  const newEtag = res.headers['etag']?.replace(/^"|"$/g, '');
  return { ...event, rawIcs: icsBody, url: targetUrl, etag: newEtag };
}

/** Delete an event or contact from a CalDAV/CardDAV server. */
export async function deleteDavResource(
  config: DavConnectionConfig,
  resourceUrl: string,
  etag?: string
): Promise<void> {
  const headers: Record<string, string> = {};
  if (!etag) throw new Error('Missing version. Sync before deleting.');
  if (etag) {
    headers['If-Match'] = `"${etag}"`;
  }
  const res = await davRequest({
    method: 'DELETE',
    targetUrl: resourceUrl,
    username: config.username,
    password: config.password,
    headers,
  });
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to delete resource (${res.status})`);
  }
}

/** Fetch all contacts from a CardDAV address book. */
export async function fetchDavContacts(
  config: DavConnectionConfig,
  addressBook: AddressBook
): Promise<Contact[]> {
  if (!addressBook.url) return [];
  const reportBody = `<?xml version="1.0" encoding="utf-8"?>
<card:addressbook-query xmlns:d="DAV:" xmlns:card="urn:ietf:params:xml:ns:carddav">
  <d:prop>
    <d:getetag />
    <card:address-data />
  </d:prop>
</card:addressbook-query>`;

  const res = await davRequest({
    method: 'REPORT',
    targetUrl: addressBook.url,
    username: config.username,
    password: config.password,
    headers: { Depth: '1', 'Content-Type': 'application/xml; charset=utf-8' },
    body: reportBody,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to fetch contacts (${res.status})`);
  }

  const items = parseMultistatusXml(res.body, addressBook.url);
  const contacts: Contact[] = [];
  for (const item of items) {
    if (item.addressData) {
      const cards=parseVCards(item.addressData,addressBook.id,item.href,item.etag);
      if(cards.length!==1) throw new Error('Expected one contact per server resource.');
      contacts.push(cards[0]);
    }
  }
  return contacts;
}

/** Create or update a contact on a CardDAV server. */
export async function saveDavContact(
  config: DavConnectionConfig,
  addressBook: AddressBook,
  contact: Contact
): Promise<Contact> {
  if (!addressBook.url) return contact;
  const targetUrl =
    contact.url || `${addressBook.url.replace(/\/+$/, '')}/${encodeURIComponent(contact.id)}.vcf`;
  const vcfBody = serializeContactToVCard(contact);

  const headers: Record<string, string> = {
    'Content-Type': 'text/vcard; charset=utf-8',
  };
  if (contact.url && !contact.etag) throw new Error('Missing version. Sync before updating.');
  if (!contact.url) headers['If-None-Match']='*';
  if (contact.etag) {
    headers['If-Match'] = `"${contact.etag}"`;
  }

  const res = await davRequest({
    method: 'PUT',
    targetUrl,
    username: config.username,
    password: config.password,
    headers,
    body: vcfBody,
  });

  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Failed to save contact (${res.status})`);
  }

  const newEtag = res.headers['etag']?.replace(/^"|"$/g, '');
  return { ...contact, rawVCard: vcfBody, url: targetUrl, etag: newEtag };
}
