import React, { useMemo, useState } from 'react';
import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfDay,
  startOfMonth,
  startOfWeek,
} from 'date-fns';
import { Repeat } from 'lucide-react';
import type { EventOccurrence } from '../../types';
import { expandEventOccurrences } from '../../lib/ics';
import { useApp } from '../../context/AppContext';

interface MonthViewProps {
  onSelectSlot: (date: Date) => void;
  onSelectOccurrence: (occ: EventOccurrence) => void;
}

export const MonthView: React.FC<MonthViewProps> = ({ onSelectSlot, onSelectOccurrence }) => {
  const { currentDate, calendars, events, searchQuery, saveEvent } = useApp();
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const visibleCalMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of calendars) {
      if (c.visible) map.set(c.id, c.color);
    }
    return map;
  }, [calendars]);

  const monthStart = startOfMonth(currentDate);
  const monthEnd = endOfMonth(currentDate);
  const gridStart = startOfWeek(monthStart, { weekStartsOn: 1 });
  const gridEnd = endOfWeek(monthEnd, { weekStartsOn: 1 });

  const days = useMemo(() => {
    const list: Date[] = [];
    let cur = gridStart;
    while (cur <= gridEnd) {
      list.push(cur);
      cur = addDays(cur, 1);
    }
    return list;
  }, [gridStart, gridEnd]);

  const occurrences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const result: EventOccurrence[] = [];
    for (const evt of events) {
      if (!visibleCalMap.has(evt.calendarId)) continue;
      if (
        q &&
        !evt.title.toLowerCase().includes(q) &&
        !(evt.location || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      result.push(...expandEventOccurrences(evt, gridStart, addDays(gridEnd, 1)));
    }
    return result.sort((a, b) => a.start.getTime() - b.start.getTime());
  }, [events, visibleCalMap, searchQuery, gridStart, gridEnd]);

  const handleDropOnDay = async (e: React.DragEvent, targetDay: Date) => {
    e.preventDefault();
    setDragOverDay(null);
    const raw = e.dataTransfer.getData('application/calva-event');
    if (!raw) return;

    try {
      const payload = JSON.parse(raw) as { eventId: string; calendarId:string; recurrenceId?:string; occurrenceStartMs: number };
      const evt = events.find((ev) => ev.id === payload.eventId && ev.calendarId===payload.calendarId && ev.recurrenceId===payload.recurrenceId);
      if (!evt) return;

      const origStart = new Date(payload.occurrenceStartMs);
      const origEnd = new Date(
        origStart.getTime() + (new Date(evt.end).getTime() - new Date(evt.start).getTime())
      );
      const deltaMs = startOfDay(targetDay).getTime() - startOfDay(origStart).getTime();
      if (deltaMs === 0) return;

      const newStart = new Date(origStart.getTime() + deltaMs);
      const newEnd = new Date(origEnd.getTime() + deltaMs);

      await saveEvent(
        {
          ...evt,
          start: newStart.toISOString(),
          end: newEnd.toISOString(),
        },
        evt.rrule ? 'single' : 'all',
        origStart
      );
    } catch (err) {
      window.alert(err instanceof Error ? err.message : "Could not move event.");
    }
  };

  const weekdayHeaders = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-slate-950">
      <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
        {weekdayHeaders.map((day) => (
          <div
            key={day}
            className="py-2 text-center text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400"
          >
            {day}
          </div>
        ))}
      </div>

      <div className="grid flex-1 auto-rows-fr grid-cols-7 divide-x divide-y divide-slate-200 overflow-y-auto dark:divide-slate-800">
        {days.map((day) => {
          const dayKey = format(day, 'yyyy-MM-dd');
          const dayEnd = addDays(day, 1);
          const dayEvents = occurrences.filter(
            (occ) => occ.start < dayEnd && occ.end > day && (isSameDay(occ.start, day) || occ.start <= day)
          );
          const inMonth = isSameMonth(day, currentDate);
          const today = isToday(day);
          const isDragOver = dragOverDay === dayKey;

          return (
            <div
              key={dayKey}
              onClick={() => onSelectSlot(new Date(day.getFullYear(), day.getMonth(), day.getDate(), 9, 0))}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverDay(dayKey);
              }}
              onDragLeave={() => setDragOverDay((prev) => (prev === dayKey ? null : prev))}
              onDrop={(e) => handleDropOnDay(e, day)}
              className={`group flex min-h-[104px] flex-col p-1.5 transition-colors ${
                inMonth ? 'bg-white dark:bg-slate-950' : 'bg-slate-50/60 text-slate-400 dark:bg-slate-900/30'
              } ${isDragOver ? 'bg-indigo-50/80 ring-2 ring-inset ring-indigo-500 dark:bg-indigo-950/30' : ''}`}
            >
              <div className="mb-1 flex items-center justify-between">
                <span
                  className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                    today
                      ? 'bg-indigo-600 text-white'
                      : inMonth
                        ? 'text-slate-700 dark:text-slate-200'
                        : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-1 overflow-hidden">
                {dayEvents.slice(0, 3).map((occ) => {
                  const color = visibleCalMap.get(occ.event.calendarId) || '#4f46e5';
                  return (
                    <button
                      key={`${occ.occurrenceId}-${dayKey}`}
                      type="button"
                      draggable
                      onDragStart={(e) => {
                        e.stopPropagation();
                        e.dataTransfer.setData(
                          'application/calva-event',
                          JSON.stringify({
                            eventId: occ.event.id, calendarId:occ.event.calendarId, recurrenceId:occ.event.recurrenceId,
                            occurrenceStartMs: occ.start.getTime(),
                          })
                        );
                      }}
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectOccurrence(occ);
                      }}
                      style={{
                        backgroundColor: occ.event.allDay ? color : `${color}18`,
                        borderLeftColor: color,
                        color: occ.event.allDay ? '#ffffff' : undefined,
                      }}
                      className={`flex items-center gap-1 truncate rounded-md border-l-2 px-1.5 py-0.5 text-left text-[11px] font-medium transition hover:brightness-95 ${
                        occ.event.allDay ? '' : 'text-slate-800 dark:text-slate-100'
                      }`}
                    >
                      {!occ.event.allDay && (
                        <span className="shrink-0 text-[10px] opacity-70">
                          {format(occ.start, 'HH:mm')}
                        </span>
                      )}
                      <span className="truncate">{occ.event.title}</span>
                      {occ.isRecurring && <Repeat className="ml-auto h-2.5 w-2.5 shrink-0 opacity-70" />}
                    </button>
                  );
                })}
                {dayEvents.length > 3 && (
                  <span className="px-1 text-[10px] font-medium text-slate-500 dark:text-slate-400">
                    +{dayEvents.length - 3} more
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
