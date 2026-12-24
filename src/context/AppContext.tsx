import {enqueue,flush,pending} from '../lib/outbox';
import {editInstance,parseIcsEvents,serializeEventToIcs} from '../lib/ics';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AccentColor,
  AddressBook,
  AppSection,
  CalendarEvent,
  CalendarSource,
  CalendarViewMode,
  Contact,
  DavConnectionConfig,
  ThemeMode,
} from '../types';
import {
  createDemoEvents,
  DEMO_ADDRESS_BOOKS,
  DEMO_CALENDARS,
  DEMO_CONTACTS,
} from '../lib/demoData';
import {
  deleteDavResource,
  discoverDavEndpoints,
  fetchDavCollections,
  fetchDavContacts,
  fetchDavEvents,
  saveDavContact,
  saveDavEvent,
} from '../lib/dav';

const STORAGE_KEYS = {
  calendars: 'calva_calendars_v1',
  events: 'calva_events_v1',
  addressBooks: 'calva_addressbooks_v1',
  contacts: 'calva_contacts_v1',
  config: 'calva_dav_config_v1',
  theme: 'calva_theme_v1',
  accent: 'calva_accent_v1',
};

function loadJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    window.dispatchEvent(new Event('calva-storage-error'));
  }
}

export type RecurringScope = 'single' | 'all';

interface AppContextValue {
  section: AppSection;
  setSection: (s: AppSection) => void;
  viewMode: CalendarViewMode;
  setViewMode: (v: CalendarViewMode) => void;
  currentDate: Date;
  setCurrentDate: (d: Date) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  accent: AccentColor;
  setAccent: (a: AccentColor) => void;
  isOnline: boolean;
  isSyncing: boolean;
  syncError: string | null;
  calendars: CalendarSource[];
  events: CalendarEvent[];
  addressBooks: AddressBook[];
  contacts: Contact[];
  davConfig: DavConnectionConfig;
  toggleCalendarVisibility: (id: string) => void;
  addCalendar: (name: string, color: string) => void;
  updateCalendarColor: (id: string, color: string) => void;
  saveEvent: (event: CalendarEvent, scope?: RecurringScope, originalOccurrenceStart?: Date) => Promise<void>;
  deleteEvent: (event: CalendarEvent, scope?: RecurringScope, occurrenceStart?: Date) => Promise<void>;
  saveContact: (contact: Contact) => Promise<void>;
  deleteContact: (contact: Contact) => Promise<void>;
  importContacts: (newContacts: Contact[]) => Promise<void>;
  importEvents: (newEvents: CalendarEvent[]) => Promise<void>;
  connectDavServer: (config: DavConnectionConfig) => Promise<void>;
  syncNow: () => Promise<void>;
  resetDemoData: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const ACCENT_CLASSES: Record<AccentColor, { bg: string; bgHover: string; text: string; ring: string }> = {
  indigo: {
    bg: 'bg-indigo-600',
    bgHover: 'hover:bg-indigo-700',
    text: 'text-indigo-600 dark:text-indigo-400',
    ring: 'focus:ring-indigo-500',
  },
  emerald: {
    bg: 'bg-emerald-600',
    bgHover: 'hover:bg-emerald-700',
    text: 'text-emerald-600 dark:text-emerald-400',
    ring: 'focus:ring-emerald-500',
  },
  rose: {
    bg: 'bg-rose-600',
    bgHover: 'hover:bg-rose-700',
    text: 'text-rose-600 dark:text-rose-400',
    ring: 'focus:ring-rose-500',
  },
  amber: {
    bg: 'bg-amber-600',
    bgHover: 'hover:bg-amber-700',
    text: 'text-amber-600 dark:text-amber-400',
    ring: 'focus:ring-amber-500',
  },
  sky: {
    bg: 'bg-sky-600',
    bgHover: 'hover:bg-sky-700',
    text: 'text-sky-600 dark:text-sky-400',
    ring: 'focus:ring-sky-500',
  },
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [section, setSection] = useState<AppSection>('calendar');
  const [viewMode, setViewMode] = useState<CalendarViewMode>('week');
  const [currentDate, setCurrentDate] = useState<Date>(() => new Date());
  const [searchQuery, setSearchQuery] = useState('');
  const [theme, setTheme] = useState<ThemeMode>(() => loadJson(STORAGE_KEYS.theme, 'system'));
  const [accent, setAccent] = useState<AccentColor>(() => loadJson(STORAGE_KEYS.accent, 'indigo'));
  const [isOnline, setIsOnline] = useState(() => (typeof navigator !== 'undefined' ? navigator.onLine : true));
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);

