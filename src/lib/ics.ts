import {patchRecord,wire} from './preserve';
import {wall,instant} from './wallTime';
import { RRule, RRuleSet, Weekday } from 'rrule';
import type { CalendarEvent, EventOccurrence, RecurrenceFreq, RecurrenceRule } from '../types';

const WEEKDAY_MAP: Record<string, Weekday> = {
  MO: RRule.MO,
  TU: RRule.TU,
  WE: RRule.WE,
  TH: RRule.TH,
  FR: RRule.FR,
  SA: RRule.SA,
  SU: RRule.SU,
};

const FREQ_MAP: Record<RecurrenceFreq, number> = {
  DAILY: RRule.DAILY,
  WEEKLY: RRule.WEEKLY,
  MONTHLY: RRule.MONTHLY,
  YEARLY: RRule.YEARLY,
};

/** Unfold RFC 5545 folded lines (CRLF + single space or tab). */
export function unfoldIcs(raw: string): string[] {
  return raw
    .replace(/\r\n[ \t]/g, '')
    .replace(/\n[ \t]/g, '')
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter(Boolean);
}

/** Escape special characters in iCalendar TEXT values. */
export function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/** Unescape iCalendar TEXT values. */
export function unescapeIcsText(text: string): string {
  return text
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

/** Format a Date to iCalendar UTC or DATE string. */
export function formatIcsDate(date: Date, allDay: boolean): string {
  if (allDay) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}${m}${d}`;
  }
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/** Parse an iCalendar DATE or DATE-TIME value into a JS Date and allDay flag. */
export function parseIcsDate(value: string, params: Record<string, string> = {}): { date: Date; allDay: boolean } {
  const clean = value.trim();
  const isDateOnly = params.VALUE === 'DATE' || /^\d{8}$/.test(clean);

  if (isDateOnly) {
    const y = Number(clean.slice(0, 4));
    const m = Number(clean.slice(4, 6)) - 1;
    const d = Number(clean.slice(6, 8));
    return { date: new Date(y, m, d, 0, 0, 0, 0), allDay: true };
  }

  const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z)?$/);
  if (match) {
    const [, y, m, d, hh, mm, ss, z] = match;
    if (params.TZID && !z) return {date:instant(new Date(Date.UTC(+y,+m-1,+d,+hh,+mm,+ss)),params.TZID.replace(/^"|"$/g,'')),allDay:false};
    if (z === 'Z') {
      return {
        date: new Date(Date.UTC(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss))),
        allDay: false,
      };
    }
    return {
      date: new Date(Number(y), Number(m) - 1, Number(d), Number(hh), Number(mm), Number(ss)),
      allDay: false,
    };
  }

  return { date: new Date(clean), allDay: false };
}

/** Parse an RRULE string (without "RRULE:") into a RecurrenceRule object. */
export function parseRRuleString(rruleStr: string): RecurrenceRule | undefined {
  const parts = rruleStr.replace(/^RRULE:/i, '').split(';');
  let freq: RecurrenceFreq | undefined;
  let interval = 1;
  let byDay: string[] | undefined;
  let byMonth:number[]|undefined, bySetPos:number[]|undefined;
  let byMonthDay: number[] | undefined;
  let count: number | undefined;
  let until: string | undefined;

  for (const part of parts) {
    const [k, v] = part.split('=');
    if (!k || !v) continue;
    const key = k.toUpperCase();
    if (key === 'FREQ' && (v === 'DAILY' || v === 'WEEKLY' || v === 'MONTHLY' || v === 'YEARLY')) {
      freq = v;
    } else if (key === 'INTERVAL') {
      interval = Math.max(1, parseInt(v, 10) || 1);
    } else if (key === 'BYDAY') {
      byDay = v.split(',').map((s) => s.trim().toUpperCase());
    } else if (key==='BYMONTH') {
      byMonth=v.split(',').map(Number).filter(n=>Number.isInteger(n)&&n>=1&&n<=12);
    } else if (key==='BYSETPOS') {
      bySetPos=v.split(',').map(Number).filter(n=>Number.isInteger(n)&&n!==0&&Math.abs(n)<=366);
    } else if (key === 'BYMONTHDAY') {
      byMonthDay = v.split(',').map((n) => parseInt(n, 10)).filter((n) => !Number.isNaN(n));
    } else if (key === 'COUNT') {
      count = parseInt(v, 10) || undefined;
    } else if (key === 'UNTIL') {
      until = parseIcsDate(v).date.toISOString();
    }
  }

  if (!freq) return undefined;
  return { freq, interval, byDay, byMonthDay, count, until, byMonth, bySetPos };
}

/** Serialize a RecurrenceRule object to an RRULE value string. */
export function serializeRRule(rule: RecurrenceRule): string {
  const parts: string[] = [`FREQ=${rule.freq}`];
  if (rule.interval && rule.interval > 1) {
    parts.push(`INTERVAL=${rule.interval}`);
  }
  if (rule.byDay && rule.byDay.length > 0) {
    parts.push(`BYDAY=${rule.byDay.join(',')}`);
  }
  if(rule.byMonth?.length) parts.push('BYMONTH='+rule.byMonth.join(','));
  if(rule.bySetPos?.length) parts.push('BYSETPOS='+rule.bySetPos.join(','));
  if (rule.byMonthDay && rule.byMonthDay.length > 0) {
    parts.push(`BYMONTHDAY=${rule.byMonthDay.join(',')}`);
  }
  if (rule.count && rule.count > 0) {
    parts.push(`COUNT=${rule.count}`);
  } else if (rule.until) {
    parts.push(`UNTIL=${formatIcsDate(new Date(rule.until), false)}`);
  }
  return parts.join(';');
}

/** Parse a VCALENDAR string into one or more CalendarEvent objects. */
export function parseIcsEvents(rawIcs: string, calendarId: string, url?: string, etag?: string): CalendarEvent[] {
  const bundles=rawIcs.split(/(?=^BEGIN:VCALENDAR\r?$)/m).filter(s=>s.trim());
  if(!url && bundles.length>1 && bundles.every(b=>b.startsWith('BEGIN:VCALENDAR')))
    return bundles.flatMap(b=>parseIcsEvents(b,calendarId,url,etag));
  const lines = unfoldIcs(rawIcs);
  if(url && lines.filter(l=>l==='BEGIN:VCALENDAR').length>1) throw new Error('Expected one server calendar resource.');
  const aliases=new Map<string,string>();
  for(const block of lines.join('\n').matchAll(/^BEGIN:VTIMEZONE\n([\s\S]*?)^END:VTIMEZONE$/gm)){
    const name=block[1].match(/^TZID:(.+)$/m)?.[1];
    const location=block[1].match(/^X-LIC-LOCATION:(.+)$/m)?.[1];
    if(name && location) aliases.set(name,location);
  }
  const events: CalendarEvent[] = [];
  let inEvent = false;
  let nested = 0;
  let current: Partial<CalendarEvent> & { exdates: string[] } = { exdates: [] };

  for (const line of lines) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      current = {
        calendarId,
        allDay: false,
        exdates: [],
        url,
        etag,
        rawIcs,
      };
      continue;
    }
    if (line === 'END:VEVENT') {
      if (inEvent && current.start) {
        const startDate = new Date(current.start);
        const defaultEnd = current.allDay
          ? new Date(startDate.getTime() + 86400000)
          : new Date(startDate.getTime() + 3600000);
        events.push({
          id: current.id || crypto.randomUUID(),
          calendarId,
          title: current.title || '(No title)',
          description: current.description,
          location: current.location,
          timeZone: current.timeZone,
          floating: current.floating,
          start: current.start,
          end: current.end || defaultEnd.toISOString(),
          allDay: Boolean(current.allDay),
          rrule: current.rrule,
          exdates: current.exdates.length > 0 ? current.exdates : undefined,
          recurrenceId: current.recurrenceId,
          etag,
          url,
          rawIcs,
        });
      }
      inEvent = false;
      continue;
    }
    if (!inEvent) continue;

    if (line.startsWith('BEGIN:')) { nested++; continue; }
    if (line.startsWith('END:')) { nested--; continue; }
    if (nested) continue;
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const left = line.slice(0, colonIdx);
    const value = line.slice(colonIdx + 1);
    const [propNameRaw, ...paramParts] = left.split(';');
    const propName = propNameRaw.toUpperCase();
    const params: Record<string, string> = {};
    for (const p of paramParts) {
      const [pk, pv] = p.split('=');
      if (pk && pv) params[pk.toUpperCase()] = pv;
    }

    if(params.TZID){
      const zone=params.TZID.replace(/^"|"$/g,'');
      params.TZID=aliases.get(zone) || zone;
    }
    switch (propName) {
      case 'UID':
        current.id = value.trim();
        break;
      case 'SUMMARY':
        current.title = unescapeIcsText(value);
        break;
      case 'DESCRIPTION':
        current.description = unescapeIcsText(value);
        break;
      case 'LOCATION':
        current.location = unescapeIcsText(value);
        break;
      case 'DTSTART': {
        const parsed = parseIcsDate(value, params);
        current.timeZone = params.TZID?.replace(/^"|"$/g,'');
        current.floating = !parsed.allDay && !current.timeZone && !value.endsWith('Z');
        current.start = parsed.date.toISOString();
        current.allDay = parsed.allDay;
        break;
      }
      case 'DTEND': {
        const parsed = parseIcsDate(value, params);
        current.end = parsed.date.toISOString();
        break;
      }
      case 'RRULE':
        current.rrule = parseRRuleString(value);
        break;
      case 'EXDATE': {
        const dates = value.split(',').map((v) => parseIcsDate(v, params).date.toISOString());
        current.exdates.push(...dates);
        break;
      }
      case 'RECURRENCE-ID':
        current.recurrenceId = parseIcsDate(value, params).date.toISOString();
        break;
    }
  }

  for (const master of events.filter(e=>e.rrule && !e.recurrenceId)) {
    master.overridden=events.filter(e=>e.id===master.id && e.recurrenceId).map(e=>e.recurrenceId!);
  }
  return events;
}

/** Serialize a CalendarEvent to a valid RFC 5545 VCALENDAR string. */
export function serializeEventToIcs(event: CalendarEvent): string {
  const start = new Date(event.start);
  const end = new Date(event.end);
  const now = new Date();
  const dtParam = event.allDay ? ';VALUE=DATE' : event.timeZone ? ';TZID='+event.timeZone : '';
  const stamp = (d:Date) => event.allDay ? formatIcsDate(d,true) :
    event.timeZone || event.floating ? formatIcsDate(wall(d,event.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone),false).slice(0,-1) : formatIcsDate(d,false);

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Calva//Self-Hosted CalDAV Client//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${event.id}`,
    `DTSTAMP:${formatIcsDate(now, false)}`,
    `DTSTART${dtParam}:${stamp(start)}`,
    `DTEND${dtParam}:${stamp(end)}`,
    `SUMMARY:${escapeIcsText(event.title || '(No title)')}`,
  ];

  if (event.description) {
    lines.push(`DESCRIPTION:${escapeIcsText(event.description)}`);
  }
  if (event.location) {
    lines.push(`LOCATION:${escapeIcsText(event.location)}`);
  }
  if (event.rrule) {
    lines.push(`RRULE:${serializeRRule(event.rrule)}`);
  }
  if (event.exdates && event.exdates.length > 0) {
    const formatted = event.exdates.map((d) => stamp(new Date(d))).join(',');
    lines.push(`EXDATE${dtParam}:${formatted}`);
  }
  if (event.recurrenceId) {
    lines.push(`RECURRENCE-ID${dtParam}:${stamp(new Date(event.recurrenceId))}`);
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');
  if (event.rawIcs) {
    const records=parseIcsEvents(event.rawIcs,event.calendarId);
    const index=records.findIndex(e=>e.id===event.id && e.recurrenceId===event.recurrenceId);
    const source=unfoldIcs(event.rawIcs);
    const blocks=source.flatMap((line,i)=>line==='BEGIN:VEVENT'?[i]:[]);
    if(index<0 || records.length!==blocks.length) throw new Error('Cannot safely identify original event');
    const startIndex=blocks[index], endIndex=source.indexOf('END:VEVENT',startIndex);
    if(event.url && records.some(e=>e.id!==event.id)) throw new Error('Cannot edit multiple UIDs in a single server resource.');
    const before=serializeEventToIcs({...records[index],rawIcs:undefined});
    const patched=patchRecord(source.slice(startIndex,endIndex+1),unfoldIcs(before).join('\n'),lines.join('\n'),'VEVENT');
    // Independent UIDs from a bulk import are separate DAV resources.
    for(let i=blocks.length-1;i>=0;i--) {
      const at=blocks[i];
      if(i===index || records[i].id!==event.id)
        source.splice(at,source.indexOf('END:VEVENT',at)-at+1,...(i===index?patched:[]));
    }
    return wire(source);
  }
  return wire(lines);
}

