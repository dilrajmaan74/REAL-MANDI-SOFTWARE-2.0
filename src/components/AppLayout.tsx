import React, {useState} from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Banknote,
  BellRing,
  BookOpen,
  Calendar,
  Download,
  FileBarChart,
  FileText,
  Gavel,
  HandCoins,
  HardHat,
  LayoutDashboard,
  Lock,
  Menu,
  Package,
  PackageCheck,
  Scale,
  Settings,
  Truck,
  Users,
  Wallet,
  Wheat,
  X,
  Zap,
} from 'lucide-react';
import {ALL_CROPS, useCrop, type CropFilter} from '../lib/cropContext';
import {TEXT} from '../lib/i18n';
import type {Firm, Lang, ModuleKey, SeasonRecord} from '../types/mandi';
import {FirmSwitcher} from './FirmSwitcher';
import {OfflineIndicator, PWAInstallButton} from './PWAInstallButton';

interface AppLayoutProps {
  lang: Lang;
  onToggleLang: () => void;
  firms: Firm[];
  activeFirm: Firm;
  seasons: SeasonRecord[];
  activeSeasonYear: string;
  onSelectSeason: (seasonYear: string) => void;
  backupBannerType: 'never' | 'overdue' | null;
  onQuickBackup: () => void;
  readOnlyWarning: string | null;
  onDismissReadOnlyWarning: () => void;
  activeModule: ModuleKey;
  onSelectModule: (mod: ModuleKey) => void;
  onSelectFirm: (firmId: string) => void;
  onAddFirm: () => void;
  children: React.ReactNode;
}

const MENU_ITEMS: Array<{key: ModuleKey; icon: React.FC<{className?: string}>}> = [
  {key: 'dashboard', icon: LayoutDashboard},
  {key: 'kisan', icon: Users},
  {key: 'aamad', icon: Scale},
  {key: 'quick_aamad', icon: Zap},
  {key: 'bardana', icon: Package},
  {key: 'labour', icon: HardHat},
  {key: 'boli', icon: Gavel},
  {key: 'quick_boli', icon: Zap},
  {key: 'balance_bags', icon: PackageCheck},
  {key: 'jform', icon: FileText},
  {key: 'payment', icon: Banknote},
  {key: 'udhaar', icon: HandCoins},
  {key: 'lifting', icon: Truck},
  {key: 'hisaab', icon: BookOpen},
  {key: 'roker', icon: Wallet},
  {key: 'reminders', icon: BellRing},
  {key: 'reports', icon: FileBarChart},
  {key: 'backup', icon: ArchiveRestore},
  {key: 'settings', icon: Settings},
];

const MOBILE_PRIMARY_TABS: ModuleKey[] = ['dashboard', 'kisan', 'aamad', 'payment'];