  const [storageFailed,setStorageFailed]=useState(false);
  useEffect(()=>{
    const warn=()=>setStorageFailed(true);
    window.addEventListener('calva-storage-error',warn);
    return ()=>window.removeEventListener('calva-storage-error',warn);
  },[]);
  const [calendars, setCalendars] = useState<CalendarSource[]>(() =>
    loadJson(STORAGE_KEYS.calendars, DEMO_CALENDARS)
  );
  const [events, setEvents] = useState<CalendarEvent[]>(() =>
    loadJson(STORAGE_KEYS.events, createDemoEvents())
  );
  const [addressBooks, setAddressBooks] = useState<AddressBook[]>(() =>
    loadJson(STORAGE_KEYS.addressBooks, DEMO_ADDRESS_BOOKS)
  );
  const [contacts, setContacts] = useState<Contact[]>(() =>
    loadJson(STORAGE_KEYS.contacts, DEMO_CONTACTS)
  );
  const [davConfig, setDavConfig] = useState<DavConnectionConfig>(() =>
    ({...loadJson<DavConnectionConfig>(STORAGE_KEYS.config, {
      mode: 'local',
      serverUrl: '',
      username: '',
      password: '',
    }),password:''})
  );

  // Keep the local workspace separate when connecting or switching servers.
  const localKey=(name:string)=>'calva_local_'+name;
  const restoreLocal=()=>{
    setCalendars(loadJson(localKey('calendars'),DEMO_CALENDARS));
    setEvents(loadJson(localKey('events'),createDemoEvents()));
    setAddressBooks(loadJson(localKey('addressBooks'),DEMO_ADDRESS_BOOKS));
    setContacts(loadJson(localKey('contacts'),DEMO_CONTACTS));
  };

  // Persist state to localStorage for instant offline availability
  useEffect(() => {
    if(davConfig.mode==='local') saveJson(localKey('calendars'),calendars);
    saveJson(STORAGE_KEYS.calendars, calendars);
  }, [calendars,davConfig.mode]);

  useEffect(() => {
    if(davConfig.mode==='local') saveJson(localKey('events'),events);
    saveJson(STORAGE_KEYS.events, events);
  }, [events,davConfig.mode]);

  useEffect(() => {
    if(davConfig.mode==='local') saveJson(localKey('addressBooks'),addressBooks);
    saveJson(STORAGE_KEYS.addressBooks, addressBooks);
  }, [addressBooks,davConfig.mode]);

  useEffect(() => {
    if(davConfig.mode==='local') saveJson(localKey('contacts'),contacts);
    saveJson(STORAGE_KEYS.contacts, contacts);
  }, [contacts,davConfig.mode]);