/** Expand an event (including RRULE + EXDATE) into concrete occurrences within [rangeStart, rangeEnd]. */
export function expandEventOccurrences(
  event: CalendarEvent,
  rangeStart: Date,
  rangeEnd: Date
): EventOccurrence[] {
  const baseStart = new Date(event.start);
  const baseEnd = new Date(event.end);
  const durationMs = Math.max(0, baseEnd.getTime() - baseStart.getTime());

  if (!event.rrule) {
    if (baseEnd < rangeStart || baseStart > rangeEnd) return [];
    return [
      {
        occurrenceId: `${event.id}::${baseStart.getTime()}`,
        event,
        start: baseStart,
        end: baseEnd,
        isRecurring: false,
      },
    ];
  }

  const zone = event.timeZone || (event.allDay || event.floating ? Intl.DateTimeFormat().resolvedOptions().timeZone : undefined);
  const ruleSet = new RRuleSet();
  const byweekday = event.rrule.byDay
    ?.map(d=>{
      const match=/^([+-]?\d{1,2})?([A-Z]{2})$/.exec(d);
      if(!match) return undefined;
      const day=WEEKDAY_MAP[match[2]];
      return day && Number(match[1]) ? day.nth(Number(match[1])) : day;
    })
    .filter((w): w is Weekday => Boolean(w));

  const rule = new RRule({
    freq: FREQ_MAP[event.rrule.freq],
    interval: event.rrule.interval || 1,
    dtstart: wall(baseStart,zone),
    byweekday: byweekday && byweekday.length > 0 ? byweekday : undefined,
    bymonth:event.rrule.byMonth,
    bysetpos:event.rrule.bySetPos,
    bymonthday: event.rrule.byMonthDay,
    count: event.rrule.count,
    until: event.rrule.until ? wall(new Date(event.rrule.until),zone) : undefined,
  });

  ruleSet.rrule(rule);

  if (event.exdates || event.overridden) {
    for (const ex of [...event.exdates||[], ...event.overridden||[]]) {
      ruleSet.exdate(wall(new Date(ex),zone));
    }
  }

  // Search slightly earlier than rangeStart so multi-day events starting before rangeStart are included
  const searchStart = new Date(rangeStart.getTime() - durationMs);
  const dates = ruleSet.between(wall(searchStart,zone), wall(rangeEnd,zone), true).map(d=>instant(d,zone));

  return dates
    .map((occStart) => {
      const occEnd = new Date(occStart.getTime() + durationMs);
      return {
        occurrenceId: `${event.id}::${occStart.getTime()}`,
        event,
        start: occStart,
        end: occEnd,
        isRecurring: true,
      };
    })
    .filter((occ) => occ.end >= rangeStart && occ.start <= rangeEnd);
}

