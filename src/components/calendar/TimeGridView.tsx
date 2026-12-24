import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  addDays,
  differenceInMinutes,
  format,
  isSameDay,
  isToday,
  startOfDay,
  startOfWeek,
} from 'date-fns';
import { MapPin, Repeat } from 'lucide-react';
import type { EventOccurrence } from '../../types';
import { expandEventOccurrences } from '../../lib/ics';
import { useApp } from '../../context/AppContext';

interface TimeGridViewProps {
  mode: 'week' | 'day';
  onSelectSlot: (date: Date) => void;
  onSelectOccurrence: (occ: EventOccurrence) => void;
}

const HOUR_HEIGHT = 56; // px per hour
const HOURS = Array.from({ length: 24 }, (_, i) => i);

interface PositionedOccurrence {
  occ: EventOccurrence;
  topPx: number;
  heightPx: number;
  colIndex: number;
  totalCols: number;
}

function layoutDayEvents(dayOccurrences: EventOccurrence[], dayStart: Date): PositionedOccurrence[] {
  const sorted = [...dayOccurrences].sort((a, b) => a.start.getTime() - b.start.getTime());
  const columns: EventOccurrence[][] = [];

  for (const occ of sorted) {
    let placed = false;
    for (const col of columns) {
      const last = col[col.length - 1];
      if (last.end <= occ.start) {
        col.push(occ);
        placed = true;
        break;
      }
    }
    if (!placed) {
      columns.push([occ]);
    }
  }

  const totalCols = Math.max(1, columns.length);
  const result: PositionedOccurrence[] = [];

  columns.forEach((col, colIndex) => {
    for (const occ of col) {
      const startMins = Math.max(0, differenceInMinutes(occ.start, dayStart));
      const endMins = Math.min(24 * 60, Math.max(startMins + 20, differenceInMinutes(occ.end, dayStart)));
      result.push({
        occ,
        topPx: (startMins / 60) * HOUR_HEIGHT,
        heightPx: Math.max(22, ((endMins - startMins) / 60) * HOUR_HEIGHT),
        colIndex,
        totalCols,
      });
    }
  });

  return result;
}

