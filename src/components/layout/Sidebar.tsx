import React, { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  isToday,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus, Wifi, WifiOff } from 'lucide-react';
import { ACCENT_CLASSES, useApp } from '../../context/AppContext';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
  onNewEvent: () => void;
}

const PRESET_COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ec4899', '#06b6d4', '#8b5cf6'];

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onClose, onNewEvent }) => {
  const {
    currentDate,
    setCurrentDate,
    calendars,
    toggleCalendarVisibility,
    addCalendar,
    isOnline,
    davConfig,
    accent,
  } = useApp();
  const accentStyle = ACCENT_CLASSES[accent];

  const [miniMonth, setMiniMonth] = useState(() => startOfMonth(currentDate));
  const [addingCal, setAddingCal] = useState(false);
  const [newCalName, setNewCalName] = useState('');
  const [newCalColor, setNewCalColor] = useState(PRESET_COLORS[0]);

  const miniDays = useMemo(() => {
    const start = startOfWeek(startOfMonth(miniMonth), { weekStartsOn: 1 });
    const end = endOfWeek(endOfMonth(miniMonth), { weekStartsOn: 1 });
    const list: Date[] = [];
    let cur = start;
    while (cur <= end) {
      list.push(cur);
      cur = addDays(cur, 1);
    }
    return list;
  }, [miniMonth]);

  const handleCreateCalendar = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCalName.trim()) return;
    addCalendar(newCalName, newCalColor);
    setNewCalName('');
    setAddingCal(false);
  };

  return (
    <>
      {isOpen && (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-950/40 backdrop-blur-2xs lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-200 bg-slate-50/90 p-4 transition-transform duration-200 lg:static lg:translate-x-0 dark:border-slate-800 dark:bg-slate-900/80 ${
          isOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <button
          type="button"
          onClick={() => {
            onNewEvent();
            onClose();
          }}
          className={`mb-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition ${accentStyle.bg} ${accentStyle.bgHover}`}
        >
          <Plus className="h-4 w-4" />
          New Event
        </button>

        {/* Mini Month Picker */}
        <div className="mb-6">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              {format(miniMonth, 'MMMM yyyy')}
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMiniMonth((m) => subMonths(m, 1))}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setMiniMonth((m) => addMonths(m, 1))}
                className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
                aria-label="Next month"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] font-medium text-slate-400">
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <span key={i} className="py-1">
                {d}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-y-0.5 text-center text-xs">
            {miniDays.map((day) => {
              const selected = isSameDay(day, currentDate);
              const today = isToday(day);
              const inMonth = isSameMonth(day, miniMonth);
              return (
                <button
                  key={day.toISOString()}
                  type="button"
                  onClick={() => {
                    setCurrentDate(day);
                    onClose();
                  }}
                  className={`mx-auto flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-medium transition ${
                    selected
                      ? `${accentStyle.bg} text-white`
                      : today
                        ? 'bg-indigo-100 font-bold text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300'
                        : inMonth
                          ? 'text-slate-700 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:bg-slate-800'
                          : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {format(day, 'd')}
                </button>
              );
            })}
          </div>
        </div>

        {/* Calendars List */}
        <div className="flex-1 overflow-y-auto">
          <div className="mb-2 flex items-center justify-between px-1">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Calendars
            </span>
            <button
              type="button"
              onClick={() => setAddingCal((v) => !v)}
              className="rounded-md p-1 text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800"
              title="Add calendar"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>

          {addingCal && (
            <form
              onSubmit={handleCreateCalendar}
              className="mb-3 space-y-2 rounded-xl border border-slate-200 bg-white p-2.5 dark:border-slate-700 dark:bg-slate-800"
            >
              <input
                type="text"
                placeholder="Calendar name"
                value={newCalName}
                onChange={(e) => setNewCalName(e.target.value)}
                autoFocus
                className="w-full rounded-lg border border-slate-200 px-2 py-1 text-xs outline-none dark:border-slate-600 dark:bg-slate-900"
              />
              <div className="flex items-center justify-between">
                <div className="flex gap-1">
                  {PRESET_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setNewCalColor(c)}
                      style={{ backgroundColor: c }}
                      className={`h-4 w-4 rounded-full ${
                        newCalColor === c ? 'ring-2 ring-slate-900 ring-offset-1 dark:ring-white' : ''
                      }`}
                    />
                  ))}
                </div>
                <button
                  type="submit"
                  className="rounded-md bg-indigo-600 px-2 py-1 text-[11px] font-medium text-white"
                >
                  Add
                </button>
              </div>
            </form>
          )}

          <div className="space-y-1">
            {calendars.map((cal) => (
              <label
                key={cal.id}
                className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-200/50 dark:text-slate-200 dark:hover:bg-slate-800/60"
              >
                <input
                  type="checkbox"
                  checked={cal.visible}
                  onChange={() => toggleCalendarVisibility(cal.id)}
                  className="sr-only"
                />
                <span
                  style={{
                    backgroundColor: cal.visible ? cal.color : 'transparent',
                    borderColor: cal.color,
                  }}
                  className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-sm border-2 transition"
                >
                  {cal.visible && <span className="h-1.5 w-1.5 rounded-xs bg-white" />}
                </span>
                <span className="truncate">{cal.name}</span>
              </label>
            ))}
          </div>
        </div>

        {/* Footer Status */}
        <div className="mt-4 flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span className="flex items-center gap-1.5">
            {isOnline ? (
              <Wifi className="h-3.5 w-3.5 text-emerald-500" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-amber-500" />
            )}
            {isOnline ? (davConfig.mode === 'dav' ? 'CalDAV Sync' : 'Local PWA') : 'Offline Mode'}
          </span>
          <span className="text-[10px] opacity-70">v1.0</span>
        </div>
      </aside>
    </>
  );
};