  useEffect(() => {
    try { localStorage.removeItem(STORAGE_KEYS.config); } catch { setStorageFailed(true); }
    saveJson(STORAGE_KEYS.config, {...davConfig,password:''});
  }, [davConfig]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.theme, theme);
    const root = document.documentElement;
    const apply = (dark: boolean) => root.classList.toggle('dark', dark);
    if (theme === 'dark') {
      apply(true);
    } else if (theme === 'light') {
      apply(false);
    } else {
      const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
      apply(Boolean(mq?.matches));
      if (!mq) return;
      const listener = (e: MediaQueryListEvent) => apply(e.matches);
      mq.addEventListener('change', listener);
      return () => mq.removeEventListener('change', listener);
    }
  }, [theme]);

  useEffect(() => {
    saveJson(STORAGE_KEYS.accent, accent);
  }, [accent]);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const toggleCalendarVisibility = useCallback((id: string) => {
    setCalendars((prev) => prev.map((c) => (c.id === id ? { ...c, visible: !c.visible } : c)));
  }, []);

  const addCalendar = useCallback((name: string, color: string) => {
    const newCal: CalendarSource = {
      id: `cal-${crypto.randomUUID().slice(0, 8)}`,
      name: name.trim() || 'New Calendar',
      color,
      visible: true,
    };
    setCalendars((prev) => [...prev, newCal]);
  }, []);

  const updateCalendarColor = useCallback((id: string, color: string) => {
    setCalendars((prev) => prev.map((c) => (c.id === id ? { ...c, color } : c)));
  }, []);

  const syncWithConfig = useCallback(async (cfg: DavConnectionConfig) => {
    if (cfg.mode !== 'dav' || !cfg.serverUrl) return;
    setIsSyncing(true);
    setSyncError(null);
    try {
      const { calendars: remoteCals, addressBooks: remoteBooks } = await fetchDavCollections(cfg);
      if(!remoteCals.length && !remoteBooks.length) throw new Error('No accessible collections found.');
      await flush(cfg,remoteCals,remoteBooks);
      const [allEvents,allContacts]=await Promise.all([
        Promise.all(remoteCals.map(c=>fetchDavEvents(cfg,c))),
        Promise.all(remoteBooks.map(b=>fetchDavContacts(cfg,b)))
      ]);
      // Commit the snapshot only after both protocols have finished.
      setCalendars(remoteCals);
      setEvents(allEvents.flat());
      setAddressBooks(remoteBooks);
      setContacts(allContacts.flat());
      setDavConfig({ ...cfg, lastSyncedAt: new Date().toISOString() });
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Sync failed');
      throw err;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  const connectDavServer = useCallback(
    async (config: DavConnectionConfig) => {
      if (config.mode === 'local') {
        if(davConfig.mode==='dav') restoreLocal();
        setDavConfig({mode:'local',serverUrl:'',username:'',password:''});
        setSyncError(null);
        return;
      }
      setIsSyncing(true);
      setSyncError(null);
      try {
        const discovered = await discoverDavEndpoints(config);
        const fullConfig: DavConnectionConfig = { ...config, ...discovered };
        await syncWithConfig(fullConfig);
      } catch (err) {
        setSyncError(err instanceof Error ? err.message : 'Connection failed');
        setIsSyncing(false);
        throw err;
      }
    },
    [syncWithConfig,davConfig.mode]
  );

  const syncNow = useCallback(async () => {
    await syncWithConfig(davConfig);
  }, [davConfig, syncWithConfig]);

  useEffect(()=>{
    const resume=()=>{
      if(davConfig.mode==='dav' && davConfig.password && !isSyncing && pending(davConfig).length)
        void syncNow().catch(()=>{}); // syncError is shown alongside the pending count
    };
    window.addEventListener('online',resume);
    return ()=>window.removeEventListener('online',resume);
  },[davConfig,isSyncing,syncNow]);

  const commitEvent = useCallback(async (event:CalendarEvent) => {
    const cal=calendars.find(c=>c.id===event.calendarId);
    if(!cal || cal.readOnly) throw new Error('Choose a writable calendar.');
    if(davConfig.mode==='dav' && !cal.url) throw new Error('Choose a server calendar.');
    if(isSyncing) throw new Error('Wait for sync to finish.');
    const queue=davConfig.mode==='dav' && (!navigator.onLine || !davConfig.password || pending(davConfig).length>0);
    const saved=davConfig.mode==='dav' && !queue ? await saveDavEvent(davConfig,cal,event) : event;
    const raw=serializeEventToIcs(saved);
    const records=parseIcsEvents(raw,saved.calendarId,saved.url,saved.etag);
    if(queue) enqueue(davConfig,{kind:'calendar',item:{...saved,rawIcs:raw}});
    setEvents(prev=>[...prev.filter(e=>e.id!==saved.id || e.calendarId!==saved.calendarId),...records]);
  },[calendars,davConfig,isSyncing]);

  const saveEvent = useCallback(async (event: CalendarEvent, scope:RecurringScope='all', start?:Date) => {
    const master=events.find(e=>e.id===event.id && e.calendarId===event.calendarId && !e.recurrenceId);
    if(event.url && !master) throw new Error('Moving server events between calendars is not supported.');
    if(master?.rrule && scope==='single' && start) {
      await commitEvent(editInstance(master,start,event));
    } else {
      await commitEvent(event);
    }
  },[events,commitEvent]);

  const deleteEvent = useCallback(async (event:CalendarEvent, scope:RecurringScope='all', start?:Date)=>{
    const master=events.find(e=>e.id===event.id && e.calendarId===event.calendarId && !e.recurrenceId);
    if(event.recurrenceId || (scope==='single' && start)) {
      if(!master?.rrule) throw new Error('Cannot identify the original series.');
      await commitEvent(editInstance(master,event.recurrenceId ? new Date(event.recurrenceId) : start!));
      return;
    }
    if(isSyncing) throw new Error('Wait for sync to finish.');
    if(davConfig.mode==='dav' && (!navigator.onLine || !davConfig.password || pending(davConfig).length))
      enqueue(davConfig,{kind:'calendar',item:event,remove:true});
    else if(davConfig.mode==='dav' && event.url) await deleteDavResource(davConfig,event.url,event.etag);
    setEvents(prev=>prev.filter(e=>e.id!==event.id || e.calendarId!==event.calendarId));
  },[events,commitEvent,davConfig,isSyncing]);

  const saveContact = useCallback(
    async (contact: Contact) => {
      const book = addressBooks.find((b) => b.id === contact.addressBookId);
      if(davConfig.mode==='dav' && !book?.url) throw new Error('Choose a server address book.');
      let finalContact: Contact = { ...contact, updatedAt: new Date().toISOString() };
      if(isSyncing) throw new Error('Wait for sync to finish.');
      if(davConfig.mode==='dav' && (!navigator.onLine || !davConfig.password || pending(davConfig).length))
        enqueue(davConfig,{kind:'contacts',item:finalContact});
      else if (davConfig.mode === 'dav' && book?.url) {
        finalContact = await saveDavContact(davConfig, book, finalContact);
      }
      setContacts((prev) => {
        const exists = prev.some((c) => c.id === finalContact.id && c.addressBookId === finalContact.addressBookId);
        return exists
          ? prev.map((c) => (c.id === finalContact.id && c.addressBookId === finalContact.addressBookId ? finalContact : c))
          : [...prev, finalContact];
      });
    },
    [addressBooks, davConfig,isSyncing]
  );

  const deleteContact = useCallback(
    async (contact: Contact) => {
      if(isSyncing) throw new Error('Wait for sync to finish.');
      if(davConfig.mode==='dav' && (!navigator.onLine || !davConfig.password || pending(davConfig).length))
        enqueue(davConfig,{kind:'contacts',item:contact,remove:true});
      else if (davConfig.mode === 'dav' && contact.url) {
        await deleteDavResource(davConfig, contact.url, contact.etag);
      }
      setContacts((prev) => prev.filter((c) => c.id !== contact.id || c.addressBookId !== contact.addressBookId));
    },
    [davConfig,isSyncing]
  );

  const importContacts = useCallback(
    async (newContacts: Contact[]) => {
      for (const c of newContacts) {
        await saveContact(c);
      }
    },
    [saveContact]
  );

  const importEvents = useCallback(
    async (newEvents: CalendarEvent[]) => {
      for (const e of newEvents.filter(e=>!e.recurrenceId)) {
        await saveEvent(e, 'all');
      }
    },
    [saveEvent]
  );

  const resetDemoData = useCallback(() => {
    setCalendars(DEMO_CALENDARS);
    setEvents(createDemoEvents());
    setAddressBooks(DEMO_ADDRESS_BOOKS);
    setContacts(DEMO_CONTACTS);
    setDavConfig({ mode: 'local', serverUrl: '', username: '', password: '' });
    setSyncError(null);
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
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
      setAccent,
      isOnline,
      isSyncing,
      syncError,
      calendars,
      events,
      addressBooks,
      contacts,
      davConfig,
      toggleCalendarVisibility,
      addCalendar,
      updateCalendarColor,
      saveEvent,
      deleteEvent,
      saveContact,
      deleteContact,
      importContacts,
      importEvents,
      connectDavServer,
      syncNow,
      resetDemoData,
    }),
    [
      section,
      viewMode,
      currentDate,
      searchQuery,
      theme,
      accent,
      isOnline,
      isSyncing,
      syncError,
      calendars,
      events,
      addressBooks,
      contacts,
      davConfig,
      toggleCalendarVisibility,
      addCalendar,
      updateCalendarColor,
      saveEvent,
      deleteEvent,
      saveContact,
      deleteContact,
      importContacts,
      importEvents,
      connectDavServer,
      syncNow,
      resetDemoData,
    ]
  );

  return <AppContext.Provider value={value}> {storageFailed && <div role="alert">Browser storage unavailable. Export changes before closing this tab.</div>}{children}</AppContext.Provider>;
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
