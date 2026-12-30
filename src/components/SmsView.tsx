import { useMemo, useState } from 'react';
import { Phone, Plus, Send, Trash2, X } from 'lucide-react';
import type { Contact, SimAccount, SipAccount, SmsThread } from '../types/prodialer';
import type { Translations } from '../data/i18n';
import { formatTimeShort, getInitials } from '../utils/format';

interface SmsViewProps {
  t: Translations;
  threads: SmsThread[];
  contacts: Contact[];
  simAccounts: SimAccount[];
  sipAccounts: SipAccount[];
  activeThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  onSendMessage: (threadId: string, body: string, accountId: string) => void;
  onStartNewThread: (phone: string, body: string, accountId: string) => void;
  onSimulateReply: (threadId: string) => void;
  onDeleteThread: (threadId: string) => void;
  onPlaceCall: (number: string, accountId: string) => void;
}

export function SmsView({
  t,
  threads,
  contacts,
  simAccounts,
  sipAccounts,
  activeThreadId,
  onSelectThread,
  onSendMessage,
  onStartNewThread,
  onSimulateReply,
  onDeleteThread,
  onPlaceCall,
}: SmsViewProps) {
  const [draft, setDraft] = useState('');
  const [senderId, setSenderId] = useState('sim-1');
  const [showNew, setShowNew] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [newBody, setNewBody] = useState('');

  const senderOptions = useMemo(() => {
    const sims = simAccounts.filter((s) => s.enabled).map((s) => ({
      id: s.id,
      label: `${s.label} (${s.carrier})`,
    }));
    const sips = sipAccounts
      .filter((s) => s.enabled && s.supportsSms && s.status === 'registered')
      .map((s) => ({
        id: s.id,
        label: `${s.shortLabel} (SIP MESSAGE)`,
      }));
    return [...sims, ...sips];
  }, [simAccounts, sipAccounts]);

  const activeThread =
    threads.find((th) => th.id === activeThreadId) ?? threads[0] ?? null;

  const handleSend = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim()) return;
    onSendMessage(activeThread.id, draft.trim(), senderId);
    setDraft('');
  };

  const handleCreateThread = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPhone.trim() || !newBody.trim()) return;
    onStartNewThread(newPhone.trim(), newBody.trim(), senderId);
    setNewPhone('');
    setNewBody('');
    setShowNew(false);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-[#0B1526] dark:text-[#F1F5F9]">
            {t.sms.title}
          </h1>
          <p className="text-xs text-[#52647D] dark:text-[#94A3B8] mt-0.5">
            Native SIM SMS & supported SIP messaging
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNew(true)}
          className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors whitespace-nowrap"
        >
          <Plus className="w-4 h-4" />
          {t.sms.newMessage}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Threads List */}
        <section className="lg:col-span-4 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-4">
          {threads.length === 0 ? (
            <p className="text-sm text-[#52647D] dark:text-[#94A3B8] py-12 text-center">
              {t.sms.noThreads}
            </p>
          ) : (
            <div className="divide-y divide-[#D8E2EE] dark:divide-[#1E2E4A]">
              {threads.map((thr) => {
                const last = thr.messages[thr.messages.length - 1];
                const isSelected = activeThread?.id === thr.id;
                return (
                  <button
                    key={thr.id}
                    type="button"
                    onClick={() => onSelectThread(thr.id)}
                    className={`w-full py-3.5 px-3 text-left rounded-xl transition-colors flex items-start gap-3 ${
                      isSelected
                        ? 'bg-[#EBF1F8] dark:bg-[#111D33]'
                        : 'hover:bg-[#F4F7FB] dark:hover:bg-[#111D33]/50'
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-[#0F2744] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                      {getInitials(thr.contactName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                          {thr.contactName}
                        </span>
                        <span className="text-[11px] font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8] shrink-0">
                          {formatTimeShort(thr.lastMessageAt)}
                        </span>
                      </div>
                      <p className="text-xs text-[#52647D] dark:text-[#94A3B8] truncate mt-0.5">
                        {last?.body ?? ''}
                      </p>
                      {thr.unreadCount > 0 && (
                        <div className="text-[11px] font-semibold text-[#2563EB] dark:text-[#60A5FA] mt-1">
                          {thr.unreadCount} unread
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Active Conversation */}
        <section className="lg:col-span-8 bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl flex flex-col min-h-[480px]">
          {activeThread ? (
            <>
              <div className="px-5 py-4 border-b border-[#D8E2EE] dark:border-[#1E2E4A] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-[#0B1526] dark:text-[#F1F5F9] truncate">
                    {activeThread.contactName}
                  </h2>
                  <p className="text-xs font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8]">
                    {activeThread.phoneNumber}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onSimulateReply(activeThread.id)}
                    className="px-3 min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-xs font-medium text-[#0B1526] dark:text-[#E2E8F0] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33] whitespace-nowrap"
                  >
                    {t.sms.simulateReply}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPlaceCall(activeThread.phoneNumber, senderId)}
                    className="min-w-[38px] min-h-[38px] rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white flex items-center justify-center"
                    aria-label="Call contact"
                  >
                    <Phone className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onDeleteThread(activeThread.id)}
                    className="min-w-[38px] min-h-[38px] rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 flex items-center justify-center"
                    aria-label="Delete conversation"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[380px]">
                {activeThread.messages.map((msg) => {
                  const isOut = msg.direction === 'outgoing';
                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className={`max-w-[82%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                          isOut
                            ? 'bg-[#2563EB] text-white rounded-br-sm'
                            : 'bg-[#F4F7FB] dark:bg-[#111D33] text-[#0B1526] dark:text-[#F1F5F9] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-bl-sm'
                        }`}
                      >
                        {msg.body}
                      </div>
                      <span className="text-[11px] font-mono tabular-nums text-[#52647D] dark:text-[#94A3B8] mt-1 px-1">
                        {msg.accountLabel} · {formatTimeShort(msg.timestamp)} · {msg.status}
                      </span>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={handleSend}
                className="p-4 border-t border-[#D8E2EE] dark:border-[#1E2E4A] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs text-[#52647D] dark:text-[#94A3B8]">Send via</span>
                  <select
                    value={senderId}
                    onChange={(e) => setSenderId(e.target.value)}
                    aria-label="Select SMS sender account"
                    className="h-8 px-2.5 text-xs rounded-lg bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-[#0B1526] dark:text-[#F1F5F9]"
                  >
                    {senderOptions.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={t.sms.typeMessage}
                    className="flex-1 h-11 px-4 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9] placeholder:text-[#94A3B8]"
                  />
                  <button
                    type="submit"
                    disabled={!draft.trim()}
                    className="h-11 px-5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-40 text-white text-sm font-semibold flex items-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <Send className="w-4 h-4" />
                    {t.sms.send}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="flex-1 flex items-center justify-center p-10 text-sm text-[#52647D] dark:text-[#94A3B8]">
              {t.sms.noThreads}
            </div>
          )}
        </section>
      </div>

      {/* New Message Modal */}
      {showNew && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleCreateThread}
            className="w-full max-w-md bg-white dark:bg-[#0C1424] border border-[#D8E2EE] dark:border-[#1E2E4A] rounded-2xl p-6 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#0B1526] dark:text-[#F1F5F9]">
                {t.sms.newMessage}
              </h2>
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="min-w-[38px] min-h-[38px] rounded-lg flex items-center justify-center text-[#52647D] dark:text-[#94A3B8] hover:bg-[#EBF1F8] dark:hover:bg-[#111D33]"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                Recipient Number
              </label>
              <input
                type="tel"
                required
                list="prodialer-contacts-list"
                value={newPhone}
                onChange={(e) => setNewPhone(e.target.value)}
                placeholder="+880 17XX-XXXXXX"
                className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-mono text-[#0B1526] dark:text-[#F1F5F9]"
              />
              <datalist id="prodialer-contacts-list">
                {contacts.map((c) => (
                  <option key={c.id} value={c.phone}>
                    {c.name}
                  </option>
                ))}
              </datalist>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                Sender Account
              </label>
              <select
                value={senderId}
                onChange={(e) => setSenderId(e.target.value)}
                className="w-full h-11 px-3 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
              >
                {senderOptions.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#52647D] dark:text-[#94A3B8] mb-1">
                Message
              </label>
              <textarea
                rows={3}
                required
                value={newBody}
                onChange={(e) => setNewBody(e.target.value)}
                className="w-full px-3 py-2.5 rounded-xl bg-[#F4F7FB] dark:bg-[#060B14] border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm text-[#0B1526] dark:text-[#F1F5F9]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowNew(false)}
                className="px-4 h-11 rounded-xl border border-[#D8E2EE] dark:border-[#1E2E4A] text-sm font-medium text-[#0B1526] dark:text-[#E2E8F0]"
              >
                {t.common.cancel}
              </button>
              <button
                type="submit"
                className="px-5 h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold"
              >
                {t.sms.send}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