export const TimeGridView: React.FC<TimeGridViewProps> = ({
  mode,
  onSelectSlot,
  onSelectOccurrence,
}) => {
  const { currentDate, calendars, events, searchQuery, saveEvent } = useApp();
  const scrollRef = useRef<HTMLDivElement>(null);
  const [now, setNow] = useState(() => new Date());
  const [dragHover, setDragHover] = useState<{ dayKey: string; minuteOffset: number } | null>(null);
  const [resizing, setResizing] = useState<{
    occ: EventOccurrence;
    startY: number;
    origEndMs: number;
    previewMinutes: number;
  } | null>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = 7.5 * HOUR_HEIGHT;
    }
  }, [mode]);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!resizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const deltaY = e.clientY - resizing.startY;
      const deltaMinutes = Math.round((deltaY / HOUR_HEIGHT) * 60 / 15) * 15;
      setResizing((prev) => (prev ? { ...prev, previewMinutes: deltaMinutes } : null));
    };

    const handleMouseUp = async () => {
      const current = resizing;
      setResizing(null);
      if (!current || current.previewMinutes === 0) return;

      const newEndMs = Math.max(
        current.occ.start.getTime() + 15 * 60000,
        current.origEndMs + current.previewMinutes * 60000
      );

      await saveEvent(
        {
          ...current.occ.event,
          start: current.occ.start.toISOString(),
          end: new Date(newEndMs).toISOString(),
        },
        current.occ.event.rrule ? 'single' : 'all',
        current.occ.start
      ).catch(err=>window.alert(err.message));
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [resizing, saveEvent]);

  const visibleCalMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of calendars) {
      if (c.visible) map.set(c.id, c.color);
    }
    return map;
  }, [calendars]);

  const days = useMemo(() => {
    if (mode === 'day') return [startOfDay(currentDate)];
    const start = startOfWeek(currentDate, { weekStartsOn: 1 });
    return Array.from({ length: 7 }, (_, i) => addDays(start, i));
  }, [mode, currentDate]);

  const rangeStart = days[0];
  const rangeEnd = addDays(days[days.length - 1], 1);

  const occurrences = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list: EventOccurrence[] = [];
    for (const evt of events) {
      if (!visibleCalMap.has(evt.calendarId)) continue;
      if (
        q &&
        !evt.title.toLowerCase().includes(q) &&
        !(evt.location || '').toLowerCase().includes(q)
      ) {
        continue;
      }
      list.push(...expandEventOccurrences(evt, rangeStart, rangeEnd));
    }
    return list;
  }, [events, visibleCalMap, searchQuery, rangeStart, rangeEnd]);

  const allDayOccurrences = occurrences.filter((o) => o.event.allDay);
  const timedOccurrences = occurrences.filter((o) => !o.event.allDay);

  const getMinuteOffsetFromEvent = (e: React.DragEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const y = Math.max(0, e.clientY - rect.top);
    const rawMinutes = (y / HOUR_HEIGHT) * 60;
    return Math.min(23 * 60 + 45, Math.floor(rawMinutes / 15) * 15);
  };

  const handleDropOnColumn = async (e: React.DragEvent<HTMLDivElement>, day: Date) => {
    e.preventDefault();
    setDragHover(null);
    const raw = e.dataTransfer.getData('application/calva-event');
    if (!raw) return;

    try {
      const payload = JSON.parse(raw) as { eventId: string; calendarId:string; recurrenceId?:string; occurrenceStartMs: number };
      const evt = events.find((ev) => ev.id === payload.eventId && ev.calendarId===payload.calendarId && ev.recurrenceId===payload.recurrenceId);
      if (!evt) return;

      const minuteOffset = getMinuteOffsetFromEvent(e);
      const origStart = new Date(payload.occurrenceStartMs);
      const durationMs = Math.max(
        15 * 60000,
        new Date(evt.end).getTime() - new Date(evt.start).getTime()
      );
      const newStart = new Date(startOfDay(day).getTime() + minuteOffset * 60000);
      const newEnd = new Date(newStart.getTime() + durationMs);

      await saveEvent(
        {
          ...evt,
          allDay: false,
          start: newStart.toISOString(),
          end: newEnd.toISOString(),
        },
        evt.rrule ? 'single' : 'all',
        origStart
      );
    } catch (err) {
      window.alert(err instanceof Error ? err.message : 'Could not move event.');
    }
  };

  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowTopPx = (nowMinutes / 60) * HOUR_HEIGHT;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white dark:bg-slate-950">
      {/* Header row */}
      <div className="flex border-b border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/50">
        <div className="w-14 shrink-0 border-r border-slate-200 dark:border-slate-800" />
        <div className={`grid flex-1 ${mode === 'week' ? 'grid-cols-7' : 'grid-cols-1'} divide-x divide-slate-200 dark:divide-slate-800`}>
          {days.map((day) => {
            const today = isToday(day);
            return (
              <div key={day.toISOString()} className="flex flex-col items-center py-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {format(day, 'EEE')}
                </span>
                <span
                  className={`mt-0.5 inline-flex h-7 w-7 items-center justify-center rounded-full text-sm font-semibold ${
                    today ? 'bg-indigo-600 text-white' : 'text-slate-800 dark:text-slate-100'
                  }`}
                >
                  {format(day, 'd')}
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* All-day row */}
      {allDayOccurrences.length > 0 && (
        <div className="flex border-b border-slate-200 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-900/30">
          <div className="flex w-14 shrink-0 items-center justify-end border-r border-slate-200 pr-2 text-[10px] font-medium text-slate-400 dark:border-slate-800">
            ALL DAY
          </div>
          <div className={`grid flex-1 ${mode === 'week' ? 'grid-cols-7' : 'grid-cols-1'} divide-x divide-slate-200 dark:divide-slate-800`}>
            {days.map((day) => {
              const dayEnd = addDays(day, 1);
              const items = allDayOccurrences.filter(
                (o) => o.start < dayEnd && o.end > day
              );
              return (
                <div key={day.toISOString()} className="flex flex-col gap-1 p-1">
                  {items.map((occ) => {
                    const color = visibleCalMap.get(occ.event.calendarId) || '#4f46e5';
                    return (
                      <button
                        key={`${occ.occurrenceId}-allday`}
                        type="button"
                        onClick={() => onSelectOccurrence(occ)}
                        style={{ backgroundColor: color }}
                        className="truncate rounded-md px-2 py-0.5 text-left text-[11px] font-medium text-white shadow-2xs hover:brightness-95"
                      >
                        {occ.event.title}
                      </button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Scrollable 24h grid */}
      <div ref={scrollRef} className="flex flex-1 overflow-y-auto">
        {/* Time gutter */}
        <div className="w-14 shrink-0 select-none border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-950">
          {HOURS.map((h) => (
            <div
              key={h}
              style={{ height: HOUR_HEIGHT }}
              className="relative pr-2 text-right text-[11px] font-medium text-slate-400"
            >
              {h > 0 && (
                <span className="-top-2 relative">{format(new Date(2025, 0, 1, h), 'HH:mm')}</span>
              )}
            </div>
          ))}
        </div>

        {/* Day columns */}
        <div
          className={`relative grid flex-1 ${
            mode === 'week' ? 'grid-cols-7' : 'grid-cols-1'
          } divide-x divide-slate-200 dark:divide-slate-800`}
        >
          {days.map((day) => {
            const dayKey = format(day, 'yyyy-MM-dd');
            const dayStart = startOfDay(day);
            const dayItems = timedOccurrences.filter((occ) => isSameDay(occ.start, day));
            const positioned = layoutDayEvents(dayItems, dayStart);
            const today = isToday(day);

            return (
              <div
                key={dayKey}
                style={{ height: 24 * HOUR_HEIGHT }}
                className="relative"
                onClick={(e) => {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const y = e.clientY - rect.top;
                  const hour = Math.floor(y / HOUR_HEIGHT);
                  const minute = Math.floor(((y % HOUR_HEIGHT) / HOUR_HEIGHT) * 2) * 30;
                  onSelectSlot(new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, minute));
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDragHover({ dayKey, minuteOffset: getMinuteOffsetFromEvent(e) });
                }}
                onDragLeave={() => setDragHover((prev) => (prev?.dayKey === dayKey ? null : prev))}
                onDrop={(e) => handleDropOnColumn(e, day)}
              >
                {/* Hour lines */}
                {HOURS.map((h) => (
                  <div
                    key={h}
                    style={{ height: HOUR_HEIGHT }}
                    className="border-b border-slate-100 dark:border-slate-800/70"
                  />
                ))}

                {/* Drag drop indicator */}
                {dragHover?.dayKey === dayKey && (
                  <div
                    style={{
                      top: (dragHover.minuteOffset / 60) * HOUR_HEIGHT,
                      height: HOUR_HEIGHT / 2,
                    }}
                    className="pointer-events-none absolute inset-x-1 z-10 rounded-lg border-2 border-dashed border-indigo-500 bg-indigo-500/15"
                  />
                )}

                {/* Current time line */}
                {today && (
                  <div
                    style={{ top: nowTopPx }}
                    className="pointer-events-none absolute inset-x-0 z-20 flex items-center"
                  >
                    <span className="-ml-1.5 h-2.5 w-2.5 rounded-full bg-rose-500" />
                    <div className="h-[2px] flex-1 bg-rose-500" />
                  </div>
                )}

                {/* Event cards */}
                {positioned.map(({ occ, topPx, heightPx, colIndex, totalCols }) => {
                  const color = visibleCalMap.get(occ.event.calendarId) || '#4f46e5';
                  const isBeingResized = resizing?.occ.occurrenceId === occ.occurrenceId;
                  const adjustedHeight = isBeingResized
                    ? Math.max(22, heightPx + (resizing.previewMinutes / 60) * HOUR_HEIGHT)
                    : heightPx;
                  const widthPct = 100 / totalCols;
                  const leftPct = colIndex * widthPct;

                  return (
                    <div
                      key={occ.occurrenceId}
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
                        top: topPx + 1,
                        height: adjustedHeight - 2,
                        left: `calc(${leftPct}% + 2px)`,
                        width: `calc(${widthPct}% - 4px)`,
                        backgroundColor: `${color}1f`,
                        borderLeftColor: color,
                      }}
                      className="group absolute z-10 flex cursor-pointer flex-col overflow-hidden rounded-lg border-l-[3px] px-2 py-1 text-left shadow-xs backdrop-blur-xs transition hover:z-20 hover:shadow-md"
                    >
                      <div className="flex items-center gap-1">
                        <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {occ.event.title}
                        </span>
                        {occ.isRecurring && (
                          <Repeat className="ml-auto h-3 w-3 shrink-0 text-slate-500 dark:text-slate-400" />
                        )}
                      </div>
                      <span className="text-[10px] font-medium text-slate-600 dark:text-slate-300">
                        {format(occ.start, 'HH:mm')} – {format(occ.end, 'HH:mm')}
                      </span>
                      {occ.event.location && adjustedHeight > 48 && (
                        <span className="mt-0.5 flex items-center gap-1 truncate text-[10px] text-slate-500 dark:text-slate-400">
                          <MapPin className="h-2.5 w-2.5 shrink-0" />
                          {occ.event.location}
                        </span>
                      )}

                      {/* Resize handle */}
                      <div
                        onMouseDown={(e) => {
                          e.stopPropagation();
                          e.preventDefault();
                          setResizing({
                            occ,
                            startY: e.clientY,
                            origEndMs: occ.end.getTime(),
                            previewMinutes: 0,
                          });
                        }}
                        className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize opacity-0 transition group-hover:opacity-100"
                      >
                        <div className="mx-auto mt-0.5 h-1 w-6 rounded-full bg-slate-400/70" />
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
