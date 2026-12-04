import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  FileBarChart,
  Gavel,
  HandCoins,
  Percent,
  Plus,
  Scale,
  Settings,
  Truck,
  Wallet,
} from 'lucide-react';
import {buildKisanBalanceList, getSlipAamadBags} from '../lib/balance';
import {useCrop} from '../lib/cropContext';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  addDaysISO,
  computeAllKisanLedgers,
  computeBoliLiftedMap,
  computeBoliPaidMap,
  computeCashAndBankBalances,
  getTodayISO,
  loadFirmDataset,
  round2,
  type FirmDataset,
} from '../lib/mandiCalcs';
import type {Firm, FirmCropSetting, FirmSettings, Lang, ModuleKey} from '../types/mandi';

interface DashboardViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
  cropSettings: FirmCropSetting[];
  onNavigate: (mod: ModuleKey) => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  lang,
  activeFirm,
  settings,
  cropSettings,
  onNavigate,
}) => {
  const t = TEXT[lang];
  const dt = t.dashboard;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const [dataset, setDataset] = useState<FirmDataset | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const ds = await loadFirmDataset(activeFirm.id);
      setDataset(ds);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const metrics = useMemo(() => {
    if (!dataset) {
      return {
        todayAamadBags: 0,
        todayAamadQtl: 0,
        todayBoliQtl: 0,
        todayBoliAmt: 0,
        todayComm: 0,
        todayPaymentsDone: 0,
        paymentPending: 0,
        todayUdhaar: 0,
        todayWapsi: 0,
        interestDue: 0,
        liftingPendingQtl: 0,
        liftingPendingBags: 0,
        cashBalance: 0,
        bankBalance: 0,
        totalCashBank: 0,
        seasonAamadBags: 0,
        seasonAamadQtl: 0,
        seasonSale: 0,
        seasonComm: 0,
        seasonPaid: 0,
        seasonUdhaarTotalDue: 0,
        seasonExpenses: 0,
        pendingBalanceBags: 0,
        pendingBalanceQtl: 0 as number | null,
        chartDays: [] as Array<{date: string; aamadQtl: number; boliQtl: number}>,
      };
    }

    const scopedAamad = isSingleCrop
      ? dataset.aamad.filter((a) => a.crop_code === crop)
      : dataset.aamad;
    const scopedBoli = isSingleCrop
      ? dataset.boli.filter((b) => b.crop_code === crop)
      : dataset.boli;
    const boliCropMap = new Map(dataset.boli.map((b) => [b.id, b.crop_code]));
    const scopedPayments = isSingleCrop
      ? dataset.kisanPayments.filter((p) => boliCropMap.get(p.boli_id) === crop)
      : dataset.kisanPayments;
    const scopedLifting = isSingleCrop
      ? dataset.lifting.filter((l) => l.crop_code === crop)
      : dataset.lifting;
    const scopedLabourWork = isSingleCrop
      ? dataset.labourWork.filter((w) => w.crop_code === crop)
      : dataset.labourWork;

    let todayAamadBags = 0;
    let todayAamadQtl = 0;
    let seasonAamadBags = 0;
    let seasonAamadQtl = 0;
    for (const a of scopedAamad) {
      const bags = getSlipAamadBags(a).totalBags;
      const qtl = Number(a.weight_qtl) || 0;
      seasonAamadBags += bags;
      seasonAamadQtl += qtl;
      if (a.date === todayISO) {
        todayAamadBags += bags;
        todayAamadQtl += qtl;
      }
    }

    let todayBoliQtl = 0;
    let todayBoliAmt = 0;
    let todayComm = 0;
    let seasonSale = 0;
    let seasonComm = 0;
    for (const b of scopedBoli) {
      const qtl = Number(b.weight_qtl) || 0;
      const amt = Number(b.total_amount) || 0;
      const comm = Number(b.commission_amount) || 0;
      seasonSale += amt;
      seasonComm += comm;
      if (b.date === todayISO) {
        todayBoliQtl += qtl;
        todayBoliAmt += amt;
        todayComm += comm;
      }
    }

    let todayPaymentsDone = 0;
    let seasonPaid = 0;
    for (const p of scopedPayments) {
      const amt = Number(p.amount) || 0;
      seasonPaid += amt;
      if (p.date === todayISO) todayPaymentsDone += amt;
    }

    const paidByBoli = computeBoliPaidMap(scopedPayments);
    const liftedByBoli = computeBoliLiftedMap(scopedLifting);
    let paymentPending = 0;
    let liftingPendingQtl = 0;
    let liftingPendingBags = 0;
    for (const b of scopedBoli) {
      const net = Number(b.net_for_kisan) || 0;
      const paid = paidByBoli.get(b.id) || 0;
      paymentPending += Math.max(0, round2(net - paid));

      const lifted = liftedByBoli.get(b.id) || {bags: 0, qtl: 0};
      liftingPendingQtl += Math.max(0, round2((Number(b.weight_qtl) || 0) - lifted.qtl));
      liftingPendingBags += Math.max(0, (Number(b.bags) || 0) - lifted.bags);
    }

    let todayUdhaar = 0;
    for (const u of dataset.udhaar) {
      if (u.date === todayISO) todayUdhaar += Number(u.amount) || 0;
    }

    let todayWapsi = 0;
    for (const w of dataset.wapsi) {
      if (w.date === todayISO) todayWapsi += Number(w.amount) || 0;
    }

    const ledgers = computeAllKisanLedgers(dataset, settings, todayISO);
    const interestDue = round2(ledgers.reduce((s, r) => s + r.ledger.interestDue, 0));
    const seasonUdhaarTotalDue = round2(ledgers.reduce((s, r) => s + r.ledger.totalDue, 0));

    const balances = computeCashAndBankBalances(dataset, todayISO);

    const voucherExp = dataset.rokerVouchers
      .filter((v) => v.type === 'payment')
      .reduce((s, v) => s + (Number(v.amount) || 0), 0);
    const transportExp = scopedLifting
      .filter((l) => l.transport_paid_by === 'firm' && l.transport_payment_status === 'paid')
      .reduce((s, l) => s + (Number(l.transport_amount) || 0), 0);
    const labourCost = scopedLabourWork.reduce((s, w) => s + (Number(w.amount) || 0), 0);
    const seasonExpenses = round2(voucherExp + transportExp + labourCost);

    const chartDays: Array<{date: string; aamadQtl: number; boliQtl: number}> = [];
    for (let offset = -6; offset <= 0; offset++) {
      const d = addDaysISO(todayISO, offset);
      const aQtl = round2(
        scopedAamad
          .filter((a) => a.date === d)
          .reduce((s, a) => s + (Number(a.weight_qtl) || 0), 0)
      );
      const bQtl = round2(
        scopedBoli
          .filter((b) => b.date === d)
          .reduce((s, b) => s + (Number(b.weight_qtl) || 0), 0)
      );
      chartDays.push({date: d, aamadQtl: aQtl, boliQtl: bQtl});
    }

    const balanceSummary = buildKisanBalanceList({
      kisans: dataset.kisans,
      aamads: dataset.aamad,
      bolis: dataset.boli,
      cropSettings,
      asOnDate: todayISO,
      cropFilter: isSingleCrop ? crop : 'all',
      seasonYear: settings?.season_year || 'ALL',
    });

    return {
      todayAamadBags,
      todayAamadQtl: round2(todayAamadQtl),
      todayBoliQtl: round2(todayBoliQtl),
      todayBoliAmt: round2(todayBoliAmt),
      todayComm: round2(todayComm),
      todayPaymentsDone: round2(todayPaymentsDone),
      paymentPending: round2(paymentPending),
      todayUdhaar: round2(todayUdhaar),
      todayWapsi: round2(todayWapsi),
      interestDue,
      liftingPendingQtl: round2(liftingPendingQtl),
      liftingPendingBags,
      cashBalance: balances.cashBalance,
      bankBalance: balances.bankBalance,
      totalCashBank: balances.totalBalance,
      seasonAamadBags,
      seasonAamadQtl: round2(seasonAamadQtl),
      seasonSale: round2(seasonSale),
      seasonComm: round2(seasonComm),
      seasonPaid: round2(seasonPaid),
      seasonUdhaarTotalDue,
      seasonExpenses,
      pendingBalanceBags: balanceSummary.totals.balanceBags,
      pendingBalanceQtl: balanceSummary.totals.balanceQtl,
      chartDays,
    };
  }, [dataset, settings, cropSettings, todayISO, crop, isSingleCrop]);

  const maxChartQtl = useMemo(() => {
    let m = 1;
    for (const d of metrics.chartDays) {
      if (d.aamadQtl > m) m = d.aamadQtl;
      if (d.boliQtl > m) m = d.boliQtl;
    }
    return m;
  }, [metrics.chartDays]);

  const kpiCards: Array<{
    key: string;
    label: string;
    value: string;
    sub: string;
    icon: React.FC<{className?: string}>;
    target: ModuleKey;
    accent?: 'green' | 'amber' | 'red';
  }> = [
    {
      key: 'aamad',
      label: dt.todayAamad,
      value: `${metrics.todayAamadQtl.toFixed(2)} ${dt.qtl}`,
      sub: `${metrics.todayAamadBags} ${dt.bags}`,
      icon: Scale,
      target: 'aamad',
      accent: 'green',
    },
    {
      key: 'boli',
      label: dt.todayBoli,
      value: formatINR(metrics.todayBoliAmt),
      sub: `${metrics.todayBoliQtl.toFixed(2)} ${dt.qtl}`,
      icon: Gavel,
      target: 'boli',
      accent: 'green',
    },
    {
      key: 'commission',
      label: dt.todayCommission,
      value: formatINR(metrics.todayComm),
      sub: `${t.seasonYear}: ${settings?.season_year || '2026-27'}`,
      icon: Percent,
      target: 'boli',
      accent: 'green',
    },
    {
      key: 'payDone',
      label: dt.todayPaymentsDone,
      value: formatINR(metrics.todayPaymentsDone),
      sub: formatDateIN(todayISO),
      icon: Banknote,
      target: 'payment',
    },
    {
      key: 'payPending',
      label: dt.paymentPending,
      value: formatINR(metrics.paymentPending),
      sub: t.nav.payment,
      icon: Banknote,
      target: 'payment',
      accent: metrics.paymentPending > 0 ? 'amber' : 'green',
    },
    {
      key: 'udhaar',
      label: dt.todayUdhaarGiven,
      value: formatINR(metrics.todayUdhaar),
      sub: `${formatDateIN(todayISO)} · ${t.cropSelector.allCrops}`,
      icon: ArrowUpRight,
      target: 'udhaar',
    },
    {
      key: 'wapsi',
      label: dt.todayWapsiReceived,
      value: formatINR(metrics.todayWapsi),
      sub: `${formatDateIN(todayISO)} · ${t.cropSelector.allCrops}`,
      icon: ArrowDownLeft,
      target: 'udhaar',
      accent: 'green',
    },
    {
      key: 'interest',
      label: dt.interestDue,
      value: formatINR(metrics.interestDue),
      sub: `${t.nav.udhaar} · ${t.cropSelector.allCrops}`,
      icon: HandCoins,
      target: 'udhaar',
      accent: metrics.interestDue > 0 ? 'red' : undefined,
    },
    {
      key: 'lifting',
      label: dt.liftingPending,
      value: `${metrics.liftingPendingQtl.toFixed(2)} ${dt.qtl}`,
      sub: `${metrics.liftingPendingBags} ${dt.bags}`,
      icon: Truck,
      target: 'lifting',
      accent: metrics.liftingPendingQtl > 0 ? 'amber' : 'green',
    },
    {
      key: 'cashbank',
      label: dt.cashBankBalance,
      value: formatINR(metrics.totalCashBank),
      sub: `${dt.cashLabel}: ${formatINR(metrics.cashBalance)} · ${dt.bankLabel}: ${formatINR(metrics.bankBalance)} (${t.cropSelector.allCrops})`,
      icon: Wallet,
      target: 'roker',
      accent: 'green',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            {t.dashboardOverview}
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span>{activeFirm.name}</span>
            <span aria-hidden="true">·</span>
            <span>
              {t.seasonYear}:{' '}
              <strong className="font-mono-num text-slate-700">
                {settings?.season_year || '2026-27'}
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span>
              {t.todayDate}:{' '}
              <strong className="font-mono-num text-slate-700">
                {formatDateIN(todayISO)}
              </strong>
            </span>
            <span
              className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${
                isSingleCrop
                  ? 'border-[#166534] bg-[#166534] text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-700'
              }`}
            >
              {cropBadgeLabel}
            </span>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileBarChart className="h-4 w-4 text-[#166534]" />
            <span>{t.nav.reports}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
          >
            <Settings className="h-4 w-4" />
            <span>{t.nav.settings}</span>
          </button>
        </div>
      </div>

      {/* Quick Actions Bar */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="mb-2.5 text-xs font-bold uppercase tracking-wide text-slate-500">
          {dt.quickActionsTitle}
        </div>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          {(
            [
              {label: dt.qaAamad, mod: 'aamad'},
              {label: dt.qaBoli, mod: 'boli'},
              {label: dt.qaPayment, mod: 'payment'},
              {label: dt.qaUdhaar, mod: 'udhaar'},
              {label: dt.qaWapsi, mod: 'udhaar'},
            ] as Array<{label: string; mod: ModuleKey}>
          ).map((btn, i) => (
            <button
              key={`${btn.mod}_${i}`}
              type="button"
              onClick={() => onNavigate(btn.mod)}
              className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-3 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d]"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="truncate">{btn.label.replace(/^\+\s*/, '')}</span>
            </button>
          ))}
        </div>
      </section>

      {/* Today & Live KPI Cards Grid (10 Cards) */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          const valueColor =
            card.accent === 'red'
              ? 'text-red-700'
              : card.accent === 'amber'
                ? 'text-amber-700'
                : card.accent === 'green'
                  ? 'text-[#166534]'
                  : 'text-slate-900';

          return (
            <button
              key={card.key}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#166534]/40 hover:bg-slate-50/70"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-600">{card.label}</span>
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#166534]">
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className={`font-mono-num mt-3 text-xl font-bold ${valueColor}`}>
                {loading ? '—' : card.value}
              </div>
              <div className="font-mono-num mt-1 truncate text-xs text-slate-500">
                {card.sub}
              </div>
            </button>
          );
        })}
      </div>

      {/* Season Total Row */}
      <section className="rounded-2xl border border-[#166534]/25 bg-emerald-50/50 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold text-[#166534]">
            {dt.seasonTotalsTitle} · {cropBadgeLabel}
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-7">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">{dt.seasonAamad}</div>
            <div className="font-mono-num mt-1 text-base font-bold text-slate-900">
              {metrics.seasonAamadQtl.toFixed(2)} {dt.qtl}
            </div>
            <div className="font-mono-num text-[11px] text-slate-500">
              {metrics.seasonAamadBags} {dt.bags}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('balance_bags')}
            className="rounded-xl border border-emerald-200 bg-white p-3 text-left transition-colors hover:border-[#166534]"
          >
            <div className="text-[11px] font-semibold text-[#166534]">{dt.balanceBags}</div>
            <div
              className={`font-mono-num mt-1 text-base font-bold ${
                metrics.pendingBalanceBags < 0 ? 'text-red-700' : 'text-slate-900'
              }`}
            >
              {metrics.pendingBalanceBags} {dt.bags}
            </div>
            <div className="font-mono-num text-[11px] text-slate-500">
              {metrics.pendingBalanceQtl !== null
                ? `${metrics.pendingBalanceQtl.toFixed(2)} ${dt.qtl}`
                : '—'}
            </div>
          </button>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">{dt.seasonBoliSale}</div>
            <div className="font-mono-num mt-1 text-base font-bold text-slate-900">
              {formatINR(metrics.seasonSale)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">{dt.seasonCommission}</div>
            <div className="font-mono-num mt-1 text-base font-bold text-[#166534]">
              {formatINR(metrics.seasonComm)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">
              {dt.seasonPaymentsDone}
            </div>
            <div className="font-mono-num mt-1 text-base font-bold text-slate-900">
              {formatINR(metrics.seasonPaid)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">
              {dt.seasonUdhaarTotalDue}
            </div>
            <div className="font-mono-num mt-1 text-base font-bold text-red-700">
              {formatINR(metrics.seasonUdhaarTotalDue)}
            </div>
            <div className="text-[10px] font-medium text-slate-500">
              {t.cropSelector.allCrops}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <div className="text-[11px] font-medium text-slate-500">{dt.seasonExpenses}</div>
            <div className="font-mono-num mt-1 text-base font-bold text-amber-700">
              {formatINR(metrics.seasonExpenses)}
            </div>
          </div>
        </div>
      </section>

      {/* Last 7 Days Aamad vs Boli Bar Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-base font-bold text-slate-900">
            {dt.chartTitle} · {cropBadgeLabel}
          </h2>
          <div className="flex items-center gap-4 text-xs font-semibold">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="h-3 w-3 rounded-xs bg-[#166534]" />
              {dt.chartAamad}
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <span className="h-3 w-3 rounded-xs bg-amber-500" />
              {dt.chartBoli}
            </span>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-7 gap-2 sm:gap-4">
          {metrics.chartDays.map((day) => {
            const aamadPct = Math.round((day.aamadQtl / maxChartQtl) * 100);
            const boliPct = Math.round((day.boliQtl / maxChartQtl) * 100);
            const shortDate = `${day.date.slice(8, 10)}/${day.date.slice(5, 7)}`;

            return (
              <div key={day.date} className="flex flex-col items-center">
                <div className="font-mono-num mb-1 text-[10px] font-semibold text-slate-600 text-center">
                  <div>{day.aamadQtl > 0 ? day.aamadQtl.toFixed(1) : '0'}</div>
                  <div className="text-amber-700">
                    {day.boliQtl > 0 ? day.boliQtl.toFixed(1) : '0'}
                  </div>
                </div>
                <div className="flex h-36 w-full items-end justify-center gap-1 rounded-xl border border-slate-100 bg-slate-50/70 px-1.5 pb-1.5 pt-2 sm:gap-2">
                  <div
                    title={`${dt.chartAamad}: ${day.aamadQtl}`}
                    style={{height: `${day.aamadQtl > 0 ? Math.max(6, aamadPct) : 2}%`}}
                    className={`w-3 rounded-t-md transition-all sm:w-5 ${
                      day.aamadQtl > 0 ? 'bg-[#166534]' : 'bg-slate-200'
                    }`}
                  />
                  <div
                    title={`${dt.chartBoli}: ${day.boliQtl}`}
                    style={{height: `${day.boliQtl > 0 ? Math.max(6, boliPct) : 2}%`}}
                    className={`w-3 rounded-t-md transition-all sm:w-5 ${
                      day.boliQtl > 0 ? 'bg-amber-500' : 'bg-slate-200'
                    }`}
                  />
                </div>
                <div className="font-mono-num mt-1.5 text-[11px] font-semibold text-slate-600">
                  {shortDate}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
