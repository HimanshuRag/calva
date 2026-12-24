import React, { useMemo } from 'react';
import { addDays, format, isToday, startOfDay } from 'date-fns';
import { Calendar as CalendarIcon, MapPin, Repeat } from 'lucide-react';
import type { EventOccurrence } from '../../types';
import { expandEventOccurrences } from '../../lib/ics';
import { useApp } from '../../context/AppContext';

interface AgendaViewProps {
  onSelectOccurrence: (occ: EventOccurrence) => void;
}

export const AgendaView: React.FC<AgendaViewProps> = ({ onSelectOccurrence }) => {
  const { currentDate, calendars, events, searchQuery } = useApp();

  const calMap = useMemo(() => {
    const map = new Map<string, { name: string; color: string; visible: boolean }>();
    for (const c of calendars) map.set(c.id, c);
    return map;
  }, [calendars]);

  const grouped = useMemo(() => {
    const rangeStart = startOfDay(currentDate);
    const rangeEnd = addDays(rangeStart, 30);
    const q = searchQuery.trim().toLowerCase();
    const list: EventOccurrence[] = [];

    for (const evt of events) {
      const cal = calMap.get(evt.calendarId);
      if (!cal?.visible) continue;
      if (
        q &&
        !evt.title.toLowerCase().includes(q) &&
        !(evt.location || '').toLowerCase().includes(q) &&
        !(evt.description || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      list.push(...expandEventOccurrences(evt, rangeStart, rangeEnd));
    }

    list.sort((a, b) => a.start.getTime() - b.start.getTime());

    const groups = new Map<string, { date: Date; items: EventOccurrence[] }>();
    for (const occ of list) {
      const key = format(occ.start, 'yyyy-MM-dd');
      const existing = groups.get(key);
      if (existing) {
        existing.items.push(occ);
      } else {
        groups.set(key, { date: startOfDay(occ.start), items: [occ] });
      }
    }
    return Array.from(groups.values());
  }, [currentDate, events, calMap, searchQuery]);

  if (grouped.length === 0) {
    return (
      <div className="flex h-full flex-col items-center justify-center p-8 text-center text-slate-500 dark:text-slate-400">
        <CalendarIcon className="mb-3 h-10 w-10 opacity-40" />
        <p className="text-sm font-medium">No upcoming events in the next 30 days</p>
        <p className="mt-1 text-xs opacity-80">Click “New Event” to schedule something.</p>
      </div>
    );
  }

  return (
    <div className="h-full overflow-y-auto bg-white p-4 sm:p-6 dark:bg-slate-950">
      <div className="mx-auto max-w-3xl space-y-6">
        {grouped.map(({ date, items }) => {
          const today = isToday(date);
          return (
            <div key={date.toISOString()} className="flex flex-col gap-2 sm:flex-row sm:gap-6">
              <div className="w-36 shrink-0 pt-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`text-sm font-semibold ${
                      today ? 'text-indigo-600 dark:text-indigo-400' : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {today ? 'Today' : format(date, 'EEE, MMM d')}
                  </span>
                </div>
                <span className="text-xs text-slate-400">{format(date, 'yyyy')}</span>
              </div>

              <div className="flex-1 space-y-2">
                {items.map((occ) => {
                  const cal = calMap.get(occ.event.calendarId);
                  const color = cal?.color || '#4f46e5';
                  return (
                    <button
                      key={occ.occurrenceId}
                      type="button"
                      onClick={() => onSelectOccurrence(occ)}
                      className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5 text-left transition hover:border-slate-300 hover:bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50 dark:hover:border-slate-700 dark:hover:bg-slate-900"
                    >
                      <span
                        style={{ backgroundColor: color }}
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate font-semibold text-slate-900 dark:text-slate-100">
                            {occ.event.title}
                          </span>
                          {occ.isRecurring && (
                            <Repeat className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          )}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span>
                            {occ.event.allDay
                              ? 'All day'
                              : `${format(occ.start, 'HH:mm')} – ${format(occ.end, 'HH:mm')}`}
                          </span>
                          {occ.event.location && (
                            <span className="flex items-center gap-1">
                              <MapPin className="h-3 w-3" />
                              {occ.event.location}
                            </span>
                          )}
                          {cal && (
                            <span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-medium text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                              {cal.name}
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