// A DAV series is one resource. Keep the master and all exceptions together.
export function editInstance(master:CalendarEvent, original:Date, edit?:CalendarEvent):CalendarEvent {
  const rid=original.toISOString();
  const source=unfoldIcs(serializeEventToIcs(master));
  const records=parseIcsEvents(wire(source),master.calendarId);
  const index=records.findIndex(e=>e.recurrenceId===rid);
  const offsets=source.flatMap((s,i)=>s==='BEGIN:VEVENT'?[i]:[]);
  if(records.length!==offsets.length || !master.rrule) throw new Error('Unsupported series');
  if(index>=0) {
    const at=offsets[index];
    source.splice(at,source.indexOf('END:VEVENT',at)-at+1);
  }
  if(!edit) {
    return {...master,rawIcs:wire(source),exdates:[...new Set([...master.exdates||[],rid])]};
  }
  if(index>=0) return {...master,rawIcs:serializeEventToIcs({...edit,rawIcs:master.rawIcs,recurrenceId:rid})};
  // Clone the original component to retain guests, extensions and reminders.
  const at=offsets[records.findIndex(e=>!e.recurrenceId)];
  const block=source.slice(at,source.indexOf('END:VEVENT',at)+1);
  const template=wire(['BEGIN:VCALENDAR','VERSION:2.0',...block,'END:VCALENDAR']);
  const changed=unfoldIcs(serializeEventToIcs({...edit,rawIcs:template,rrule:undefined,exdates:undefined,recurrenceId:undefined}));
  const exception=changed.slice(changed.indexOf('BEGIN:VEVENT'),changed.indexOf('END:VEVENT')+1)
    .filter(l=>!/^(RRULE|RDATE|EXDATE|EXRULE)[;:]/i.test(l));
  const line=unfoldIcs(serializeEventToIcs({...master,rawIcs:undefined,recurrenceId:rid})).find(l=>l.startsWith('RECURRENCE-ID'))!;
  exception.splice(1,0,line);
  source.splice(source.lastIndexOf('END:VCALENDAR'),0,...exception);
  return {...master,rawIcs:wire(source)};
}
