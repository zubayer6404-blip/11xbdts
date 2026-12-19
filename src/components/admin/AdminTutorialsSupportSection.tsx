import React, { useState } from 'react';
import {
  Video,
  Plus,
  Trash2,
  ExternalLink,
  MessageSquare,
  Send,
} from 'lucide-react';
import { SupportTicket, SiteSettings, TutorialGuide } from '../../types';
import { buildWhatsAppHref, buildTelegramHref } from './adminTypes';

interface AdminTutorialsSectionProps {
  tutorials: TutorialGuide[];
  onSaveTutorials: (next: TutorialGuide[]) => Promise<void>;
}

export const AdminTutorialsSection: React.FC<AdminTutorialsSectionProps> = ({
  tutorials,
  onSaveTutorials,
}) => {
  const [title, setTitle] = useState('');
  const [videoUrl, setVideoUrl] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || !title.trim() || !videoUrl.trim()) return;
    setSaving(true);
    try {
      const nextItem: TutorialGuide = {
        id: 'tut_' + Date.now(),
        title: title.trim(),
        description: description.trim(),
        videoUrl: videoUrl.trim(),
      };
      await onSaveTutorials([nextItem, ...tutorials].slice(0, 20));
      setTitle('');
      setVideoUrl('');
      setDescription('');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-5 flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/25 text-amber-300 flex items-center justify-center shrink-0">
          <Video className="w-5 h-5" />
        </div>
        <div>
          <h2 className="text-base font-black text-white">ভিডিও গাইড (Tutorials)</h2>
          <p className="text-xs text-slate-400">
            সাপোর্ট পেজে ইউজারদের জন্য ডিপোজিট, উইথড্র ও গেম খেলার ভিডিও টিউটোরিয়াল যোগ করুন।
          </p>
        </div>
      </div>

      <form
        onSubmit={handleAdd}
        className="bg-[#111622] border border-amber-500/25 rounded-2xl p-4 sm:p-5 space-y-3"
      >
        <h3 className="text-sm font-black text-amber-300">নতুন ভিডিও গাইড যোগ করুন</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-1">
            <label className="font-bold text-slate-300">ভিডিওর শিরোনাম *</label>
            <input
              type="text"
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="যেমন: কীভাবে সহজে ডিপোজিট করবেন"
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="font-bold text-slate-300">ভিডিও লিংক (YouTube / Drive / URL) *</label>
            <input
              type="url"
              required
              maxLength={300}
              value={videoUrl}
              onChange={(e) => setVideoUrl(e.target.value)}
              placeholder="https://youtube.com/watch?v=..."
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white font-mono"
            />
          </div>
          <div className="sm:col-span-2 space-y-1">
            <label className="font-bold text-slate-300">সংক্ষিপ্ত নির্দেশনা</label>
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="ধাপে ধাপে ভিডিও নির্দেশনা দেখুন..."
              className="w-full h-10 rounded-xl bg-[#0A0E17] border border-white/15 px-3 text-white"
            />
          </div>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FCD34D] to-[#D97706] text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{saving ? 'সেভ হচ্ছে...' : 'ভিডিও গাইড যোগ করুন'}</span>
        </button>
      </form>

      <div className="bg-[#111622] border border-white/10 rounded-2xl p-4 space-y-3">
        {tutorials.length === 0 ? (
          <p className="text-xs text-slate-400 py-6 text-center">কোনো ভিডিও গাইড যোগ করা হয়নি।</p>
        ) : (
          <div className="divide-y divide-white/10">
            {tutorials.map((tut) => (
              <div
                key={tut.id}
                className="py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-black text-white">{tut.title}</div>
                  {tut.description && (
                    <div className="text-slate-400 mt-0.5">{tut.description}</div>
                  )}
                  <a
                    href={tut.videoUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-amber-300 font-mono text-[11px] mt-1 hover:underline"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>{tut.videoUrl}</span>
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => onSaveTutorials(tutorials.filter((t) => t.id !== tut.id))}
                  className="p-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

interface AdminSupportSectionProps {
  tickets: SupportTicket[];
  siteSettings: SiteSettings;
  onGoSettings: () => void;
  onToggleStatus: (ticket: SupportTicket) => void;
  onDeleteTicket: (ticketId: string) => void;
}

export const AdminSupportSection: React.FC<AdminSupportSectionProps> = ({
  tickets,
  siteSettings,
  onGoSettings,
  onToggleStatus,
  onDeleteTicket,
}) => {
  const openCount = tickets.filter((t) => t.status === 'OPEN').length;

  return (
    <div className="space-y-4">
      <div className="bg-[#111622] border border-amber-500/20 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="space-y-0.5">
          <div className="font-black text-amber-300">
            লাইভ সাপোর্ট চ্যানেল: হোয়াটসঅ্যাপ {siteSettings.whatsappNumber} · টেলিগ্রাম {siteSettings.telegramSupport}
          </div>
          <div className="text-slate-400">
            হটলাইন: {siteSettings.supportPhone} ({siteSettings.supportHours})
          </div>
        </div>
        <button
          type="button"
          onClick={onGoSettings}
          className="px-3 py-1.5 rounded-xl bg-white/8 hover:bg-white/15 border border-white/10 text-amber-200 font-bold cursor-pointer"
        >
          সাপোর্ট নম্বর সেটিং
        </button>
      </div>

      <div className="bg-[#111622] border border-white/10 rounded-2xl p-5 shadow-md space-y-3">
        <h2 className="text-sm font-black text-amber-300 flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-amber-400" />
          <span>কাস্টমার সাপোর্ট বার্তা ({openCount} নতুন)</span>
        </h2>

        {tickets.length === 0 ? (
          <p className="text-xs text-slate-400 py-4 text-center">এখনো কোনো সাপোর্ট বার্তা আসেনি।</p>
        ) : (
          <div className="divide-y divide-white/10">
            {tickets.map((ticket) => {
              const alertText = `[${siteSettings.siteName}] সাপোর্ট বার্তা (${ticket.username}${ticket.phone ? ` / ${ticket.phone}` : ''}): ${ticket.message}`;
              return (
                <div
                  key={ticket.id}
                  className="py-3 flex flex-wrap items-start justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 max-w-2xl">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-slate-100">{ticket.username}</span>
                      {ticket.phone && (
                        <span className="text-[11px] text-amber-300 font-mono">
                          {ticket.phone}
                        </span>
                      )}
                      <span
                        className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                          ticket.status === 'RESOLVED'
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-400/25'
                            : 'bg-amber-500/15 text-amber-300 border border-amber-400/25'
                        }`}
                      >
                        {ticket.status === 'RESOLVED' ? 'সমাধান হয়েছে' : 'নতুন'}
                      </span>
                      <span className="text-[11px] text-slate-500">{ticket.date}</span>
                    </div>
                    <p className="text-slate-300 leading-relaxed whitespace-pre-wrap">
                      {ticket.message}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {ticket.phone && (
                      <a
                        href={buildWhatsAppHref(
                          ticket.phone,
                          `হ্যালো ${ticket.username}, ${siteSettings.siteName} সাপোর্ট থেকে বলছি...`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 font-bold"
                      >
                        WA রিপ্লাই
                      </a>
                    )}
                    {siteSettings.notifyOnSupport &&
                      siteSettings.notifyTelegramEnabled &&
                      siteSettings.notifyTelegramTarget.trim() && (
                        <a
                          href={buildTelegramHref(siteSettings.notifyTelegramTarget, alertText)}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="px-2.5 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/30 text-sky-300 font-bold inline-flex items-center gap-1"
                        >
                          <Send className="w-3 h-3" /> TG
                        </a>
                      )}
                    <button
                      type="button"
                      onClick={() => onToggleStatus(ticket)}
                      className="px-2.5 py-1.5 rounded-lg bg-white/8 hover:bg-white/15 border border-white/10 text-amber-200 font-bold cursor-pointer"
                    >
                      {ticket.status === 'OPEN' ? 'সমাধান হয়েছে' : 'পুনরায় খুলুন'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteTicket(ticket.id)}
                      className="p-1.5 rounded-lg bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 cursor-pointer"
                      title="ডিলিট"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
