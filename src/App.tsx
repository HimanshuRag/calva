import {pending} from './lib/outbox';
import React, { useMemo, useState } from 'react';
import {
  addDays,
  addMonths,
  addWeeks,
  endOfWeek,
  format,
  startOfWeek,
  subDays,
  subMonths,
  subWeeks,
} from 'date-fns';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Menu,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Users,
} from 'lucide-react';
import { ACCENT_CLASSES, AppProvider, useApp } from './context/AppContext';
import type { CalendarEvent, CalendarViewMode, EventOccurrence } from './types';
import { Sidebar } from './components/layout/Sidebar';
import { MonthView } from './components/calendar/MonthView';
import { TimeGridView } from './components/calendar/TimeGridView';
import { AgendaView } from './components/calendar/AgendaView';
import { EventModal } from './components/calendar/EventModal';
import { ContactsView } from './components/contacts/ContactsView';
import { SettingsModal } from './components/settings/SettingsModal';

const CalvaShell: React.FC = () => {
  const {
    section,
    setSection,
    viewMode,
    setViewMode,
    currentDate,
    setCurrentDate,
    searchQuery,
    setSearchQuery,
    theme,
    setTheme,
    accent,
    davConfig,
    isSyncing,
    syncNow, syncError, isOnline,
  } = useApp();
  const [count,setCount]=useState(0);
  React.useEffect(()=>{
    const refresh=()=>setCount(davConfig.mode==='dav'?pending(davConfig).length:0);
    refresh();
    window.addEventListener('calva-pending',refresh);
    window.addEventListener('storage',refresh);
    return ()=>{window.removeEventListener('calva-pending',refresh);window.removeEventListener('storage',refresh);};
  },[davConfig]);
  const accentStyle = ACCENT_CLASSES[accent];

  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [eventModalOpen, setEventModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEvent | null>(null);
  const [modalInitialDate, setModalInitialDate] = useState<Date | undefined>(undefined);
  const [modalOccurrenceStart, setModalOccurrenceStart] = useState<Date | undefined>(undefined);

  const navigate = (dir: -1 | 1) => {
    if (viewMode === 'month') {
      setCurrentDate(dir === 1 ? addMonths(currentDate, 1) : subMonths(currentDate, 1));
    } else if (viewMode === 'week') {
      setCurrentDate(dir === 1 ? addWeeks(currentDate, 1) : subWeeks(currentDate, 1));
    } else {
      setCurrentDate(dir === 1 ? addDays(currentDate, 1) : subDays(currentDate, 1));
    }
  };

  const headerTitle = useMemo(() => {
    if (viewMode === 'month') return format(currentDate, 'MMMM yyyy');
    if (viewMode === 'day') return format(currentDate, 'EEE, MMM d, yyyy');
    if (viewMode === 'agenda') return 'Upcoming Agenda';
    const ws = startOfWeek(currentDate, { weekStartsOn: 1 });
    const we = endOfWeek(currentDate, { weekStartsOn: 1 });
    if (ws.getMonth() === we.getMonth()) {
      return `${format(ws, 'MMM d')} â€“ ${format(we, 'd, yyyy')}`;
    }
    return `${format(ws, 'MMM d')} â€“ ${format(we, 'MMM d, yyyy')}`;
  }, [currentDate, viewMode]);

  const openNewEvent = (date?: Date) => {
    setEditingEvent(null);
    setModalInitialDate(date);
    setModalOccurrenceStart(undefined);
    setEventModalOpen(true);
  };

  const openOccurrence = (occ: EventOccurrence) => {
    setEditingEvent(occ.event);
    setModalInitialDate(undefined);
    setModalOccurrenceStart(occ.start);
    setEventModalOpen(true);
  };

  React.useEffect(()=>{
    const shortcut=(e:KeyboardEvent)=>{
      if (section!=='calendar' || settingsOpen || eventModalOpen || sidebarOpen ||
          e.ctrlKey || e.metaKey || e.altKey || e.repeat || e.isComposing ||
          (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select,[role=dialog]')))) return;
      const key=e.key.toLowerCase();
      const modes:Record<string,CalendarViewMode>={m:'month',w:'week',d:'day',a:'agenda'};
      if(key in modes) setViewMode(modes[key]);
      else if(key==='t') setCurrentDate(new Date());
      else if(key==='c') openNewEvent(currentDate);
      else if(key==='/') document.querySelector<HTMLInputElement>('#event-filter')?.focus();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown',shortcut);
    return ()=>window.removeEventListener('keydown',shortcut);
  });

  const toggleDarkQuick = () => {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    setTheme(isCurrentlyDark ? 'light' : 'dark');
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {davConfig.mode==='dav' && !davConfig.password && <button className="bg-amber-100 py-2 text-sm text-amber-950" onClick={()=>setSettingsOpen(true)}>Viewing cached data · Reconnect to sync</button>}
      {count>0 && <button className="bg-indigo-50 text-indigo-900 py-2 text-sm" onClick={()=>setSettingsOpen(true)}>
        {count} pending {count===1?'change':'changes'} · {syncError || (isOnline?'Review in Settings':'Offline')}
      </button>}
      {/* Top Navbar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 sm:px-4 dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center gap-2 sm:gap-3">
          {section === 'calendar' && (
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Toggle sidebar"
            >
              <Menu className="h-5 w-5" />
            </button>
          )}

          <div className="flex items-center gap-2">
            <div className={`flex h-8 w-8 items-center justify-center rounded-xl text-white shadow-xs ${accentStyle.bg}`}>
              <CalendarIcon className="h-4 w-4" />
            </div>
            <span className="hidden text-base font-bold tracking-tight sm:inline">Calva</span>
          </div>

          {/* Section Switcher */}
          <nav className="ml-1 flex items-center rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setSection('calendar')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                section === 'calendar'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" />
              <span>Calendar</span>
            </button>
            <button
              type="button"
              onClick={() => setSection('contacts')}
              className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                section === 'contacts'
                  ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                  : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Users className="h-3.5 w-3.5" />
              <span>Contacts</span>
            </button>
          </nav>
        </div>

        {/* Calendar Controls */}
        {section === 'calendar' && (
          <div className="hidden items-center gap-2 md:flex">
            <button
              type="button"
              onClick={() => setCurrentDate(new Date())}
              className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Today
            </button>
            <div className="flex items-center">
              <button
                type="button"
                onClick={() => navigate(-1)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Previous"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => navigate(1)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Next"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
            <h1 className="min-w-[160px] text-sm font-semibold text-slate-800 dark:text-slate-100">
              {headerTitle}
            </h1>
          </div>
        )}

        {/* Right Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {section === 'calendar' && (
            <>
              <div className="relative hidden xl:block">
                <Search className="pointer-events-none absolute left-2.5 top-2 h-3.5 w-3.5 text-slate-400" />
                <input
                  type="text"
                  id="event-filter" placeholder="Filter events... ( / )"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-44 rounded-lg border border-slate-200 bg-slate-50 py-1.5 pl-8 pr-2.5 text-xs outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-800"
                />
              </div>

              <div className="hidden items-center rounded-xl bg-slate-100 p-1 sm:flex dark:bg-slate-800">
                {(['month', 'week', 'day', 'agenda'] as CalendarViewMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setViewMode(m)}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium capitalize transition ${
                      viewMode === m
                        ? 'bg-white text-slate-900 shadow-2xs dark:bg-slate-700 dark:text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:text-slate-400'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </>
          )}

          {davConfig.mode === 'dav' && (
            <button
              type="button"
              onClick={() => davConfig.password ? syncNow().catch(err=>window.alert(err.message)) : setSettingsOpen(true)}
              disabled={isSyncing}
              title="Sync CalDAV/CardDAV"
              className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
            </button>
          )}

          <button
            type="button"
            onClick={toggleDarkQuick}
            title="Toggle theme"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            title="Settings & Sync"
            className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
          >
            <Settings className="h-4 w-4" />
          </button>

          {section === 'calendar' && (
            <button
              type="button"
              onClick={() => openNewEvent()}
              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-white lg:hidden ${accentStyle.bg}`}
            >
              <Plus className="h-3.5 w-3.5" />
              New
            </button>
          )}
        </div>
      </header>

      {/* Mobile View Switcher Bar */}
      {section === 'calendar' && (
        <div className="flex items-center justify-between border-b border-slate-200 bg-white px-3 py-1.5 md:hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => navigate(-1)}
              className="rounded-md p-1 text-slate-500"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-xs font-semibold">{headerTitle}</span>
            <button
              type="button"
              onClick={() => navigate(1)}
              className="rounded-md p-1 text-slate-500"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
          <select
            value={viewMode}
            onChange={(e) => setViewMode(e.target.value as CalendarViewMode)}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-xs font-medium capitalize dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="month">Month</option>
            <option value="week">Week</option>
            <option value="day">Day</option>
            <option value="agenda">Agenda</option>
          </select>
        </div>
      )}

      {/* Main Content */}
      <div className="flex flex-1 overflow-hidden">
        {section === 'calendar' ? (
          <>
            <Sidebar
              isOpen={sidebarOpen}
              onClose={() => setSidebarOpen(false)}
              onNewEvent={() => openNewEvent()}
            />
            <main className="flex-1 overflow-hidden">
              {viewMode === 'month' && (
                <MonthView
                  onSelectSlot={(d) => openNewEvent(d)}
                  onSelectOccurrence={openOccurrence}
                />
              )}
              {(viewMode === 'week' || viewMode === 'day') && (
                <TimeGridView
                  mode={viewMode}
                  onSelectSlot={(d) => openNewEvent(d)}
                  onSelectOccurrence={openOccurrence}
                />
              )}
              {viewMode === 'agenda' && <AgendaView onSelectOccurrence={openOccurrence} />}
            </main>
          </>
        ) : (
          <main className="flex-1 overflow-hidden">
            <ContactsView />
          </main>
        )}
      </div>

      <EventModal
        isOpen={eventModalOpen}
        initialEvent={editingEvent}
        initialDate={modalInitialDate}
        occurrenceStart={modalOccurrenceStart}
        onClose={() => setEventModalOpen(false)}
      />

      <SettingsModal isOpen={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <CalvaShell />
    </AppProvider>
  );
}

export default App;
