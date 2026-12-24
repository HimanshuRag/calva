import {pending} from '../../lib/outbox';
import {preview} from '../../lib/importPreview';
import React, { useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  RotateCcw,
  Server,
  Sun,
  Upload,
  X,
} from 'lucide-react';
import type { AccentColor, ThemeMode } from '../../types';
import { ACCENT_CLASSES, useApp } from '../../context/AppContext';
import { parseIcsEvents, serializeEventToIcs } from '../../lib/ics';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const ACCENTS: { id: AccentColor; label: string; swatch: string }[] = [
  { id: 'indigo', label: 'Indigo', swatch: 'bg-indigo-600' },
  { id: 'emerald', label: 'Emerald', swatch: 'bg-emerald-600' },
  { id: 'rose', label: 'Rose', swatch: 'bg-rose-600' },
  { id: 'amber', label: 'Amber', swatch: 'bg-amber-600' },
  { id: 'sky', label: 'Sky', swatch: 'bg-sky-600' },
];

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    theme,
    setTheme,
    accent,
    setAccent,
    davConfig,
    connectDavServer,
    resetDemoData,
    events,
    calendars,
    importEvents,
    syncError,
  } = useApp();
  const accentStyle = ACCENT_CLASSES[accent];

  type Profile={serverUrl:string;username:string};
  const [profiles,setProfiles]=useState<Profile[]>(()=>{
    try { return JSON.parse(localStorage.getItem('calva-profiles') || '[]'); } catch { return []; }
  });
  const [mode, setMode] = useState<'local' | 'dav'>(davConfig.mode);
  const [serverUrl, setServerUrl] = useState(davConfig.serverUrl);
  const [username, setUsername] = useState(davConfig.username);
  const [password, setPassword] = useState(davConfig.password);
  const [connecting, setConnecting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const icsInputRef = useRef<HTMLInputElement>(null);

  React.useEffect(()=>{ if(!isOpen) setPassword(''); },[isOpen]);
  if (!isOpen) return null;

  const handleConnect = async (e: React.FormEvent) => {
    e.preventDefault();
    setConnecting(true);
    setStatusMsg(null);
    try {
      if(mode==='dav'){
        const url=new URL(serverUrl);
        if(url.username || url.password || url.search || url.hash || !['http:','https:'].includes(url.protocol)){
          setStatusMsg('Use an HTTP(S) server URL without embedded credentials, query or fragment.'); return;
        }
      }
      await connectDavServer({
        mode,
        serverUrl: serverUrl.trim(),
        username: username.trim(),
        password,
      });
      if(mode==='dav'){
        const profile={serverUrl:serverUrl.trim(),username:username.trim()};
        const updated=[profile,...profiles.filter(p=>p.serverUrl!==profile.serverUrl || p.username!==profile.username)];
        setProfiles(updated);
        localStorage.setItem('calva-profiles',JSON.stringify(updated));
      }
      setPassword('');
      setStatusMsg(mode === 'dav' ? 'Connected & synced successfully!' : 'Switched to local mode.');
    } catch {
      // syncError is populated in context
    } finally {
      setConnecting(false);
    }
  };

  const handleExportIcs = () => {
    const combined = events.filter(e=>!e.recurrenceId).map(serializeEventToIcs).join('\r\n');
    const blob = new Blob([combined], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'calva-calendar.ics';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportIcs = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
    const text = await file.text();
    const parsed = parseIcsEvents(text, calendars[0]?.id || 'personal');
    const masters=parsed.filter(e=>!e.recurrenceId);
    const fresh=preview(events,masters,e=>[e.id]);
    const summary=fresh.length+' new events or series. '+(masters.length-fresh.length)+' matching IDs skipped.';
    setStatusMsg(summary);
    if (fresh.length && window.confirm(summary+' Import into '+(calendars[0]?.name || 'local calendar')+'?')) {
      await importEvents(fresh);
      setStatusMsg('Imported '+fresh.length+' events or series.');
    }
    } catch(err) {
      setStatusMsg(err instanceof Error ? err.message : 'Import failed.');
    }
    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h2 className="text-base font-semibold">Settings & Sync</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="max-h-[80vh] space-y-6 overflow-y-auto p-5 text-sm">
          {/* Theme & Accent */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Palette className="h-4 w-4" /> Appearance
            </h3>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'light', label: 'Light', icon: Sun },
                  { id: 'dark', label: 'Dark', icon: Moon },
                  { id: 'system', label: 'System', icon: Monitor },
                ] as { id: ThemeMode; label: string; icon: React.ComponentType<{ className?: string }> }[]
              ).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setTheme(id)}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2.5 font-medium transition ${
                    theme === id
                      ? 'border-indigo-500 bg-indigo-50/70 text-indigo-700 dark:bg-indigo-950/40 dark:text-indigo-300'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2.5 pt-1">
              <span className="text-xs text-slate-500">Accent:</span>
              {ACCENTS.map((a) => (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => setAccent(a.id)}
                  title={a.label}
                  className={`h-6 w-6 rounded-full ${a.swatch} transition ${
                    accent === a.id ? 'ring-2 ring-slate-900 ring-offset-2 dark:ring-white dark:ring-offset-slate-900' : 'opacity-75 hover:opacity-100'
                  }`}
                />
              ))}
            </div>
          </section>

          {/* CalDAV / CardDAV Connection */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              <Server className="h-4 w-4" /> CalDAV / CardDAV Backend
            </h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('local')}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  mode === 'local'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-semibold">Local / Offline</div>
                <div className="text-xs text-slate-500">Stored in browser (no server needed)</div>
              </button>
              <button
                type="button"
                onClick={() => setMode('dav')}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  mode === 'dav'
                    ? 'border-indigo-500 bg-indigo-50/70 dark:bg-indigo-950/40'
                    : 'border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="font-semibold">CalDAV / CardDAV</div>
                <div className="text-xs text-slate-500">Radicale, Ba√Økal, Nextcloud, SabreDAV</div>
              </button>
            </div>

            {davConfig.mode==='dav' && pending(davConfig).length>0 && <details className="text-sm">
              <summary>Review pending changes ({pending(davConfig).length})</summary>
              {pending(davConfig).map(key=>{
                const data=JSON.parse(localStorage.getItem(key)!);
                return <div key={key} className="my-2 rounded border p-2">
                  <span>{data.remove?'Delete':'Save'} ∑ {data.item.fullName || data.item.title}</span>
                  <a className="mx-3 underline" href={'data:application/json;charset=utf-8,'+encodeURIComponent(JSON.stringify(data,null,2))} download="calva-change.json">Export</a>
                  <button type="button" disabled={connecting} onClick={()=>{
                    if(!window.confirm('Discard this queued change? Sync again to restore the server copy.')) return;
                    localStorage.removeItem(key);
                    window.dispatchEvent(new Event('calva-pending'));
                    setStatusMsg('Discarded. Sync to reload server data.');
                  }}>Discard</button>
                </div>;
              })}
            </details>}
            {mode==='dav' && profiles.length>0 && <div className="flex flex-wrap gap-2 text-xs">
              {profiles.map((p,i)=><button key={i} type="button" className="rounded-lg border p-2" onClick={()=>{
                setServerUrl(p.serverUrl);setUsername(p.username);setPassword('');
              }}>{p.username} ∑ {p.serverUrl}</button>)}
              <button type="button" onClick={()=>{setProfiles([]);localStorage.removeItem('calva-profiles');}}>Forget shortcuts</button>
            </div>}
            <form onSubmit={handleConnect} className="space-y-3">
              {mode === 'dav' && (
                <>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      Server URL (e.g. https://dav.example.com/radicale/user/)
                    </label>
                    <input
                      type="url"
                      required
                      placeholder="https://radicale.local:5232/"
                      value={serverUrl}
                      onChange={(e) => setServerUrl(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <input
                      type="text"
                      required
                      placeholder="Username"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                    <input
                      type="password"
                      required
                      placeholder="App password (this session only)"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
                    />
                  </div>
                </>
              )}

              {syncError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-300">
                  {syncError}
                </div>
              )}
              {statusMsg && !syncError && (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4" />
                  {statusMsg}
                </div>
              )}

              <button
                type="submit"
                disabled={connecting}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 font-medium text-white ${accentStyle.bg} ${accentStyle.bgHover} disabled:opacity-50`}
              >
                <RefreshCw className={`h-4 w-4 ${connecting ? 'animate-spin' : ''}`} />
                {mode === 'dav' ? (connecting ? 'Connecting...' : 'Connect & Sync') : 'Use Local Mode'}
              </button>
            </form>
          </section>

          {/* Import / Export & Reset */}
          <section className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Data & Portability
            </h3>
            <div className="flex flex-wrap gap-2">
              <input
                ref={icsInputRef}
                type="file"
                accept=".ics,text/calendar"
                onChange={handleImportIcs}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => icsInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Upload className="h-3.5 w-3.5" /> Import .ics
              </button>
              <button
                type="button"
                onClick={handleExportIcs}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <Download className="h-3.5 w-3.5" /> Export .ics
              </button>
              <button
                type="button"
                onClick={() => {
                  if(!window.confirm('Replace all local calendars and contacts with sample data? Export first to keep them.')) return;
                  resetDemoData();
                  setPassword('');
                  setMode('local');
                  setStatusMsg('Demo data restored.');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Data
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
