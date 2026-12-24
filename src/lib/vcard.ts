import {patchRecord,wire} from './preserve';
import type { Contact, ContactEmail, ContactPhone } from '../types';
import { unfoldIcs, escapeIcsText, unescapeIcsText } from './ics';

function mapEmailType(params: Record<string, string>): ContactEmail['type'] {
  const t = (params.TYPE || '').toLowerCase();
  if (t.includes('work')) return 'work';
  if (t.includes('home')) return 'home';
  return 'other';
}

function mapPhoneType(params: Record<string, string>): ContactPhone['type'] {
  const t = (params.TYPE || '').toLowerCase();
  if (t.includes('cell') || t.includes('mobile')) return 'mobile';
  if (t.includes('work')) return 'work';
  if (t.includes('home')) return 'home';
  return 'other';
}

/** Parse one or more VCARD blocks from a .vcf string. */
export function parseVCards(
  rawVcf: string,
  addressBookId: string,
  url?: string,
  etag?: string
): Contact[] {
  const lines = unfoldIcs(rawVcf);
  const contacts: Contact[] = [];
  let inCard = false;
  let record:string[]=[];
  let current: Contact | null = null;

  for (const line of lines) {
    record.push(line);
    if (line.toUpperCase() === 'BEGIN:VCARD') {
      inCard = true;
      record=[line];
      current = {
        id: crypto.randomUUID(),
        addressBookId,
        fullName: '',
        emails: [],
        phones: [],
        groups: [],
        url,
        etag,
      };
      continue;
    }

    if (line.toUpperCase() === 'END:VCARD') {
      if (inCard && current) {
        if (!current.fullName) {
          current.fullName = [current.firstName, current.lastName].filter(Boolean).join(' ') || 'Unnamed Contact';
        }
        current.rawVCard=record.join("\r\n");
        contacts.push(current);
      }
      inCard = false;
      current = null;
      continue;
    }

    if (!inCard || !current) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const [propRaw, ...paramParts] = left.split(';');
    const propName = propRaw.replace(/^item\d+\./i, '').toUpperCase();
    const params: Record<string, string> = {};
    for (const p of paramParts) {
      const [pk, pv] = p.split('=');
      if (pk && pv) {
        params[pk.toUpperCase()] = params[pk.toUpperCase()]
          ? `${params[pk.toUpperCase()]},${pv}`
          : pv;
      } else if (pk && !pv) {
        params.TYPE = params.TYPE ? `${params.TYPE},${pk}` : pk;
      }
    }

    switch (propName) {
      case 'UID':
        current.id = value.trim();
        break;
      case 'FN':
        current.fullName = unescapeIcsText(value.trim());
        break;
      case 'N': {
        const [last, first] = value.split(';');
        if (first) current.firstName = unescapeIcsText(first.trim());
        if (last) current.lastName = unescapeIcsText(last.trim());
        break;
      }
      case 'ORG':
        current.organization = unescapeIcsText(value.split(';')[0].trim());
        break;
      case 'TITLE':
        current.title = unescapeIcsText(value.trim());
        break;
      case 'EMAIL':
        if (value.trim()) {
          current.emails.push({ type: mapEmailType(params), value: value.trim() });
        }
        break;
      case 'TEL':
        if (value.trim()) {
          current.phones.push({ type: mapPhoneType(params), value: value.trim() });
        }
        break;
      case 'ADR': {
        const parts = value
          .split(';')
          .map((p) => unescapeIcsText(p.trim()))
          .filter(Boolean);
        if (parts.length > 0) current.address = parts.join(', ');
        break;
      }
      case 'BDAY':
        current.birthday = value.trim().replace(/^(\d{4})(\d{2})(\d{2})$/, '$1-$2-$3');
        break;
      case 'URL':
        current.website = value.trim();
        break;
      case 'NOTE':
        current.notes = unescapeIcsText(value);
        break;
      case 'CATEGORIES':
        current.groups = value
          .split(',')
          .map((g) => unescapeIcsText(g.trim()))
          .filter(Boolean);
        break;
    }
  }

  return contacts;
}

/** Serialize a Contact into a clean vCard 3.0 string. */
export function serializeContactToVCard(contact: Contact): string {
  const lines = [
    'BEGIN:VCARD',
    'VERSION:3.0',
    `UID:${contact.id}`,
    `FN:${escapeIcsText(contact.fullName || 'Unnamed Contact')}`,
    `N:${escapeIcsText(contact.lastName || '')};${escapeIcsText(contact.firstName || contact.fullName || '')};;;`,
  ];

  if (contact.organization) {
    lines.push(`ORG:${escapeIcsText(contact.organization)}`);
  }
  if (contact.title) {
    lines.push(`TITLE:${escapeIcsText(contact.title)}`);
  }
  for (const email of contact.emails) {
    if (email.value.trim()) {
      lines.push(`EMAIL;TYPE=INTERNET,${email.type.toUpperCase()}:${email.value.trim()}`);
    }
  }
  for (const phone of contact.phones) {
    if (phone.value.trim()) {
      const t = phone.type === 'mobile' ? 'CELL' : phone.type.toUpperCase();
      lines.push(`TEL;TYPE=${t}:${phone.value.trim()}`);
    }
  }
  if (contact.address) {
    lines.push(`ADR;TYPE=HOME:;;${escapeIcsText(contact.address)};;;;`);
  }
  if (contact.birthday) {
    lines.push(`BDAY:${contact.birthday}`);
  }
  if (contact.website) {
    lines.push(`URL:${contact.website}`);
  }
  if (contact.notes) {
    lines.push(`NOTE:${escapeIcsText(contact.notes)}`);
  }
  if (contact.groups.length > 0) {
    lines.push(`CATEGORIES:${contact.groups.map(escapeIcsText).join(',')}`);
  }

  lines.push(`REV:${new Date().toISOString()}`, 'END:VCARD');
  if (contact.rawVCard) {
    const [prev]=parseVCards(contact.rawVCard,contact.addressBookId);
    if (!prev) throw new Error('Invalid original contact');
    const before=serializeContactToVCard({...prev,rawVCard:undefined});
    return wire(patchRecord(unfoldIcs(contact.rawVCard),unfoldIcs(before).join('\n'),lines.join('\n'),'VCARD'));
  }
  return wire(lines);
}

/** Serialize multiple contacts into a single .vcf bundle for export. */
export function serializeContactsBundle(contacts: Contact[]): string {
  return contacts.map(serializeContactToVCard).join('\r\n');
}
