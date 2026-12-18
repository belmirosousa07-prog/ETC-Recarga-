import { AlertTriangle, Megaphone, Sparkles } from 'lucide-react';
import { useStore } from '../contexts/StoreContext';

export function GlobalNoticeBanner() {
  const { settings, announcements } = useStore();
  const activeAnnouncements = announcements.filter((a) => a.active);
  const hasGlobalNotice = Boolean(settings.globalNoticeText && settings.globalNoticeText.trim());

  if (!hasGlobalNotice && activeAnnouncements.length === 0) return null;

  return (
    <div className="w-full space-y-px border-b border-white/[0.08] bg-[#061129]">
      {hasGlobalNotice && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-center gap-2 text-xs text-cyan-100 text-center">
          <Megaphone className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
          <span className="font-medium">{settings.globalNoticeText}</span>
        </div>
      )}
      {activeAnnouncements.map((item) => {
        const isWarn = item.severity === 'warning';
        const isPromo = item.severity === 'promo';
        return (
          <div
            key={item.id}
            className={`px-4 sm:px-6 py-2 text-xs text-center flex items-center justify-center gap-2 ${
              isWarn
                ? 'bg-amber-500/15 text-amber-100'
                : isPromo
                  ? 'bg-emerald-500/12 text-emerald-100'
                  : 'bg-electric-500/12 text-sky-100'
            }`}
          >
            {isWarn ? (
              <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            ) : isPromo ? (
              <Sparkles className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
            ) : (
              <Megaphone className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            )}
            <span>
              <strong className="font-semibold">{item.title}:</strong> {item.message}
            </span>
          </div>
        );
      })}
    </div>
  );
}
