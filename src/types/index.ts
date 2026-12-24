export type CalendarViewMode = 'month' | 'week' | 'day' | 'agenda';
export type AppSection = 'calendar' | 'contacts';
export type ThemeMode = 'light' | 'dark' | 'system';
export type AccentColor = 'indigo' | 'emerald' | 'rose' | 'amber' | 'sky';

export type RecurrenceFreq = 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'YEARLY';

export interface RecurrenceRule {
  freq: RecurrenceFreq;
  interval: number;
  byDay?: string[]; // e.g. ['MO', 'WE', 'FR']
  byMonth?: number[];
  bySetPos?: number[];
  byMonthDay?: number[];
  count?: number;
  until?: string; // ISO date string
}

export interface CalendarSource {
  id: string;
  name: string;
  color: string;
  visible: boolean;
  url?: string; // CalDAV collection URL when connected
  ctag?: string;
  readOnly?: boolean;
}

export interface CalendarEvent {
  id: string; // UID
  calendarId: string;
  title: string;
  description?: string;
  location?: string;
  start: string; // ISO 8601 string (or YYYY-MM-DDTHH:mm:ss for local)
  end: string; // ISO 8601 string
  allDay: boolean;
  rrule?: RecurrenceRule;
  exdates?: string[]; // ISO date/datetime strings excluded from recurrence
  overridden?: string[];
  recurrenceId?: string; // For detached single-instance overrides
  etag?: string;
  url?: string; // CalDAV resource URL
  timeZone?: string;
  floating?: boolean;
  rawIcs?: string;
  updatedAt?: string;
}

export interface EventOccurrence {
  occurrenceId: string; // `${event.id}::${startMs}`
  event: CalendarEvent;
  start: Date;
  end: Date;
  isRecurring: boolean;
}

export interface ContactEmail {
  type: 'work' | 'home' | 'other';
  value: string;
}

export interface ContactPhone {
  type: 'mobile' | 'work' | 'home' | 'other';
  value: string;
}

export interface Contact {
  id: string; // UID
  addressBookId: string;
  fullName: string;
  firstName?: string;
  lastName?: string;
  organization?: string;
  title?: string;
  emails: ContactEmail[];
  phones: ContactPhone[];
  address?: string;
  birthday?: string; // YYYY-MM-DD
  website?: string;
  notes?: string;
  groups: string[];
  rawVCard?: string;
  favorite?: boolean;
  etag?: string;
  url?: string;
  updatedAt?: string;
}

export interface AddressBook {
  id: string;
  name: string;
  url?: string;
}

export interface DavConnectionConfig {
  mode: 'local' | 'dav';
  serverUrl: string;
  username: string;
  password: string;
  caldavHomeUrl?: string;
  carddavHomeUrl?: string;
  lastSyncedAt?: string;
}