export const AppLayout: React.FC<AppLayoutProps> = ({
  lang,
  onToggleLang,
  firms,
  activeFirm,
  seasons,
  activeSeasonYear,
  onSelectSeason,
  backupBannerType,
  onQuickBackup,
  readOnlyWarning,
  onDismissReadOnlyWarning,
  activeModule,
  onSelectModule,
  onSelectFirm,
  onAddFirm,
  children,
}) => {
  const t = TEXT[lang];
  const {crop, setCrop, isSingleCrop} = useCrop();
  const cropLabel = crop === 'all' ? t.cropSelector.allCrops : t.crops[crop];
  const [moreOpen, setMoreOpen] = useState(false);
  const [backupBannerDismissed, setBackupBannerDismissed] = useState(false);

  const selectedSeasonObj = seasons.find((s) => s.season_year === activeSeasonYear);
  const isSelectedSeasonClosed = selectedSeasonObj?.status === 'closed';
  const latestActiveSeason = [...seasons].reverse().find((s) => s.status === 'active');

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 md:flex">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:border-r md:border-slate-200 md:bg-white">
        <div className="flex h-16 items-center gap-3 border-b border-slate-200 px-5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#166534] text-white">
            <Scale className="h-5 w-5" />
          </div>
          <span className="truncate text-lg font-bold tracking-tight text-slate-900">
            {t.appName}
          </span>
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto p-3">
          {MENU_ITEMS.map(({key, icon: Icon}) => {
            const active = activeModule === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectModule(key)}
                className={`flex min-h-[44px] w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-[#166534] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon className="h-5 w-5 shrink-0" />
                <span className="truncate">{t.nav[key]}</span>
              </button>
            );
          })}
        </nav>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar with Firm Switcher, Season Selector & Language Toggle */}
        <header className="sticky top-0 z-30 flex min-h-[56px] flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 py-1.5 backdrop-blur-xs sm:px-6 md:min-h-[64px]">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <FirmSwitcher
              lang={lang}
              firms={firms}
              activeFirm={activeFirm}
              onSelectFirm={onSelectFirm}
              onAddFirm={onAddFirm}
            />

            {/* Header Season Selector */}
            {seasons.length > 0 && (
              <div className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50/70 px-2.5">
                <Calendar className="hidden h-4 w-4 shrink-0 text-[#166534] sm:block" />
                <select
                  aria-label={t.seasonUi.seasonLabel}
                  value={activeSeasonYear}
                  onChange={(e) => onSelectSeason(e.target.value)}
                  className="font-mono-num min-h-[38px] max-w-[140px] bg-transparent pr-1 text-xs font-bold text-slate-800 focus:outline-none sm:text-sm"
                >
                  {seasons.map((s) => (
                    <option key={s.id} value={s.season_year}>
                      {s.season_year}
                      {s.status === 'closed' ? ` (${t.seasonUi.closedBadge})` : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Header Crop Selector */}
            <div
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl border px-2.5 ${
                isSingleCrop
                  ? 'border-[#166534]/50 bg-emerald-50/80'
                  : 'border-slate-200 bg-slate-50/70'
              }`}
            >
              <Wheat className="hidden h-4 w-4 shrink-0 text-[#166534] sm:block" />
              <select
                aria-label={t.cropSelector.label}
                value={crop}
                onChange={(e) => void setCrop(e.target.value as CropFilter)}
                className={`min-h-[38px] max-w-[150px] bg-transparent pr-1 text-xs font-bold focus:outline-none sm:text-sm ${
                  isSingleCrop ? 'text-[#166534]' : 'text-slate-800'
                }`}
              >
                <option value="all">{t.cropSelector.allCrops}</option>
                {ALL_CROPS.map((c) => (
                  <option key={c} value={c}>
                    {t.crops[c]}
                  </option>
                ))}
              </select>
            </div>

            {/* Selected Crop Badge */}
            <span
              className={`hidden items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-bold sm:inline-flex ${
                isSingleCrop
                  ? 'border-[#166534] bg-[#166534] text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-700'
              }`}
            >
              <span>{t.cropSelector.label}:</span>
              <span>{cropLabel}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton lang={lang} />
            </div>
            <button
              type="button"
              onClick={onToggleLang}
              className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0 sm:text-sm"
            >
              {lang === 'pa' ? 'EN' : 'ਪੰਜਾਬੀ'}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-24 sm:px-6 md:py-6 md:pb-8">
          {/* Backup > 7 days Warning Banner */}
          {backupBannerType && !backupBannerDismissed && (
            <div className="no-print mb-4 flex flex-col gap-2.5 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-amber-950 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs font-semibold sm:text-sm">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <span>
                  {backupBannerType === 'never'
                    ? t.backupPage.staleBannerNoBackup
                    : t.backupPage.staleBannerOverdue}
                </span>
              </div>
              <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                <button
                  type="button"
                  onClick={onQuickBackup}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-amber-700 px-3.5 text-xs font-bold text-white hover:bg-amber-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{t.backupPage.backupNowBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setBackupBannerDismissed(true)}
                  aria-label={t.close}
                  className="flex h-9 w-9 items-center justify-center rounded-lg text-amber-800 hover:bg-amber-100"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {/* Closed Season Read-Only Banner */}
          {isSelectedSeasonClosed && (
            <div className="no-print mb-4 flex flex-col gap-2.5 rounded-2xl border border-slate-300 bg-slate-100 px-4 py-3 text-slate-800 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5 text-xs font-semibold sm:text-sm">
                <Lock className="mt-0.5 h-4 w-4 shrink-0 text-slate-700" />
                <span>
                  {activeSeasonYear}: {t.seasonUi.closedBanner}
                </span>
              </div>
              {latestActiveSeason && (
                <button
                  type="button"
                  onClick={() => onSelectSeason(latestActiveSeason.season_year)}
                  className="min-h-[38px] self-end rounded-xl bg-[#166534] px-3.5 text-xs font-semibold text-white hover:bg-[#14532d] sm:self-auto whitespace-nowrap shrink-0"
                >
                  {t.seasonUi.switchToActive} ({latestActiveSeason.season_year})
                </button>
              )}
            </div>
          )}

          {/* Blocked Write Toast inside Closed Season */}
          {readOnlyWarning && (
            <div className="no-print mb-4 flex items-center justify-between gap-3 rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-semibold text-red-900 sm:text-sm">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 shrink-0 text-red-700" />
                <span>{readOnlyWarning}</span>
              </div>
              <button
                type="button"
                onClick={onDismissReadOnlyWarning}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-red-700 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Nav */}
      <nav className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-xs md:hidden">
        {MOBILE_PRIMARY_TABS.map((key) => {
          const item = MENU_ITEMS.find((m) => m.key === key)!;
          const Icon = item.icon;
          const active = activeModule === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => {
                setMoreOpen(false);
                onSelectModule(key);
              }}
              className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 ${
                active ? 'text-[#166534]' : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5" />
              <span className="max-w-full truncate text-[11px] font-semibold">{t.nav[key]}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-1 ${
            moreOpen || (!MOBILE_PRIMARY_TABS.includes(activeModule) && activeModule !== 'dashboard')
              ? 'text-[#166534]'
              : 'text-slate-500'
          }`}
        >
          <Menu className="h-5 w-5" />
          <span className="max-w-full truncate text-[11px] font-semibold">{t.more}</span>
        </button>
      </nav>

      {/* Mobile More Drawer Sheet */}
      {moreOpen && (
        <div className="fixed inset-0 z-50 flex items-end bg-slate-900/50 backdrop-blur-xs md:hidden">
          <div className="max-h-[85vh] w-full overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl">
            <div className="mb-3 flex items-center justify-between">
              <div>
                <div className="text-base font-bold text-slate-900">{t.appName}</div>
                <div className="text-xs text-slate-500">
                  {activeFirm.name} · {activeSeasonYear} · {cropLabel}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {MENU_ITEMS.filter((m) => !MOBILE_PRIMARY_TABS.includes(m.key)).map(
                ({key, icon: Icon}) => {
                  const active = activeModule === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => {
                        onSelectModule(key);
                        setMoreOpen(false);
                      }}
                      className={`flex min-h-[50px] items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold ${
                        active
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <span className="truncate">{t.nav[key]}</span>
                    </button>
                  );
                }
              )}
            </div>

            <div className="mt-4 border-t border-slate-200 pt-4">
              <PWAInstallButton lang={lang} fullWidth />
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator lang={lang} />
    </div>
  );
};
