import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  Mail,
  MessageSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type {
  CallRecord,
  Contact,
  SimAccount,
  SipAccount,
} from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { formatDuration, formatTimeShort, getInitials, normalizePhone } from '../utils/format';
import {
  detectIptspFromNumber,
  getOperatorBadgeGradient,
  getOperatorMonogram,
  getVerificationLabel,
} from '../utils/bdIptspMatcher';
import { detectBangladeshOperator } from '../data/countryCodes';

interface ContactsViewProps {
  t: Translations;
  contacts: Contact[];
  callHistory: CallRecord[];
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  pendingPhoneForNewContact: string | null;
  onConsumePendingPhone: () => void;
  onAddContact: (data: Omit<Contact, 'id' | 'createdAt' | 'syncedFromDevice'>) => void;
  onUpdateContact: (contact: Contact) => void;
  onDeleteContact: (contactId: string) => void;
  onToggleFavorite: (contactId: string) => void;
  onSyncContacts: () => void;
  onPlaceCall: (number: string, accountId: string, contact?: Contact) => void;
  onOpenSms: (number: string, contact?: Contact) => void;
}

interface ContactFormState {
  name: string;
  phone: string;
  secondaryPhone: string;
  company: string;
  role: string;
  email: string;
  notes: string;
  favorite: boolean;
}

const EMPTY_FORM: ContactFormState = {
  name: '',
  phone: '',
  secondaryPhone: '',
  company: '',
  role: '',
  email: '',
  notes: '',
  favorite: false,
};

