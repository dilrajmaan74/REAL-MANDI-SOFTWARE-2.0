import React from 'react';
import {
  ArchiveRestore,
  Banknote,
  BellRing,
  BookOpen,
  ClipboardList,
  FileBarChart,
  FileText,
  Gavel,
  HandCoins,
  HardHat,
  Package,
  PackageCheck,
  Scale,
  Settings,
  Truck,
  Users,
  Wallet,
  Zap,
} from 'lucide-react';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import type {CropCode, Firm, FirmCropSetting, FirmSettings, Lang, ModuleKey} from '../types/mandi';

interface DashboardShellProps {
  lang: Lang;
  activeModule: ModuleKey;
  activeFirm: Firm;
  settings: FirmSettings | null;
  cropSettings: FirmCropSetting[];
  onNavigate: (mod: ModuleKey) => void;
}

const MODULE_ICONS: Record<Exclude<ModuleKey, 'dashboard' | 'settings'>, React.FC<{className?: string}>> = {
  kisan: Users,
  aamad: Scale,
  quick_aamad: Zap,
  bardana: Package,
  labour: HardHat,
  boli: Gavel,
  quick_boli: Zap,
  balance_bags: PackageCheck,
  jform: FileText,
  payment: Banknote,
  udhaar: HandCoins,
  lifting: Truck,
  hisaab: BookOpen,
  roker: Wallet,
  reports: FileBarChart,
  reminders: BellRing,
  backup: ArchiveRestore,
};

export const DashboardShell: React.FC<DashboardShellProps> = ({
  lang,
  activeModule,
  activeFirm,
  settings,
  cropSettings,
  onNavigate,
}) => {
  const t = TEXT[lang];
  const todayFormatted = formatDateIN(new Date());

  if (activeModule !== 'dashboard' && activeModule !== 'settings') {
    const Icon = MODULE_ICONS[activeModule] || ClipboardList;
    return (
      <div className="space-y-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {t.nav[activeModule]}
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              {activeFirm.name} · {t.seasonYear}: {settings?.season_year || '2026-27'} · {todayFormatted}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('dashboard')}
            className="min-h-[44px] self-start rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            {t.nav.dashboard}
          </button>
        </div>

        <div className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
            <Icon className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">{t.moduleEmptyTitle}</h2>
          <p className="mt-2 max-w-md text-sm text-slate-500">{t.moduleEmptyDesc}</p>
        </div>
      </div>
    );
  }

  const emptyCards: Array<{
    key: ModuleKey;
    label: string;
    value: string;
    icon: React.FC<{className?: string}>;
  }> = [
    {key: 'aamad', label: t.kpi.aamad, value: '0.00', icon: Scale},
    {key: 'boli', label: t.kpi.boli, value: formatINR(0), icon: Gavel},
    {key: 'payment', label: t.kpi.payment, value: formatINR(0), icon: Banknote},
    {key: 'udhaar', label: t.kpi.udhaar, value: formatINR(0), icon: HandCoins},
    {key: 'lifting', label: t.kpi.lifting, value: '0.00', icon: Truck},
    {key: 'roker', label: t.kpi.roker, value: formatINR(0), icon: Wallet},
  ];

  const cropsOrder: CropCode[] = ['kanak', 'jhona', 'makki'];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.dashboardOverview}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span>{activeFirm.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t.seasonYear}: <strong className="font-mono-num text-slate-700">{settings?.season_year || '2026-27'}</strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.todayDate}: <strong className="font-mono-num text-slate-700">{todayFormatted}</strong>
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('settings')}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
        >
          <Settings className="h-4 w-4" />
          <span>{t.nav.settings}</span>
        </button>
      </div>

      {/* Empty KPI Cards Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {emptyCards.map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onNavigate(card.key)}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 text-left transition-colors hover:border-[#166534]/40 hover:bg-slate-50/70"
            >
              <div className="flex items-center justify-between gap-3">
                <span className="text-sm font-semibold text-slate-600">{card.label}</span>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#166534]">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
              <div className="font-mono-num mt-4 text-2xl font-bold text-slate-900">
                {card.value}
              </div>
              <div className="mt-1.5 text-xs text-slate-400">{t.emptyCardSubtitle}</div>
            </button>
          );
        })}
      </div>

      {/* Active Firm & Crop Commission Summary */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-900">{t.cropCommissionTitle}</h2>
          <div className="text-sm text-slate-600">
            {t.defaultInterest}:{' '}
            <span className="font-mono-num font-bold text-slate-900">
              {Number(settings?.default_interest_rate_monthly ?? 1.5).toFixed(2)}%
            </span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {cropsOrder.map((code) => {
            const match = cropSettings.find((c) => c.crop_code === code);
            const rate = Number(match?.commission_per_quintal ?? 0);
            const isActive = match ? match.is_active : true;
            return (
              <div
                key={code}
                className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3.5"
              >
                <div>
                  <div className="text-sm font-bold text-slate-900">{t.crops[code]}</div>
                  <div className="text-xs text-slate-500">
                    {isActive ? t.active : lang === 'pa' ? 'ਬੰਦ' : 'Inactive'}
                  </div>
                </div>
                <div className="font-mono-num text-base font-bold text-[#166534]">
                  {formatINR(rate)}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
