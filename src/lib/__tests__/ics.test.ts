import { describe, expect, it } from 'vitest';
import {
  expandEventOccurrences,
  parseIcsEvents,
  serializeEventToIcs,
} from '../ics';
import type { CalendarEvent } from '../../types';

describe('iCalendar (.ics) & RRULE engine', () => {
  it('parses and serializes a VEVENT with RRULE and escaped characters', () => {
    const sampleEvent: CalendarEvent = {
      id: 'test-evt-1',
      calendarId: 'work',
      title: 'Sprint Sync, Team A; Room 1',
      description: 'Line 1\nLine 2',
      location: 'Building 4, Floor 2',
      start: '2026-06-01T09:00:00.000Z',
      end: '2026-06-01T10:00:00.000Z',
      allDay: false,
      rrule: {
        freq: 'WEEKLY',
        interval: 1,
        byDay: ['MO', 'WE', 'FR'],
        count: 6,
      },
    };

    const ics = serializeEventToIcs(sampleEvent);
    expect(ics).toContain('BEGIN:VCALENDAR');
    expect(ics).toContain('RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR;COUNT=6');

    const parsed = parseIcsEvents(ics, 'work');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].id).toBe('test-evt-1');
    expect(parsed[0].title).toBe('Sprint Sync, Team A; Room 1');
    expect(parsed[0].description).toBe('Line 1\nLine 2');
    expect(parsed[0].location).toBe('Building 4, Floor 2');
    expect(parsed[0].rrule).toEqual({
      freq: 'WEEKLY',
      interval: 1,
      byDay: ['MO', 'WE', 'FR'],
      byMonthDay: undefined,
      count: 6,
      until: undefined,
    });
  });

  it('expands recurring occurrences and respects EXDATE exclusions', () => {
    const recurringEvent: CalendarEvent = {
      id: 'rec-1',
      calendarId: 'personal',
      title: 'Daily Standup',
      start: '2026-06-01T09:00:00.000Z',
      end: '2026-06-01T09:30:00.000Z',
      allDay: false,
      rrule: {
        freq: 'DAILY',
        interval: 1,
        count: 5,
      },
      exdates: ['2026-06-03T09:00:00.000Z'],
    };

    const occurrences = expandEventOccurrences(
      recurringEvent,
      new Date('2026-06-01T00:00:00.000Z'),
      new Date('2026-06-10T23:59:59.000Z')
    );

    expect(occurrences).toHaveLength(4);
    const isoStarts = occurrences.map((o) => o.start.toISOString());
    expect(isoStarts).not.toContain('2026-06-03T09:00:00.000Z');
  });

  it('handles all-day events accurately', () => {
    const raw = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'UID:allday-1',
      'DTSTART;VALUE=DATE:20260704',
      'DTEND;VALUE=DATE:20260705',
      'SUMMARY:Holiday',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const parsed = parseIcsEvents(raw, 'personal');
    expect(parsed).toHaveLength(1);
    expect(parsed[0].allDay).toBe(true);
    expect(parsed[0].title).toBe('Holiday');
  });
});
