import React, { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { Calendar, Clock, MapPin, Repeat, Trash2, X } from 'lucide-react';
import type { CalendarEvent, RecurrenceFreq, RecurrenceRule } from '../../types';
import { ACCENT_CLASSES, RecurringScope, useApp } from '../../context/AppContext';

interface EventModalProps {
  isOpen: boolean;
  initialEvent?: CalendarEvent | null;
  initialDate?: Date;
  occurrenceStart?: Date;
  onClose: () => void;
}

const WEEKDAYS = [
  { code: 'MO', label: 'M' },
  { code: 'TU', label: 'T' },
  { code: 'WE', label: 'W' },
  { code: 'TH', label: 'T' },
  { code: 'FR', label: 'F' },
  { code: 'SA', label: 'S' },
  { code: 'SU', label: 'S' },
];

function toLocalDateInput(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

function toLocalTimeInput(date: Date): string {
  return format(date, 'HH:mm');
}

export const EventModal: React.FC<EventModalProps> = ({
  isOpen,
  initialEvent,
  initialDate,
  occurrenceStart,
  onClose,
}) => {
  const { calendars, saveEvent, deleteEvent, accent } = useApp();
  const accentStyle = ACCENT_CLASSES[accent];

  const [title, setTitle] = useState('');
  const [calendarId, setCalendarId] = useState(calendars[0]?.id || 'personal');
  const [allDay, setAllDay] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [startTime, setStartTime] = useState('09:00');
  const [endDate, setEndDate] = useState('');
  const [endTime, setEndTime] = useState('10:00');
  const [location, setLocation] = useState('');
  const [description, setDescription] = useState('');

  // Recurrence state
  const [recurEnabled, setRecurEnabled] = useState(false);
  const [freq, setFreq] = useState<RecurrenceFreq>('WEEKLY');
  const [interval, setInterval] = useState(1);
  const [byDay, setByDay] = useState<string[]>([]);
  const [endType, setEndType] = useState<'never' | 'count' | 'until'>('never');
  const [count, setCount] = useState(10);
  const [until, setUntil] = useState('');

  // Recurring scope confirmation
  const [pendingAction, setPendingAction] = useState<'save' | 'delete' | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setPendingAction(null);

    if (initialEvent) {
      const s = occurrenceStart ? new Date(occurrenceStart) : new Date(initialEvent.start);
      const durationMs = new Date(initialEvent.end).getTime() - new Date(initialEvent.start).getTime();
      const e = new Date(s.getTime() + Math.max(0, durationMs));

      setTitle(initialEvent.title);
      setCalendarId(initialEvent.calendarId);
      setAllDay(initialEvent.allDay);
      setStartDate(toLocalDateInput(s));
      setStartTime(toLocalTimeInput(s));
      setEndDate(toLocalDateInput(e));
      setEndTime(toLocalTimeInput(e));
      setLocation(initialEvent.location || '');
      setDescription(initialEvent.description || '');

      if (initialEvent.rrule) {
        setRecurEnabled(true);
        setFreq(initialEvent.rrule.freq);
        setInterval(initialEvent.rrule.interval || 1);
        setByDay(initialEvent.rrule.byDay || []);
        if (initialEvent.rrule.count) {
          setEndType('count');
          setCount(initialEvent.rrule.count);
        } else if (initialEvent.rrule.until) {
          setEndType('until');
          setUntil(toLocalDateInput(new Date(initialEvent.rrule.until)));
        } else {
          setEndType('never');
        }
      } else {
        setRecurEnabled(false);
        setFreq('WEEKLY');
        setInterval(1);
        setByDay([]);
        setEndType('never');
      }
    } else {
      const base = initialDate ? new Date(initialDate) : new Date();
      if (!initialDate) {
        base.setMinutes(0, 0, 0);
        base.setHours(base.getHours() + 1);
      }
      const end = new Date(base.getTime() + 3600000);
      setTitle('');
      setCalendarId(calendars[0]?.id || 'personal');
      setAllDay(false);
      setStartDate(toLocalDateInput(base));
      setStartTime(toLocalTimeInput(base));
      setEndDate(toLocalDateInput(end));
      setEndTime(toLocalTimeInput(end));
      setLocation('');
      setDescription('');
      setRecurEnabled(false);
      setFreq('WEEKLY');
      setInterval(1);
      setByDay([]);
      setEndType('never');
    }
  }, [isOpen, initialEvent, initialDate, occurrenceStart, calendars]);

  if (!isOpen) return null;

  const buildEventObject = (): CalendarEvent => {
    const startDt = allDay
      ? new Date(`${startDate}T00:00:00`)
      : new Date(`${startDate}T${startTime}:00`);
    let endDt = allDay
      ? new Date(`${endDate}T00:00:00`)
      : new Date(`${endDate}T${endTime}:00`);

    if (endDt <= startDt) {
      endDt = new Date(startDt.getTime() + (allDay ? 86400000 : 3600000));
    }

    let rrule: RecurrenceRule | undefined;
    if (recurEnabled) {
      rrule = {
        freq,
        ...(initialEvent?.rrule?.freq===freq ? {byMonth:initialEvent.rrule.byMonth,bySetPos:initialEvent.rrule.bySetPos,byMonthDay:initialEvent.rrule.byMonthDay}:{}),
        interval: Math.max(1, interval),
        byDay: byDay.length && (freq==='WEEKLY' || freq===initialEvent?.rrule?.freq) ? byDay : undefined,
        count: endType === 'count' ? Math.max(1, count) : undefined,
        until: endType === 'until' && until ? new Date(`${until}T23:59:59`).toISOString() : undefined,
      };
    }

    return {
      ...initialEvent,
      id: initialEvent?.id || `evt-${crypto.randomUUID()}`,
      calendarId,
      title: title.trim() || '(No title)',
      description: description.trim() || undefined,
      location: location.trim() || undefined,
      start: startDt.toISOString(),
      end: endDt.toISOString(),
      allDay,
      rrule,
      exdates: initialEvent?.exdates,
      etag: initialEvent?.etag,
      url: initialEvent?.url,
    };
  };

  const executeSave = async (scope: RecurringScope) => {
    setSaving(true);
    try {
      const evt = buildEventObject();
      if (scope==='all' && initialEvent?.rrule && occurrenceStart) {
        const delta = new Date(evt.start).getTime()-occurrenceStart.getTime();
        const duration = new Date(evt.end).getTime()-new Date(evt.start).getTime();
        const base = new Date(initialEvent.start).getTime()+delta;
        evt.start=new Date(base).toISOString();
        evt.end=new Date(base+duration).toISOString();
      }
      if(initialEvent?.rrule?.until && evt.rrule?.until && until===toLocalDateInput(new Date(initialEvent.rrule.until))) {
        evt.rrule.until=initialEvent.rrule.until;
      }
      if(initialEvent && !evt.allDay && !initialEvent.allDay) {
        for(const field of ['start','end'] as const) {
          const prev=new Date(initialEvent[field]);
          if(Math.floor(prev.getTime()/60000)===Math.floor(new Date(evt[field]).getTime()/60000)) evt[field]=initialEvent[field];
        }
      }
      await saveEvent(evt, scope, occurrenceStart);
      onClose();
    } catch(err) {
      window.alert(err instanceof Error ? err.message : 'Change could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const executeDelete = async (scope: RecurringScope) => {
    if (!initialEvent) return;
    setSaving(true);
    try {
      await deleteEvent(initialEvent, scope, occurrenceStart);
      onClose();
    } catch(err) {
      window.alert(err instanceof Error ? err.message : 'Change could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (initialEvent?.rrule && occurrenceStart) {
      setPendingAction('save');
      return;
    }
    await executeSave('all');
  };

  const handleDeleteClick = async () => {
    if (!initialEvent) return;
    if (initialEvent.rrule && occurrenceStart) {
      setPendingAction('delete');
      return;
    }
    if(window.confirm('Delete this event?')) await executeDelete('all');
  };

  const toggleWeekday = (code: string) => {
    setByDay((prev) => (prev.includes(code) ? prev.filter((d) => d !== code) : [...prev, code]));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            {initialEvent ? 'Edit Event' : 'New Event'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {pendingAction ? (
          <div className="space-y-4 p-6">
            <p className="text-sm text-slate-600 dark:text-slate-300">
              This is a recurring event. Would you like to{' '}
              <span className="font-semibold">{pendingAction === 'delete' ? 'delete' : 'update'}</span>{' '}
              only this occurrence or the entire series?
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={saving}
                onClick={() => setPendingAction(null)}
                className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  pendingAction === 'delete' ? executeDelete('single') : executeSave('single')
                }
                className="rounded-lg border border-slate-300 bg-slate-100 px-4 py-2 text-sm font-medium text-slate-900 hover:bg-slate-200 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
              >
                This event only
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  pendingAction === 'delete' ? executeDelete('all') : executeSave('all')
                }
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white ${
                  pendingAction === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : `${accentStyle.bg} ${accentStyle.bgHover}`
                }`}
              >
                All events in series
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="max-h-[80vh] space-y-4 overflow-y-auto p-5">
            <div>
              <input
                type="text"
                placeholder="Event title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-medium text-slate-900 outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100 dark:focus:bg-slate-800"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <Calendar className="h-4 w-4 text-slate-400" />
                <select
                  disabled={Boolean(initialEvent)}
                  value={calendarId}
                  onChange={(e) => setCalendarId(e.target.value)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                >
                  {calendars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={(e) => setAllDay(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
                All day
              </label>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" /> Start
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  {!allDay && (
                    <input
                      type="time"
                      value={startTime}
                      onChange={(e) => setStartTime(e.target.value)}
                      required
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                </div>
              </div>

              <div>
                <label className="mb-1 flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <Clock className="h-3.5 w-3.5" /> End
                </label>
                <div className="flex gap-2">
                  <input
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    required
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                  />
                  {!allDay && (
                    <input
                      type="time"
                      value={endTime}
                      onChange={(e) => setEndTime(e.target.value)}
                      required
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                  )}
                </div>
              </div>
            </div>

            {/* Recurrence Builder */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-800/40">
              <label className="flex cursor-pointer items-center justify-between">
                <span className="flex items-center gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">
                  <Repeat className="h-4 w-4 text-slate-400" />
                  Repeat event
                </span>
                <input
                  type="checkbox"
                  checked={recurEnabled}
                  onChange={(e) => setRecurEnabled(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-indigo-600"
                />
              </label>

              {recurEnabled && (
                <div className="mt-3 space-y-3 border-t border-slate-200 pt-3 dark:border-slate-700/70">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="text-slate-500 dark:text-slate-400">Every</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={interval}
                      onChange={(e) => setInterval(Math.max(1, Number(e.target.value) || 1))}
                      className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-center text-sm dark:border-slate-700 dark:bg-slate-800"
                    />
                    <select
                      value={freq}
                      onChange={(e) => setFreq(e.target.value as RecurrenceFreq)}
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-sm dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="DAILY">Day(s)</option>
                      <option value="WEEKLY">Week(s)</option>
                      <option value="MONTHLY">Month(s)</option>
                      <option value="YEARLY">Year(s)</option>
                    </select>
                  </div>

                  {freq === 'WEEKLY' && (
                    <div className="flex items-center gap-1.5">
                      {WEEKDAYS.map((wd) => {
                        const active = byDay.includes(wd.code);
                        return (
                          <button
                            key={wd.code}
                            type="button"
                            onClick={() => toggleWeekday(wd.code)}
                            className={`h-8 w-8 rounded-full text-xs font-semibold transition ${
                              active
                                ? `${accentStyle.bg} text-white`
                                : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700'
                            }`}
                          >
                            {wd.label}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-slate-500 dark:text-slate-400">Ends:</span>
                    <select
                      value={endType}
                      onChange={(e) => setEndType(e.target.value as 'never' | 'count' | 'until')}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                    >
                      <option value="never">Never</option>
                      <option value="count">After occurrences</option>
                      <option value="until">On date</option>
                    </select>
                    {endType === 'count' && (
                      <input
                        type="number"
                        min={1}
                        max={999}
                        value={count}
                        onChange={(e) => setCount(Math.max(1, Number(e.target.value) || 1))}
                        className="w-16 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    )}
                    {endType === 'until' && (
                      <input
                        type="date"
                        value={until}
                        onChange={(e) => setUntil(e.target.value)}
                        className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
                      />
                    )}
                  </div>
                </div>
              )}
            </div>

            <div>
              <div className="relative">
                <MapPin className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  placeholder="Location or video call link"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            </div>

            <div>
              <textarea
                rows={3}
                placeholder="Notes or agenda..."
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white p-3 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
              />
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 pt-3 dark:border-slate-800">
              {initialEvent ? (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDeleteClick}
                  className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                  Delete
                </button>
              ) : (
                <span />
              )}

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className={`rounded-lg px-4 py-2 text-sm font-medium text-white shadow-xs transition ${accentStyle.bg} ${accentStyle.bgHover} disabled:opacity-50`}
                >
                  {saving ? 'Saving...' : 'Save'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