export function ContactsView({
  t,
  contacts,
  callHistory,
  simAccounts,
  sipAccounts,
  pendingPhoneForNewContact,
  onConsumePendingPhone,
  onAddContact,
  onUpdateContact,
  onDeleteContact,
  onToggleFavorite,
  onSyncContacts,
  onPlaceCall,
  onOpenSms,
}: ContactsViewProps) {
  const [filter, setFilter] = useState<'all' | 'favorites'>('all');
  const [search, setSearch] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(contacts[0]?.id ?? null);
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [showForm, setShowForm] = useState(Boolean(pendingPhoneForNewContact));
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<ContactFormState>(() =>
    pendingPhoneForNewContact ? { ...EMPTY_FORM, phone: pendingPhoneForNewContact } : EMPTY_FORM
  );
  const [formError, setFormError] = useState('');
  const [visibleCount, setVisibleCount] = useState(80);

  useEffect(() => {
    if (pendingPhoneForNewContact) {
      setForm({ ...EMPTY_FORM, phone: pendingPhoneForNewContact });
      setEditingContact(null);
      setFormError('');
      setShowForm(true);
      onConsumePendingPhone();
    }
  }, [pendingPhoneForNewContact, onConsumePendingPhone]);

  useEffect(() => {
    setVisibleCount(80);
  }, [filter, search]);

  const favoritesCount = useMemo(
    () => contacts.filter((c) => c.favorite).length,
    [contacts]
  );

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const digits = normalizePhone(q);
    return contacts
      .filter((c) => (filter === 'favorites' ? c.favorite : true))
      .filter((c) => {
        if (!q) return true;
        return (
          (c.name || '').toLowerCase().includes(q) ||
          (c.company?.toLowerCase().includes(q) ?? false) ||
          (c.email?.toLowerCase().includes(q) ?? false) ||
          (digits.length > 0 && normalizePhone(c.phone || '').includes(digits))
        );
      })
      .slice()
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [contacts, filter, search]);

  const visibleContacts = useMemo(
    () => filteredContacts.slice(0, visibleCount),
    [filteredContacts, visibleCount]
  );

  const selectedContact =
    contacts.find((c) => c.id === selectedId) ?? filteredContacts[0] ?? null;

  const contactCalls = useMemo(() => {
    if (!selectedContact) return [];
    const targetDigits = normalizePhone(selectedContact.phone);
    return callHistory
      .filter(
        (r) =>
          r.contactId === selectedContact.id ||
          (targetDigits.length > 4 && normalizePhone(r.phoneNumber) === targetDigits)
      )
      .slice(0, 5);
  }, [callHistory, selectedContact]);

  const callableAccounts = useMemo(() => {
    const sims = simAccounts.filter((s) => s.enabled).map((s) => ({
      id: s.id,
      label: s.label,
      available: s.signalStrength > 0,
    }));
    const sips = sipAccounts.filter((s) => s.enabled).map((s) => ({
      id: s.id,
      label: s.shortLabel,
      available: s.status === 'registered',
    }));
    return [...sims, ...sips].slice(0, 4);
  }, [simAccounts, sipAccounts]);

  const openAdd = () => {
    setEditingContact(null);
    setForm(EMPTY_FORM);
    setFormError('');
    setShowForm(true);
  };

  const openEdit = (contact: Contact) => {
    setEditingContact(contact);
    setForm({
      name: contact.name,
      phone: contact.phone,
      secondaryPhone: contact.secondaryPhone ?? '',
      company: contact.company ?? '',
      role: contact.role ?? '',
      email: contact.email ?? '',
      notes: contact.notes ?? '',
      favorite: contact.favorite,
    });
    setFormError('');
    setShowForm(true);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.phone.trim()) {
      setFormError('Name and primary phone number are required.');
      return;
    }
    if (editingContact) {
      onUpdateContact({
        ...editingContact,
        name: form.name.trim(),
        phone: form.phone.trim(),
        secondaryPhone: form.secondaryPhone.trim() || undefined,
        company: form.company.trim() || undefined,
        role: form.role.trim() || undefined,
        email: form.email.trim() || undefined,
        notes: form.notes.trim() || undefined,
        favorite: form.favorite,
      });
      setSelectedId(editingContact.id);
    } else {
      onAddContact({
        name: form.name.trim(),
        phone: form.phone.trim(),
        secondaryPhone: form.secondaryPhone.trim() || undefined,
        company: form.company.trim() || undefined,
        role: form.role.trim() || undefined,
        email: form.email.trim() || undefined,
        notes: form.notes.trim() || undefined,
        favorite: form.favorite,
      });
    }
    setShowForm(false);
    setEditingContact(null);
    setForm(EMPTY_FORM);
    onConsumePendingPhone();
  };

  return (
    <div className="space-y-5">
      {/* Header Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {t.contacts.title}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5 tabular-nums">
            {contacts.length} total · {favoritesCount} favorites
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onSyncContacts}
            className="pd-glass inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] text-xs font-medium rounded-xl text-[#0B1220] dark:text-white hover:border-[var(--pd-accent)] transition-colors whitespace-nowrap cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t.contacts.syncDevice}
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="pd-glass-btn-primary inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] text-xs font-semibold rounded-xl text-white transition-transform duration-150 active:scale-[0.97] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.contacts.addContact}
          </button>
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* List Column */}
        <section className="pd-glass lg:col-span-5 rounded-3xl p-4 sm:p-5">
          <div className="flex items-center gap-2 mb-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 dark:text-[#AAB7CC] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={`${t.common.search}...`}
                className="pd-glass-input w-full h-11 pl-9 pr-3 text-sm rounded-2xl text-[#0B1220] dark:text-white placeholder:text-slate-400 dark:placeholder:text-[#AAB7CC]/70"
              />
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="pd-glass-subtle flex items-center gap-1 p-1 rounded-2xl mb-4">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`flex-1 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'all'
                  ? 'pd-glass-btn-primary text-white'
                  : 'text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white'
              }`}
            >
              {t.contacts.allContacts}
            </button>
            <button
              type="button"
              onClick={() => setFilter('favorites')}
              className={`flex-1 py-2 text-xs font-medium rounded-xl transition-colors whitespace-nowrap cursor-pointer ${
                filter === 'favorites'
                  ? 'pd-glass-btn-primary text-white'
                  : 'text-slate-600 dark:text-[#AAB7CC] hover:text-[#0B1220] dark:hover:text-white'
              }`}
            >
              {t.common.favorites}
            </button>
          </div>

          {filteredContacts.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-10 text-center">
              {t.contacts.noContacts}
            </p>
          ) : (
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] max-h-[540px] overflow-y-auto pr-1">
              {visibleContacts.map((contact) => {
                const isSelected = selectedContact?.id === contact.id;
                return (
                  <button
                    key={contact.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(contact.id);
                      setConfirmDeleteId(null);
                    }}
                    className={`w-full py-3 px-2.5 flex items-center gap-3 text-left rounded-xl transition-colors ${
                      isSelected
                        ? 'bg-[#EBF1F8] dark:bg-[#111D33]'
                        : 'hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]/60'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(contact.name)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {contact.name}
                        </span>
                        {contact.favorite && (
                          <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500 shrink-0" />
                        )}
                      </div>
                      <div className="text-xs font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8] truncate">
                        {contact.phone}
                      </div>
                    </div>
                  </button>
                );
              })}
              {filteredContacts.length > visibleCount && (
                <div className="py-3 flex justify-center">
                  <button
                    type="button"
                    onClick={() =>
                      setVisibleCount((prev) => Math.min(prev + 80, filteredContacts.length))
                    }
                    className="px-4 h-9 rounded-full bg-[#F4F7FB] dark:bg-[#111D33] border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-semibold text-[var(--pd-accent)] touch-manipulation"
                  >
                    Load more ({filteredContacts.length - visibleCount} left)
                  </button>
                </div>
              )}
            </div>
          )}
        </section>

        {/* Detail Column */}
        <section className="pd-glass lg:col-span-7 rounded-3xl p-5 sm:p-6">
          {selectedContact ? (
            <div className="space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="w-16 h-16 rounded-2xl bg-[#0F2744] text-white text-lg font-bold flex items-center justify-center shrink-0">
                    {getInitials(selectedContact.name)}
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-xl font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                      {selectedContact.name}
                    </h2>
                    <p className="text-sm text-[#52647D] dark:text-[#94A3B8] truncate">
                      {[selectedContact.role, selectedContact.company].filter(Boolean).join(' · ') ||
                        (selectedContact.syncedFromDevice ? 'Synced contact' : 'Local contact')}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleFavorite(selectedContact.id)}
                    aria-label="Toggle favorite"
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] transition-colors"
                  >
                    <Star
                      className={`w-4 h-4 ${
                        selectedContact.favorite
                          ? 'text-amber-500 fill-amber-500'
                          : 'text-[#52647D] dark:text-[#94A3B8]'
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEdit(selectedContact)}
                    aria-label="Edit contact"
                    className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] transition-colors"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {confirmDeleteId === selectedContact.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeleteContact(selectedContact.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-3 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 transition-colors whitespace-nowrap"
                    >
                      Confirm Delete
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(selectedContact.id)}
                      aria-label="Delete contact"
                      className="min-w-[40px] min-h-[40px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-center text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Direct Call via SIM/SIP */}
              <div>
                <div className="text-xs text-[#52647D] dark:text-[#94A3B8] mb-2">
                  {t.contacts.callWith}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {callableAccounts.map((acc) => (
                    <button
                      key={acc.id}
                      type="button"
                      onClick={() => onPlaceCall(selectedContact.phone, acc.id, selectedContact)}
                      className="h-11 px-3 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      {acc.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => onOpenSms(selectedContact.phone, selectedContact)}
                    className="h-11 px-3 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    {t.common.message}
                  </button>
                </div>
              </div>

              {/* Info Rows */}
              <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A] border-t border-b border-[#D8E2EE] dark:border-[#1E2E4A]">
                <div className="py-3.5 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">Primary Phone</div>
                    <div className="text-sm font-mono tabular-nums font-medium text-[#0B1526] dark:text-[#F1F5F9] mt-0.5">
                      {selectedContact.phone}
                    </div>
                  </div>
                </div>
                {selectedContact.secondaryPhone && (
                  <div className="py-3.5">
                    <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">Secondary Phone</div>
                    <div className="text-sm font-mono tabular-nums font-medium text-[#0B1526] dark:text-[#F1F5F9] mt-0.5">
                      {selectedContact.secondaryPhone}
                    </div>
                  </div>
                )}
                {selectedContact.email && (
                  <div className="py-3.5 flex items-center gap-2.5">
                    <Mail className="w-4 h-4 text-[#52647D] dark:text-[#94A3B8] shrink-0" />
                    <span className="text-sm text-[#0B1526] dark:text-[#F1F5F9] truncate">
                      {selectedContact.email}
                    </span>
                  </div>
                )}
                {selectedContact.company && (
                  <div className="py-3.5 flex items-center gap-2.5">
                    <Building2 className="w-4 h-4 text-[#52647D] dark:text-[#94A3B8] shrink-0" />
                    <span className="text-sm text-[#0B1526] dark:text-[#F1F5F9]">
                      {selectedContact.company}
                    </span>
                  </div>
                )}
                {selectedContact.notes && (
                  <div className="py-3.5">
                    <div className="text-xs text-[#52647D] dark:text-[#94A3B8]">Notes</div>
                    <p className="text-sm text-[#0B1526] dark:text-[#E2E8F0] mt-1">
                      {selectedContact.notes}
                    </p>
                  </div>
                )}
              </div>

              {/* Operator Information Section */}
              {(() => {
                const iptsp = detectIptspFromNumber(selectedContact.phone);
                const bdOp = detectBangladeshOperator(selectedContact.phone);
                if (iptsp.status === 'none' && !bdOp) return null;
                const verInfo =
                  iptsp.status === 'matched' && iptsp.operator
                    ? getVerificationLabel(iptsp.operator.verificationStatus, 'en')
                    : null;
                return (
                  <div className="rounded-2xl bg-[#F4F7FB]/85 dark:bg-[#0B1526]/55 border border-[#D8E2EE] dark:border-[#1E2E4A] p-4 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-xs font-bold uppercase tracking-wide text-[#52647D] dark:text-[#94A3B8]">
                        Operator Information
                      </h3>
                      {verInfo && (
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold border ${verInfo.toneClass}`}
                        >
                          <ShieldCheck className="w-3 h-3" />
                          {verInfo.label}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl bg-gradient-to-br ${
                          iptsp.status === 'matched' && iptsp.operator
                            ? getOperatorBadgeGradient(iptsp.operator.companyId)
                            : iptsp.status === 'ambiguous'
                            ? 'from-amber-500 to-orange-500'
                            : iptsp.status === 'unknown_iptsp'
                            ? 'from-slate-500 to-slate-600'
                            : 'from-blue-600 to-cyan-500'
                        } text-white text-xs font-bold flex items-center justify-center shrink-0`}
                      >
                        {iptsp.status === 'matched' && iptsp.operator ? (
                          getOperatorMonogram(iptsp.operator.companyName)
                        ) : iptsp.status === 'ambiguous' || iptsp.status === 'unknown_iptsp' ? (
                          <AlertTriangle className="w-4 h-4" />
                        ) : (
                          bdOp?.shortName.slice(0, 2).toUpperCase() || 'BD'
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {iptsp.status === 'matched' && iptsp.operator
                            ? iptsp.operator.companyName
                            : iptsp.status === 'ambiguous'
                            ? 'Ambiguous Operator'
                            : iptsp.status === 'unknown_iptsp'
                            ? 'Unknown Operator'
                            : bdOp?.name}
                        </div>
                        {iptsp.status === 'matched' && iptsp.operator && (
                          <div className="text-xs text-[#52647D] dark:text-[#94A3B8] truncate">
                            {iptsp.operator.brandName} · {iptsp.operator.city}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs pt-1">
                      <div>
                        <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                          Prefix Code
                        </div>
                        <div className="font-mono font-bold text-[var(--pd-accent)] dark:text-blue-300 mt-0.5">
                          {iptsp.matchedPrefix ?? selectedContact.phone.replace(/[^0-9]/g, '').slice(0, 3)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                          Number Type
                        </div>
                        <div className="font-semibold text-[#0B1526] dark:text-[#E2E8F0] mt-0.5">
                          {iptsp.status !== 'none'
                            ? 'Bangladesh IPTSP'
                            : bdOp?.category === 'mobile'
                            ? 'Mobile SIM'
                            : bdOp?.category === 'landline'
                            ? 'PSTN Landline'
                            : 'Special / Hotline'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] text-[#52647D] dark:text-[#94A3B8]">
                          Country
                        </div>
                        <div className="font-semibold text-[#0B1526] dark:text-[#E2E8F0] mt-0.5">
                          Bangladesh (+880)
                        </div>
                      </div>
                    </div>

                    {iptsp.portabilityWarning && (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-200 leading-snug">
                        {iptsp.portabilityWarning}
                      </div>
                    )}
                    {iptsp.status === 'matched' && iptsp.operator && (
                      <div className="text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        Source: {iptsp.operator.dataSource}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Contact Call History */}
              <div>
                <h3 className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] mb-3">
                  Recent Activity
                </h3>
                {contactCalls.length === 0 ? (
                  <p className="text-xs text-[#52647D] dark:text-[#94A3B8]">
                    No recent calls with this contact.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {contactCalls.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between text-xs py-2 border-b border-[#D8E2EE]/70 dark:border-[#1E2E4A]/70 last:border-0"
                      >
                        <span className="text-[#0B1526] dark:text-[#E2E8F0] capitalize">
                          {rec.type} · {rec.accountLabel}
                        </span>
                        <span className="font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8]">
                          {formatTimeShort(rec.timestamp)}
                          {rec.durationSec > 0 ? ` · ${formatDuration(rec.durationSec)}` : ''}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="py-16 text-center text-sm text-[#52647D] dark:text-[#94A3B8]">
              {t.contacts.noContacts}
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Contact Modal */}
      {showForm && (
        <div
          className="fixed inset-0 z-50 bg-[#060B14]/55 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleSubmit}
            className="pd-glass-strong pd-animate-in w-full max-w-lg rounded-3xl p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {editingContact ? t.contacts.editContact : t.contacts.addContact}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  onConsumePendingPhone();
                }}
                className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">{formError}</p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Full Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Secondary Phone
                </label>
                <input
                  type="tel"
                  value={form.secondaryPhone}
                  onChange={(e) => setForm({ ...form, secondaryPhone: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Company
                </label>
                <input
                  type="text"
                  value={form.company}
                  onChange={(e) => setForm({ ...form, company: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Role
                </label>
                <input
                  type="text"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                  Notes
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2.5 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
                />
              </div>
              <label className="sm:col-span-2 flex items-center gap-2.5 cursor-pointer select-none pt-1">
                <input
                  type="checkbox"
                  checked={form.favorite}
                  onChange={(e) => setForm({ ...form, favorite: e.target.checked })}
                  className="w-4 h-4 accent-[#2563EB]"
                />
                <span className="text-sm text-[#0B1526] dark:text-[#E2E8F0]">
                  Add to Favorites
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  onConsumePendingPhone();
                }}
                className="px-4 h-11 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33]"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
              >
                {t.common.save}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
