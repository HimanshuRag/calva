import {possibleDuplicates,contactKeys,preview} from '../../lib/importPreview';
import React, { useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  Copy,
  Download,
  Globe,
  Mail,
  MapPin,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import type { Contact, ContactEmail, ContactPhone } from '../../types';
import { ACCENT_CLASSES, useApp } from '../../context/AppContext';
import { parseVCards, serializeContactsBundle } from '../../lib/vcard';

function getInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('') || '?';
}

export const ContactsView: React.FC = () => {
  const {
    contacts,
    addressBooks,
    saveContact,
    deleteContact,
    importContacts,
    accent,
  } = useApp();
  const accentStyle = ACCENT_CLASSES[accent];

  const [query, setQuery] = useState('');
  const [selectedGroup, setSelectedGroup] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(() => contacts[0]?.id || null);
  const [copiedValue, setCopiedValue] = useState<string | null>(null);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const allGroups = useMemo(() => {
    const set = new Set<string>();
    for (const c of contacts) {
      for (const g of c.groups) set.add(g);
    }
    return Array.from(set).sort();
  }, [contacts]);

  const duplicates=useMemo(()=>possibleDuplicates(contacts),[contacts]);
  const filteredContacts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return contacts
      .filter((c) => {
        if (selectedGroup === 'FAVORITES' && !c.favorite) return false;
        if (selectedGroup==='DUPLICATES' && !duplicates.has(c)) return false;
        if (selectedGroup !== 'DUPLICATES' && selectedGroup !== 'ALL' && selectedGroup !== 'FAVORITES' && !c.groups.includes(selectedGroup)) {
          return false;
        }
        if (!q) return true;
        return (
          c.fullName.toLowerCase().includes(q) ||
          (c.organization || '').toLowerCase().includes(q) ||
          c.emails.some((e) => e.value.toLowerCase().includes(q)) ||
          c.phones.some((p) => p.value.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.fullName.localeCompare(b.fullName));
  }, [contacts, query, selectedGroup, duplicates]);

  const activeContact =
    filteredContacts.find((c) => c.id === selectedId) || filteredContacts[0] || null;

  const handleCopy = (val: string) => {
    navigator.clipboard.writeText(val);
    setCopiedValue(val);
    setTimeout(() => setCopiedValue(null), 1500);
  };

  const handleExportVcf = () => {
    const vcf = serializeContactsBundle(contacts);
    const blob = new Blob([vcf], { type: 'text/vcard;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'calva-contacts.vcf';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportVcf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseVCards(text, addressBooks[0]?.id || 'default-ab');
    const fresh=preview(contacts,parsed,contactKeys);
    const summary=fresh.length+' new contacts. '+(parsed.length-fresh.length)+' possible duplicates skipped (ID, email or phone).';
    if(!fresh.length) window.alert(summary);
    else if(window.confirm(summary+' Import into '+(addressBooks[0]?.name || 'local contacts')+'?')) {
      try {
        await importContacts(fresh);
        setSelectedId(fresh[0].id);
      } catch(err) { window.alert(err instanceof Error ? err.message : 'Import interrupted.'); }
    }
    e.target.value = '';
  };

  const openNewContact = () => {
    setEditingContact({
      id: `cnt-${crypto.randomUUID()}`,
      addressBookId: addressBooks[0]?.id || 'default-ab',
      fullName: '',
      emails: [{ type: 'work', value: '' }],
      phones: [{ type: 'mobile', value: '' }],
      groups: [],
    });
    setIsModalOpen(true);
  };

  return (
    <div className="flex h-full flex-col overflow-hidden bg-white md:flex-row dark:bg-slate-950">
      {/* Left: List & Filters */}
      <div className="flex w-full flex-col border-b border-slate-200 md:w-80 md:border-b-0 md:border-r lg:w-96 dark:border-slate-800">
        <div className="space-y-3 border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Contacts <span className="text-xs font-normal text-slate-400">({contacts.length})</span>
            </h2>
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept=".vcf,text/vcard"
                onChange={handleImportVcf}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Import .vcf"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleExportVcf}
                title="Export .vcf"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-700 dark:text-slate-400 dark:hover:bg-slate-800"
              >
                <Download className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={openNewContact}
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-medium text-white ${accentStyle.bg} ${accentStyle.bgHover}`}
              >
                <Plus className="h-3.5 w-3.5" />
                Add
              </button>
            </div>
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search name, email, phone, company..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm outline-none focus:border-indigo-500 focus:bg-white dark:border-slate-700 dark:bg-slate-900 dark:focus:bg-slate-800"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {['ALL', 'FAVORITES', 'DUPLICATES', ...allGroups].map((grp) => {
              const active = selectedGroup === grp;
              const label = grp === 'ALL' ? 'All' : grp === 'FAVORITES' ? 'Favorites' : grp==='DUPLICATES' ? 'Possible duplicates ('+duplicates.size+')' : grp;
              return (
                <button
                  key={grp}
                  type="button"
                  onClick={() => setSelectedGroup(grp)}
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition ${
                    active
                      ? `${accentStyle.bg} text-white`
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 divide-y divide-slate-100 overflow-y-auto dark:divide-slate-800/70">
          {filteredContacts.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-400">No contacts match your filter.</div>
          ) : (
            filteredContacts.map((c) => {
              const active = activeContact?.id === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedId(c.id)}
                  className={`flex w-full items-center gap-3 px-4 py-3 text-left transition ${
                    active
                      ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                      : 'hover:bg-slate-50 dark:hover:bg-slate-900/50'
                  }`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-xs font-semibold text-indigo-700 dark:bg-indigo-900/60 dark:text-indigo-300">
                    {getInitials(c.fullName)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                        {c.fullName}
                      </span>
                      {c.favorite && <Star className="h-3 w-3 shrink-0 fill-amber-400 text-amber-400" />}
                    </div>
                    <p className="truncate text-xs text-slate-500 dark:text-slate-400">
                      {c.organization || c.emails[0]?.value || c.phones[0]?.value || 'No details'}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right: Contact Detail */}
      <div className="flex-1 overflow-y-auto p-6 sm:p-8">
        {activeContact ? (
          <div className="mx-auto max-w-2xl space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-6 dark:border-slate-800">
              <div className="flex items-center gap-4">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-indigo-100 text-xl font-bold text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300">
                  {getInitials(activeContact.fullName)}
                </div>
                <div>
                  <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
                    {activeContact.fullName}
                  </h1>
                  {(activeContact.title || activeContact.organization) && (
                    <p className="mt-0.5 flex items-center gap-1.5 text-sm text-slate-500 dark:text-slate-400">
                      <Building2 className="h-4 w-4" />
                      {[activeContact.title, activeContact.organization].filter(Boolean).join(' · ')}
                    </p>
                  )}
                  {activeContact.groups.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {activeContact.groups.map((g) => (
                        <span
                          key={g}
                          className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        >
                          {g}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => saveContact({ ...activeContact, favorite: !activeContact.favorite }).catch(err=>window.alert(err.message))}
                  className="rounded-xl border border-slate-200 p-2 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                  title="Toggle favorite"
                >
                  <Star
                    className={`h-4 w-4 ${
                      activeContact.favorite ? 'fill-amber-400 text-amber-400' : ''
                    }`}
                  />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingContact(activeContact);
                    setIsModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </button>
                <button
                  type="button"
                  onClick={() => { if(window.confirm('Delete '+activeContact.fullName+'?')) deleteContact(activeContact).catch(err=>window.alert(err.message)); }}
                  className="rounded-xl border border-slate-200 p-2 text-rose-600 hover:bg-rose-50 dark:border-slate-700 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  title="Delete contact"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {activeContact.emails.map((email, idx) => (
                <div
                  key={`${email.value}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Mail className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase text-slate-400">{email.type}</p>
                      <a
                        href={`mailto:${email.value}`}
                        className="block truncate text-sm font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                      >
                        {email.value}
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(email.value)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    {copiedValue === email.value ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ))}

              {activeContact.phones.map((phone, idx) => (
                <div
                  key={`${phone.value}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 p-3.5 dark:border-slate-800"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Phone className="h-4 w-4 shrink-0 text-slate-400" />
                    <div className="min-w-0">
                      <p className="text-[11px] font-medium uppercase text-slate-400">{phone.type}</p>
                      <a
                        href={`tel:${phone.value}`}
                        className="block truncate text-sm font-medium text-slate-900 dark:text-slate-100"
                      >
                        {phone.value}
                      </a>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleCopy(phone.value)}
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
                  >
                    {copiedValue === phone.value ? (
                      <Check className="h-4 w-4 text-emerald-500" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                  </button>
                </div>
              ))}
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              {activeContact.address && (
                <div className="flex items-start gap-3 text-sm">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" />
                  <span className="text-slate-700 dark:text-slate-300">{activeContact.address}</span>
                </div>
              )}
              {activeContact.website && (
                <div className="flex items-center gap-3 text-sm">
                  <Globe className="h-4 w-4 shrink-0 text-slate-400" />
                  <a
                    href={activeContact.website}
                    target="_blank"
                    rel="noreferrer"
                    className="text-indigo-600 hover:underline dark:text-indigo-400"
                  >
                    {activeContact.website}
                  </a>
                </div>
              )}
              {activeContact.birthday && (
                <div className="flex items-center gap-3 text-sm">
                  <User className="h-4 w-4 shrink-0 text-slate-400" />
                  <span className="text-slate-700 dark:text-slate-300">
                    Birthday: {activeContact.birthday}
                  </span>
                </div>
              )}
              {activeContact.notes && (
                <div className="border-t border-slate-100 pt-3 text-sm text-slate-600 dark:border-slate-800 dark:text-slate-400">
                  {activeContact.notes}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-slate-400">
            <User className="mb-2 h-10 w-10 opacity-40" />
            <p className="text-sm">Select a contact or create a new one.</p>
          </div>
        )}
      </div>

      {isModalOpen && editingContact && (
        <ContactFormModal
          contact={editingContact}
          onClose={() => setIsModalOpen(false)}
          onSave={async (c) => {
            try { await saveContact(c); }
            catch(err) { window.alert(err instanceof Error ? err.message : 'Could not save contact.'); return; }
            setSelectedId(c.id);
            setIsModalOpen(false);
          }}
        />
      )}
    </div>
  );
};

interface ContactFormModalProps {
  contact: Contact;
  onClose: () => void;
  onSave: (c: Contact) => Promise<void>;
}

const ContactFormModal: React.FC<ContactFormModalProps> = ({ contact, onClose, onSave }) => {
  const { accent } = useApp();
  const accentStyle = ACCENT_CLASSES[accent];

  const [fullName, setFullName] = useState(contact.fullName);
  const [organization, setOrganization] = useState(contact.organization || '');
  const [title, setTitle] = useState(contact.title || '');
  const [emails, setEmails] = useState<ContactEmail[]>(
    contact.emails.length > 0 ? contact.emails : [{ type: 'work', value: '' }]
  );
  const [phones, setPhones] = useState<ContactPhone[]>(
    contact.phones.length > 0 ? contact.phones : [{ type: 'mobile', value: '' }]
  );
  const [address, setAddress] = useState(contact.address || '');
  const [birthday, setBirthday] = useState(contact.birthday || '');
  const [website, setWebsite] = useState(contact.website || '');
  const [groupsText, setGroupsText] = useState(contact.groups.join(', '));
  const [notes, setNotes] = useState(contact.notes || '');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parts = fullName.trim().split(/\s+/);
    await onSave({
      ...contact,
      fullName: fullName.trim() || 'Unnamed Contact',
      firstName: fullName===contact.fullName ? contact.firstName : parts[0] || '',
      lastName: fullName===contact.fullName ? contact.lastName : parts.slice(1).join(' ') || '',
      organization: organization.trim() || undefined,
      title: title.trim() || undefined,
      emails: emails.filter((em) => em.value.trim()),
      phones: phones.filter((ph) => ph.value.trim()),
      address: address.trim() || undefined,
      birthday: birthday.trim() || undefined,
      website: website.trim() || undefined,
      groups: groupsText
        .split(',')
        .map((g) => g.trim())
        .filter(Boolean),
      notes: notes.trim() || undefined,
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 dark:border-slate-800">
          <h3 className="text-base font-semibold">
            {contact.fullName ? 'Edit Contact' : 'New Contact'}
          </h3>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="max-h-[78vh] space-y-3.5 overflow-y-auto p-5 text-sm">
          <input
            type="text"
            placeholder="Full name *"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 font-medium outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Company / Org"
              value={organization}
              onChange={(e) => setOrganization(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="text"
              placeholder="Job Title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-500">Email</label>
            {emails.map((em, idx) => (
              <div key={idx} className="flex gap-2">
                <select
                  value={em.type}
                  onChange={(e) =>
                    setEmails((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, type: e.target.value as ContactEmail['type'] } : item
                      )
                    )
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="work">Work</option>
                  <option value="home">Home</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="email"
                  placeholder="email@example.com"
                  value={em.value}
                  onChange={(e) =>
                    setEmails((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                    )
                  }
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-slate-500">Phone</label>
            {phones.map((ph, idx) => (
              <div key={idx} className="flex gap-2">
                <select
                  value={ph.type}
                  onChange={(e) =>
                    setPhones((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, type: e.target.value as ContactPhone['type'] } : item
                      )
                    )
                  }
                  className="rounded-lg border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                >
                  <option value="mobile">Mobile</option>
                  <option value="work">Work</option>
                  <option value="home">Home</option>
                  <option value="other">Other</option>
                </select>
                <input
                  type="tel"
                  placeholder="+1 (555) 000-0000"
                  value={ph.value}
                  onChange={(e) =>
                    setPhones((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, value: e.target.value } : item))
                    )
                  }
                  className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-800"
                />
              </div>
            ))}
          </div>

          <input
            type="text"
            placeholder="Address"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none dark:border-slate-700 dark:bg-slate-800"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              type="date"
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 outline-none dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="url"
              placeholder="Website (https://...)"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              className="rounded-xl border border-slate-200 px-3 py-2 outline-none dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <input
            type="text"
            placeholder="Groups (comma-separated, e.g. Work, Family)"
            value={groupsText}
            onChange={(e) => setGroupsText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 outline-none dark:border-slate-700 dark:bg-slate-800"
          />
          <textarea
            rows={2}
            placeholder="Notes..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="w-full rounded-xl border border-slate-200 p-3 outline-none dark:border-slate-700 dark:bg-slate-800"
          />

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3 dark:border-slate-800">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg px-4 py-2 font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              className={`rounded-lg px-4 py-2 font-medium text-white ${accentStyle.bg} ${accentStyle.bgHover}`}
            >
              Save Contact
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
