import { addDays, setHours, setMinutes, startOfDay, startOfWeek } from 'date-fns';
import type { AddressBook, CalendarEvent, CalendarSource, Contact } from '../types';

export const DEMO_CALENDARS: CalendarSource[] = [
  { id: 'personal', name: 'Personal', color: '#4f46e5', visible: true },
  { id: 'work', name: 'Work & Engineering', color: '#10b981', visible: true },
  { id: 'family', name: 'Family & Birthdays', color: '#f59e0b', visible: true },
];

export const DEMO_ADDRESS_BOOKS: AddressBook[] = [
  { id: 'default-ab', name: 'Personal & Work' },
];

export function createDemoEvents(referenceDate = new Date()): CalendarEvent[] {
  const today = startOfDay(referenceDate);
  const weekStart = startOfWeek(today, { weekStartsOn: 1 });

  const at = (dayOffset: number, hour: number, minute = 0) =>
    setMinutes(setHours(addDays(weekStart, dayOffset), hour), minute).toISOString();

  return [
    {
      id: 'evt-standup',
      calendarId: 'work',
      title: 'Engineering Standup',
      location: 'Jitsi Meet / Room B',
      description: 'Daily sync on sprint progress, blockers, and PR reviews.',
      start: at(0, 9, 30),
      end: at(0, 10, 0),
      allDay: false,
      rrule: {
        freq: 'WEEKLY',
        interval: 1,
        byDay: ['MO', 'WE', 'FR'],
      },
    },
    {
      id: 'evt-design-review',
      calendarId: 'work',
      title: 'Calva UI/UX Architecture Review',
      location: 'HQ Studio 2',
      description: 'Reviewing drag-and-drop scheduling, RRULE edge cases, and mobile PWA polish.',
      start: at(1, 14, 0),
      end: at(1, 15, 30),
      allDay: false,
    },
    {
      id: 'evt-gym',
      calendarId: 'personal',
      title: 'Strength & Conditioning',
      location: 'Ironworks Gym',
      start: at(1, 18, 0),
      end: at(1, 19, 15),
      allDay: false,
      rrule: {
        freq: 'WEEKLY',
        interval: 1,
        byDay: ['TU', 'TH'],
      },
    },
    {
      id: 'evt-deep-work',
      calendarId: 'work',
      title: 'Deep Work: CalDAV Sync Engine',
      description: 'Focus block — notifications silenced.',
      start: at(2, 10, 30),
      end: at(2, 13, 0),
      allDay: false,
    },
    {
      id: 'evt-dentist',
      calendarId: 'personal',
      title: 'Dentist Checkup',
      location: 'Downtown Dental Care',
      start: at(3, 11, 0),
      end: at(3, 12, 0),
      allDay: false,
    },
    {
      id: 'evt-dinner',
      calendarId: 'family',
      title: 'Family Dinner',
      location: 'Home',
      description: 'Homemade pasta night!',
      start: at(4, 19, 0),
      end: at(4, 21, 0),
      allDay: false,
    },
    {
      id: 'evt-retreat',
      calendarId: 'family',
      title: 'Weekend Mountain Trip',
      location: 'Pine Ridge Cabin',
      start: addDays(weekStart, 5).toISOString(),
      end: addDays(weekStart, 7).toISOString(),
      allDay: true,
    },
  ];
}

export const DEMO_CONTACTS: Contact[] = [
  {
    id: 'cnt-1',
    addressBookId: 'default-ab',
    fullName: 'Elena Rostova',
    firstName: 'Elena',
    lastName: 'Rostova',
    organization: 'Northstar Systems',
    title: 'Staff Infrastructure Engineer',
    emails: [
      { type: 'work', value: 'elena@northstar.dev' },
      { type: 'home', value: 'elena.rostova@fastmail.com' },
    ],
    phones: [{ type: 'mobile', value: '+1 (415) 555-0142' }],
    address: '742 Evergreen Terrace, San Francisco, CA',
    birthday: '1991-06-14',
    website: 'https://northstar.dev',
    notes: 'Maintains the self-hosted Radicale & Baikal cluster.',
    groups: ['Work', 'Engineering'],
    favorite: true,
  },
  {
    id: 'cnt-2',
    addressBookId: 'default-ab',
    fullName: 'Marcus Vance',
    firstName: 'Marcus',
    lastName: 'Vance',
    organization: 'Studio Vance',
    title: 'Product Designer',
    emails: [{ type: 'work', value: 'marcus@studiovance.co' }],
    phones: [{ type: 'mobile', value: '+1 (212) 555-0198' }],
    address: '118 Mercer St, New York, NY',
    groups: ['Work', 'Design'],
    favorite: true,
  },
  {
    id: 'cnt-3',
    addressBookId: 'default-ab',
    fullName: 'Dr. Priya Nair',
    firstName: 'Priya',
    lastName: 'Nair',
    organization: 'Downtown Dental Care',
    title: 'Lead Dentist',
    emails: [{ type: 'work', value: 'care@downtowndental.example' }],
    phones: [{ type: 'work', value: '+1 (415) 555-0177' }],
    address: '450 Sutter St, Suite 800, San Francisco, CA',
    groups: ['Personal'],
  },
  {
    id: 'cnt-4',
    addressBookId: 'default-ab',
    fullName: 'Liam O’Connor',
    firstName: 'Liam',
    lastName: 'O’Connor',
    organization: 'OpenSource Collective',
    title: 'Community Lead',
    emails: [{ type: 'work', value: 'liam@oscollective.org' }],
    phones: [{ type: 'mobile', value: '+353 1 555 0123' }],
    birthday: '1988-11-03',
    notes: 'Met at FOSDEM self-hosting devroom.',
    groups: ['Community'],
  },
];
