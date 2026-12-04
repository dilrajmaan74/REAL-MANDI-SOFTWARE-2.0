import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  BellRing,
  Download,
  Loader2,
  MessageCircle,
  Search,
} from 'lucide-react';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  computeAllKisanLedgers,
  diffDaysISO,
  getTodayISO,
  loadFirmDataset,
  round2,
  type FirmDataset,
} from '../lib/mandiCalcs';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, normalizeIndianMobile, sharePdf} from '../lib/share';
import {buildKisanLedgerSlipHtml} from '../lib/slipHtml';
import {buildDocMessage, getMessageTemplate} from '../lib/templates';
import type {Firm, FirmSettings, Lang} from '../types/mandi';
import {KisanAvatar} from './KisanAvatar';

interface UdhaarReminderViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
}

export const UdhaarReminderView: React.FC<UdhaarReminderViewProps> = ({
  lang,
  activeFirm,
  settings,
}) => {
  const t = TEXT[lang];
  const rt = t.reminders;
  const todayISO = getTodayISO();

  const [dataset, setDataset] = useState<FirmDataset | null>(null);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());
  const [loading, setLoading] = useState(true);

  const [asOnDate, setAsOnDate] = useState(todayISO);
  const [minDueInput, setMinDueInput] = useState('1');
  const [search, setSearch] = useState('');
  const [busyKisanId, setBusyKisanId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ds, photos] = await Promise.all([
        loadFirmDataset(activeFirm.id),
        db.getPhotoMap(activeFirm.id),
      ]);
      setDataset(ds);
      setPhotoMap(photos);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const minDue = Math.max(0, Number(minDueInput) || 0);

  const rows = useMemo(() => {
    if (!dataset) return [];
    const effectiveDate = asOnDate || todayISO;
    const allLedgers = computeAllKisanLedgers(dataset, settings, effectiveDate);
    const q = search.trim().toLowerCase();

    return allLedgers
      .filter(({kisan, ledger}) => {
        if (ledger.totalDue <= 0.009 || ledger.totalDue < minDue) return false;
        if (!q) return true;
        return (
          kisan.name.toLowerCase().includes(q) ||
          kisan.code.toLowerCase().includes(q) ||
          (kisan.village || '').toLowerCase().includes(q) ||
          (kisan.mobile || '').toLowerCase().includes(q)
        );
      })
      .map(({kisan, ledger}) => {
        const wapsiDates = dataset.wapsi
          .filter((w) => w.kisan_id === kisan.id && w.date <= effectiveDate)
          .map((w) => w.date)
          .sort();
        const lastWapsiDate = wapsiDates.length > 0 ? wapsiDates[wapsiDates.length - 1] : '';
        const firstEventDate =
          ledger.events[0]?.date || (kisan.created_at || effectiveDate).slice(0, 10);
        const daysPending = diffDaysISO(lastWapsiDate || firstEventDate, effectiveDate);
        return {kisan, ledger, lastWapsiDate, daysPending};
      })
      .sort((a, b) => b.ledger.totalDue - a.ledger.totalDue);
  }, [dataset, settings, asOnDate, todayISO, minDue, search]);

  const totals = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        principal: round2(acc.principal + r.ledger.principalDue),
        interest: round2(acc.interest + r.ledger.interestDue),
        total: round2(acc.total + r.ledger.totalDue),
      }),
      {principal: 0, interest: 0, total: 0}
    );
  }, [rows]);

  const activeTemplate = useMemo(
    () => getMessageTemplate(settings, 'reminder'),
    [settings]
  );

  const handleAction = async (
    item: (typeof rows)[number],
    mode: 'whatsapp' | 'download'
  ) => {
    setBusyKisanId(item.kisan.id);
    try {
      const photoUrl = settings?.show_kisan_photo_on_slips
        ? photoMap.get(item.kisan.id)
        : undefined;
      const html = buildKisanLedgerSlipHtml(lang, activeFirm, item.kisan, item.ledger, photoUrl);
      const filename = `ledger_${item.kisan.code}_${item.ledger.asOnDate}.pdf`;
      const blob = await makePdf(html, filename, {
        firm: activeFirm,
        dateLabel: formatDateIN(item.ledger.asOnDate),
      });

      if (mode === 'download') {
        downloadPdfBlob(blob, filename);
      } else {
        const message = buildDocMessage(settings, 'reminder', {
          kisan: item.kisan.name,
          aadhaar: formatMaskedAadhaar(item.kisan.aadhaar_no),
          firm: activeFirm.name,
          amount: formatINR(item.ledger.totalDue),
          due: formatINR(item.ledger.totalDue),
          date: formatDateIN(item.ledger.asOnDate),
          slipno: item.kisan.code,
        });
        await sharePdf(blob, filename, message, item.kisan.mobile);
      }
    } finally {
      setBusyKisanId(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{rt.title}</h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {t.cropSelector.debtCommonBadge}
            </span>
          </div>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeFirm.name} · {rt.subtitle}
          </p>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{rt.totalKisansCard}</div>
          <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
            {rows.length}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{rt.totalPrincipalCard}</div>
          <div className="font-mono-num mt-1.5 text-xl font-bold text-slate-900 sm:text-2xl">
            {formatINR(totals.principal)}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{rt.totalInterestCard}</div>
          <div className="font-mono-num mt-1.5 text-xl font-bold text-amber-700 sm:text-2xl">
            {formatINR(totals.interest)}
          </div>
        </div>
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/70 p-4">
          <div className="text-xs font-semibold text-[#166534]">{rt.totalDueCard}</div>
          <div className="font-mono-num mt-1.5 text-xl font-bold text-[#166534] sm:text-2xl">
            {formatINR(totals.total)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {rt.minDueLabel}
            </label>
            <input
              type="number"
              min="0"
              step="100"
              value={minDueInput}
              onChange={(e) => setMinDueInput(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['1', '1000', '5000', '10000', '25000'].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setMinDueInput(val)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                    minDueInput === val
                      ? 'border-[#166534] bg-[#166534] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  ₹{Number(val).toLocaleString('en-IN')}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {rt.asOnDateLabel}
            </label>
            <input
              type="date"
              value={asOnDate}
              onChange={(e) => setAsOnDate(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-600">
              {t.nav.kisan}
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={rt.searchPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600">
          <span className="font-semibold text-slate-700">{rt.templatePreviewTitle}: </span>
          <span>{activeTemplate}</span>
        </div>
      </section>

      {/* Reminder List */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
        {loading ? (
          <div className="flex min-h-[200px] items-center justify-center">
            <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-[#166534]" />
          </div>
        ) : rows.length === 0 ? (
          <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
              <BellRing className="h-6 w-6" />
            </div>
            <p className="mt-3 text-base font-bold text-slate-900">{rt.emptyTitle}</p>
            <p className="mt-1 text-sm text-slate-500">{rt.emptyDesc}</p>
          </div>
        ) : (
          <>
            {/* Mobile Cards */}
            <div className="space-y-3 md:hidden">
              {rows.map((item) => {
                const isBusy = busyKisanId === item.kisan.id;
                const hasMobile = Boolean(normalizeIndianMobile(item.kisan.mobile));
                return (
                  <div
                    key={item.kisan.id}
                    className="rounded-xl border border-slate-200 bg-white p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <KisanAvatar
                          name={item.kisan.name}
                          photoUrl={photoMap.get(item.kisan.id)}
                          subtitle={`${item.kisan.code}${item.kisan.village ? ` · ${item.kisan.village}` : ''}`}
                          size="md"
                          lang={lang}
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono-num font-bold text-[#166534]">
                              {item.kisan.code}
                            </span>
                            <span>·</span>
                            <span className="font-mono-num">
                              {item.daysPending} {rt.daysPending}
                            </span>
                          </div>
                          <h3 className="mt-0.5 truncate text-base font-bold text-slate-900">
                            {item.kisan.name}
                          </h3>
                          <div className="text-xs text-slate-500">
                            {item.kisan.village || '—'} ·{' '}
                            <span className="font-mono-num">
                              {item.kisan.mobile || rt.noMobileWarning}
                            </span>
                            {formatMaskedAadhaar(item.kisan.aadhaar_no) ? (
                              <span className="font-mono-num">
                                {' '}
                                · {formatMaskedAadhaar(item.kisan.aadhaar_no)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono-num text-lg font-bold text-red-700">
                          {formatINR(item.ledger.totalDue)}
                        </div>
                        <div className="font-mono-num text-[11px] text-slate-500">
                          {rt.totalInterestCard}: {formatINR(item.ledger.interestDue)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(item, 'whatsapp')}
                        className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                      >
                        {isBusy ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <MessageCircle className="h-4 w-4" />
                        )}
                        <span>{rt.sendWhatsApp}</span>
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleAction(item, 'download')}
                        className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                      >
                        <Download className="h-4 w-4 text-[#166534]" />
                        <span>{rt.downloadLedgerPdf}</span>
                      </button>
                    </div>
                    {!hasMobile && (
                      <p className="mt-1.5 text-[11px] text-amber-700">{rt.noMobileWarning}</p>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Desktop Table */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[860px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-3 pr-3">{t.kisan.code}</th>
                    <th className="py-3 px-3">{t.kisan.name}</th>
                    <th className="py-3 px-3">{t.kisan.mobile}</th>
                    <th className="py-3 px-3">{rt.lastWapsi}</th>
                    <th className="py-3 px-3 text-right">{rt.daysPending}</th>
                    <th className="py-3 px-3 text-right">{rt.totalPrincipalCard}</th>
                    <th className="py-3 px-3 text-right">{rt.totalInterestCard}</th>
                    <th className="py-3 px-3 text-right">{rt.totalDueCard}</th>
                    <th className="py-3 pl-3 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((item) => {
                    const isBusy = busyKisanId === item.kisan.id;
                    const hasMobile = Boolean(normalizeIndianMobile(item.kisan.mobile));
                    return (
                      <tr key={item.kisan.id} className="hover:bg-slate-50">
                        <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                          {item.kisan.code}
                        </td>
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-2.5">
                            <KisanAvatar
                              name={item.kisan.name}
                              photoUrl={photoMap.get(item.kisan.id)}
                              subtitle={`${item.kisan.code}${item.kisan.village ? ` · ${item.kisan.village}` : ''}`}
                              size="sm"
                              lang={lang}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">{item.kisan.name}</div>
                              <div className="text-xs text-slate-500">
                                {item.kisan.village || '—'}
                                {formatMaskedAadhaar(item.kisan.aadhaar_no) ? (
                                  <span className="font-mono-num">
                                    {' '}
                                    · {formatMaskedAadhaar(item.kisan.aadhaar_no)}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="font-mono-num py-3 px-3 text-slate-700">
                          {hasMobile ? (
                            item.kisan.mobile
                          ) : (
                            <span className="text-xs text-amber-700">{rt.noMobileWarning}</span>
                          )}
                        </td>
                        <td className="font-mono-num py-3 px-3 text-slate-600">
                          {item.lastWapsiDate ? formatDateIN(item.lastWapsiDate) : '—'}
                        </td>
                        <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-800">
                          {item.daysPending}
                        </td>
                        <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                          {formatINR(item.ledger.principalDue)}
                        </td>
                        <td className="font-mono-num py-3 px-3 text-right text-amber-700">
                          {formatINR(item.ledger.interestDue)}
                        </td>
                        <td className="font-mono-num py-3 px-3 text-right font-bold text-red-700">
                          {formatINR(item.ledger.totalDue)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(item, 'whatsapp')}
                              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <MessageCircle className="h-3.5 w-3.5" />
                              )}
                              <span>{rt.sendWhatsApp}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAction(item, 'download')}
                              className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                              title={rt.downloadLedgerPdf}
                            >
                              <Download className="h-3.5 w-3.5 text-[#166534]" />
                              <span>PDF</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
};
