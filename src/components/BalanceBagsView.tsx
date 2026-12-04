import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Download,
  FileDown,
  MessageCircle,
  Package,
  Printer,
  RotateCcw,
  Search,
} from 'lucide-react';
import * as XLSX from 'xlsx';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {formatBagsLabel} from '../lib/bagUtils';
import {
  buildKisanBalanceDetail,
  buildKisanBalanceList,
  getLocalTodayISO,
} from '../lib/balance';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {getRelationLabel} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import type {
  Aamad,
  AamadStatus,
  Boli,
  Buyer,
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  JForm,
  Kisan,
  Lang,
  SeasonRecord,
} from '../types/mandi';

interface BalanceBagsViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
  cropSettings: FirmCropSetting[];
}

const CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];

export const BalanceBagsView: React.FC<BalanceBagsViewProps> = ({
  lang,
  activeFirm,
  settings,
  cropSettings,
}) => {
  const t = TEXT[lang];
  const bb = t.balanceBags;
  const at = t.aamad;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const todayISO = getLocalTodayISO();

  const [loading, setLoading] = useState(true);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [aamads, setAamads] = useState<Aamad[]>([]);
  const [bolis, setBolis] = useState<Boli[]>([]);
  const [jforms, setJforms] = useState<JForm[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());

  // List filters
  const [asOnDate, setAsOnDate] = useState(todayISO);
  const [cropFilterLocal, setCropFilterLocal] = useState<'all' | CropCode>('all');
  const [onlyPositiveBalance, setOnlyPositiveBalance] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Selected Main Kisan -> Detail View
  const [selectedKisanId, setSelectedKisanId] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState(todayISO);

  const [pdfBusy, setPdfBusy] = useState<'pdf' | 'share' | null>(null);

  const effectiveCropFilter: 'all' | CropCode = isSingleCrop ? crop : cropFilterLocal;
  const activeCropLabel =
    effectiveCropFilter === 'all' ? t.cropSelector.allCrops : t.crops[effectiveCropFilter];
  const activeSeasonYear = settings?.season_year || 'ALL';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kRows, aRows, bRows, jfRows, buyRows, sRows, pMap] = await Promise.all([
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
        db.list<Buyer>('buyers', activeFirm.id),
        db.ensureSeasons(activeFirm.id),
        db.getPhotoMap(activeFirm.id),
      ]);
      setKisans(kRows);
      setAamads(aRows);
      setBolis(bRows);
      setJforms(jfRows);
      setBuyers(buyRows);
      setSeasons(sRows);
      setPhotoMap(pMap);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const defaultSeasonStart = useMemo(() => {
    const matched = seasons.find((s) => s.season_year === activeSeasonYear);
    if (matched?.start_date) return matched.start_date.slice(0, 10);
    return `${todayISO.slice(0, 4)}-04-01`;
  }, [seasons, activeSeasonYear, todayISO]);

  // Rule 8: List data
  const listResult = useMemo(() => {
    return buildKisanBalanceList({
      kisans,
      aamads,
      bolis,
      cropSettings,
      asOnDate: asOnDate || todayISO,
      cropFilter: effectiveCropFilter,
      seasonYear: activeSeasonYear,
      onlyPositiveBalance,
      searchQuery,
    });
  }, [
    kisans,
    aamads,
    bolis,
    cropSettings,
    asOnDate,
    todayISO,
    effectiveCropFilter,
    activeSeasonYear,
    onlyPositiveBalance,
    searchQuery,
  ]);

  // Rule 9: Detail data
  const detailResult = useMemo(() => {
    if (!selectedKisanId) return null;
    return buildKisanBalanceDetail({
      mainKisanId: selectedKisanId,
      fromDate: fromDate || defaultSeasonStart,
      toDate: toDate || todayISO,
      kisans,
      aamads,
      bolis,
      jforms,
      buyers,
      cropSettings,
      cropFilter: effectiveCropFilter,
      seasonYear: activeSeasonYear,
    });
  }, [
    selectedKisanId,
    fromDate,
    defaultSeasonStart,
    toDate,
    todayISO,
    kisans,
    aamads,
    bolis,
    jforms,
    buyers,
    cropSettings,
    effectiveCropFilter,
    activeSeasonYear,
  ]);

  const statusLabel = (status: AamadStatus): string => {
    if (status === 'over_sold') return at.overSold;
    if (status === 'partly_sold') return t.boli.partlySold;
    if (status === 'sold') return at.sold;
    return at.pending;
  };

  const statusBadgeClass = (status: AamadStatus): string => {
    if (status === 'over_sold') {
      return 'border-red-300 bg-red-100 text-red-800';
    }
    if (status === 'sold') {
      return 'border-emerald-300 bg-emerald-50 text-[#166534]';
    }
    if (status === 'partly_sold') {
      return 'border-sky-300 bg-sky-50 text-sky-800';
    }
    return 'border-amber-300 bg-amber-50 text-amber-800';
  };

  const formatQtlCell = (qtl: number | null): string => {
    return qtl === null ? '-' : qtl.toFixed(2);
  };

  const openKisanDetail = (kisanId: string) => {
    setSelectedKisanId(kisanId);
    setFromDate(defaultSeasonStart);
    setToDate(asOnDate || todayISO);
  };

  // --- Exports (Rule 10) ---
  const handleExportExcel = () => {
    const wb = XLSX.utils.book_new();

    if (!selectedKisanId) {
      const sheetRows: Array<Array<string | number>> = [
        [activeFirm.name, bb.title],
        [
          `${bb.asOnDate}: ${formatDateIN(asOnDate || todayISO)}  |  ${t.cropSelector.label}: ${activeCropLabel}  |  ${t.seasonYear}: ${activeSeasonYear}`,
        ],
        [],
        [
          bb.col.code,
          bb.col.name,
          bb.col.village,
          bb.col.aadhaar,
          bb.col.aamadBags,
          bb.col.soldBags,
          bb.col.balanceBags,
          bb.col.balanceQtl,
          bb.col.status,
        ],
        ...listResult.rows.map((r) => [
          r.kisan.code,
          r.kisan.name,
          r.kisan.village || '—',
          formatMaskedAadhaar(r.kisan.aadhaar_no) || '—',
          r.aamadBags,
          r.soldBags,
          r.balanceBags,
          r.balanceQtl === null ? '-' : r.balanceQtl,
          statusLabel(r.status),
        ]),
        [
          bb.totalsRow,
          `${listResult.totals.kisanCount}`,
          '',
          '',
          listResult.totals.aamadBags,
          listResult.totals.soldBags,
          listResult.totals.balanceBags,
          listResult.totals.balanceQtl === null ? '-' : listResult.totals.balanceQtl,
          '',
        ],
      ];
      const ws = XLSX.utils.aoa_to_sheet(sheetRows);
      XLSX.utils.book_append_sheet(wb, ws, 'Balance Bags');
      XLSX.writeFile(wb, `balance_bags_${asOnDate || todayISO}.xlsx`);
      return;
    }

    if (!detailResult) return;
    const mk = detailResult.mainKisan;
    const mkMaskedAadhaar = formatMaskedAadhaar(mk?.aadhaar_no);
    const headerMeta = `${mk ? `${mk.code} · ${mk.name}${mkMaskedAadhaar ? ` (${mkMaskedAadhaar})` : ''}` : '—'} | ${bb.fromDate}: ${formatDateIN(detailResult.fromDate)} - ${bb.toDate}: ${formatDateIN(detailResult.toDate)} | ${activeCropLabel}`;

    // Sheet 1: Summary
    const summaryWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.title],
      [headerMeta],
      [],
      [bb.col.aamadBags, bb.col.soldBags, bb.col.balanceBags, bb.col.balanceQtl, bb.col.status],
      [
        detailResult.cards.aamadBags,
        detailResult.cards.soldBags,
        detailResult.cards.balanceBags,
        detailResult.cards.balanceQtl === null ? '-' : detailResult.cards.balanceQtl,
        statusLabel(detailResult.cards.status),
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, summaryWs, 'Summary');

    // Sheet 2: Party-wise
    const partyWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.sec.partyWise],
      [headerMeta],
      [],
      [bb.col.party, bb.col.relation, bb.col.bagsSold, bb.col.qtl, bb.col.amount],
      ...detailResult.partyWise.rows.map((r) => [
        r.partyName,
        getRelationLabel(r.relation, lang),
        r.bagsSold,
        r.qtl,
        r.amount,
      ]),
      [
        bb.totalsRow,
        '',
        detailResult.partyWise.totals.bagsSold,
        detailResult.partyWise.totals.qtl,
        detailResult.partyWise.totals.amount,
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, partyWs, 'Party-wise');

    // Sheet 3: Slip-wise
    const slipWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.sec.slipWise],
      [headerMeta],
      [],
      [
        bb.col.date,
        bb.col.slipNo,
        bb.col.crop,
        bb.col.aamadBags,
        bb.col.soldBags,
        bb.col.balanceBags,
        bb.col.balanceQtl,
        bb.col.status,
      ],
      ...detailResult.slipWise.rows.map((r) => [
        formatDateIN(r.date),
        r.slipNo,
        t.crops[r.cropCode],
        r.aamadBags,
        r.soldBags,
        r.balanceBags,
        r.balanceQtl === null ? '-' : r.balanceQtl,
        statusLabel(r.status),
      ]),
      [
        bb.totalsRow,
        '',
        '',
        detailResult.slipWise.totals.aamadBags,
        detailResult.slipWise.totals.soldBags,
        detailResult.slipWise.totals.balanceBags,
        detailResult.slipWise.totals.balanceQtl === null
          ? '-'
          : detailResult.slipWise.totals.balanceQtl,
        '',
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, slipWs, 'Slip-wise');

    // Sheet 4: Aamad in range
    const aamadWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.sec.aamadInRange],
      [headerMeta],
      [],
      [
        bb.col.date,
        bb.col.slipNo,
        bb.col.crop,
        bb.col.oldBags,
        bb.col.newBags,
        bb.col.totalBags,
        bb.col.qtl,
      ],
      ...detailResult.aamadInRange.rows.map((r) => [
        formatDateIN(r.date),
        r.slipNo,
        t.crops[r.cropCode],
        r.oldBags,
        r.newBags,
        r.totalBags,
        r.qtl,
      ]),
      [
        bb.totalsRow,
        '',
        '',
        detailResult.aamadInRange.totals.oldBags,
        detailResult.aamadInRange.totals.newBags,
        detailResult.aamadInRange.totals.totalBags,
        detailResult.aamadInRange.totals.qtl,
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, aamadWs, 'Aamad Range');

    // Sheet 5: Boli in range
    const boliWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.sec.boliInRange],
      [headerMeta],
      [],
      [
        bb.col.date,
        bb.col.jformNo,
        bb.col.party,
        bb.col.relation,
        bb.col.agency,
        bb.col.slipNo,
        bb.col.oldBags,
        bb.col.newBags,
        bb.col.totalBags,
        bb.col.qtl,
        bb.col.rate,
        bb.col.amount,
      ],
      ...detailResult.boliInRange.rows.map((r) => [
        formatDateIN(r.date),
        r.jformNo,
        r.partyName,
        getRelationLabel(r.relation, lang),
        r.buyerName,
        r.slipNo,
        r.oldBags,
        r.newBags,
        r.totalBags,
        r.qtl,
        r.rate,
        r.amount,
      ]),
      [
        bb.totalsRow,
        '',
        '',
        '',
        '',
        '',
        detailResult.boliInRange.totals.oldBags,
        detailResult.boliInRange.totals.newBags,
        detailResult.boliInRange.totals.totalBags,
        detailResult.boliInRange.totals.qtl,
        '',
        detailResult.boliInRange.totals.amount,
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, boliWs, 'Boli Range');

    // Sheet 6: Running Ledger
    const ledgerWs = XLSX.utils.aoa_to_sheet([
      [activeFirm.name, bb.sec.runningLedger],
      [headerMeta],
      [],
      [
        bb.col.date,
        bb.col.slipNo,
        bb.col.crop,
        bb.col.particulars,
        bb.col.oldBags,
        bb.col.newBags,
        bb.col.plusAamad,
        bb.col.minusBoli,
        bb.col.balanceAfter,
      ],
      [
        formatDateIN(detailResult.fromDate),
        '—',
        '—',
        `${bb.sec.openingBalance} (${bb.sec.openingBefore} ${formatDateIN(detailResult.fromDate)})`,
        '',
        '',
        detailResult.ledger.openingAamadBags,
        detailResult.ledger.openingSoldBags,
        detailResult.ledger.openingBalanceBags,
      ],
      ...detailResult.ledger.rows.map((r) => [
        formatDateIN(r.date),
        r.refNo,
        t.crops[r.cropCode],
        r.particulars,
        r.oldBags,
        r.newBags,
        r.plusBags,
        r.minusBags,
        r.balanceAfter,
      ]),
      [
        formatDateIN(detailResult.toDate),
        '—',
        '—',
        bb.sec.closingBalance,
        '',
        '',
        detailResult.cards.aamadBags,
        detailResult.cards.soldBags,
        detailResult.ledger.closingBalanceBags,
      ],
    ]);
    XLSX.utils.book_append_sheet(wb, ledgerWs, 'Running Ledger');

    const safeCode = (mk?.code || 'kisan').replace(/[^a-zA-Z0-9_-]/g, '_');
    XLSX.writeFile(wb, `balance_bags_${safeCode}_${detailResult.toDate}.xlsx`);
  };

  const handleExportPdfOrShare = async (mode: 'pdf' | 'share') => {
    if (pdfBusy) return;
    const el = document.getElementById('balance-bags-print-sheet');
    if (!el) return;
    setPdfBusy(mode);
    try {
      const kName = detailResult?.mainKisan?.name || '';
      const kCode = detailResult?.mainKisan?.code || '';
      const dateStamp = selectedKisanId ? toDate || todayISO : asOnDate || todayISO;
      const fileName = selectedKisanId
        ? `balance_bags_${kCode || 'kisan'}_${dateStamp}.pdf`
        : `balance_bags_list_${dateStamp}.pdf`;
      const blob = await makePdf(el, fileName, {
        firm: activeFirm,
        dateLabel: formatDateIN(dateStamp),
        cropLabel: activeCropLabel,
      });

      if (mode === 'pdf') {
        downloadPdfBlob(blob, fileName);
      } else {
        const msg = buildDocMessage(settings, 'report', {
          kisan: kName,
          aadhaar:
            selectedKisanId && detailResult
              ? formatMaskedAadhaar(detailResult.mainKisan?.aadhaar_no)
              : '',
          firm: activeFirm.name,
          amount: selectedKisanId && detailResult
            ? `${formatBagsLabel(detailResult.cards.balanceBags, lang)}`
            : `${formatBagsLabel(listResult.totals.balanceBags, lang)}`,
          date: formatDateIN(dateStamp),
          due: '',
          slipno: selectedKisanId ? `${bb.title} - ${kName}` : bb.title,
        });
        await sharePdf(blob, fileName, msg, detailResult?.mainKisan?.mobile);
      }
    } finally {
      setPdfBusy(null);
    }
  };

  const printKisanPhoto =
    settings?.show_kisan_photo_on_slips && detailResult?.mainKisan
      ? photoMap.get(detailResult.mainKisan.id)
      : undefined;

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header Bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {selectedKisanId && (
                <button
                  type="button"
                  onClick={() => setSelectedKisanId(null)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <ArrowLeft className="h-4 w-4 text-[#166534]" />
                  <span>{bb.backToList.replace(/^←\s*/, '')}</span>
                </button>
              )}
              <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
                <Package className="h-6 w-6 text-[#166534]" />
                <span>{bb.title}</span>
              </h1>
              <span
                className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-bold ${
                  isSingleCrop
                    ? 'border-[#166534] bg-[#166534] text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {activeCropLabel}
              </span>
              {detailResult?.reconciliation.hasMismatch && (
                <span className="inline-flex items-center gap-1 rounded-md border border-red-400 bg-red-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  <span>{bb.checkBadge}</span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {activeFirm.name} · {bb.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleExportPdfOrShare('share')}
              disabled={loading || pdfBusy !== null}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{pdfBusy === 'share' ? t.pdfShare.generatingPdf : t.pdfShare.shareWhatsApp}</span>
            </button>
            <button
              type="button"
              onClick={() => handleExportPdfOrShare('pdf')}
              disabled={loading || pdfBusy !== null}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <FileDown className="h-4 w-4 text-[#166534]" />
              <span>{pdfBusy === 'pdf' ? t.pdfShare.generatingPdf : t.pdfShare.downloadPdf}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-50 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>{bb.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap"
            >
              <Printer className="h-4 w-4 text-[#166534]" />
              <span>{bb.printA4}</span>
            </button>
          </div>
        </div>

        {/* LIST VIEW (Rule 8) */}
        {!selectedKisanId && (
          <>
            {/* Filters */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {bb.asOnDate}
                  </label>
                  <input
                    type="date"
                    value={asOnDate}
                    onChange={(e) => setAsOnDate(e.target.value)}
                    className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {t.cropSelector.label}
                  </label>
                  <select
                    disabled={isSingleCrop}
                    value={effectiveCropFilter}
                    onChange={(e) => setCropFilterLocal(e.target.value as 'all' | CropCode)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    <option value="all">{t.cropSelector.allCrops}</option>
                    {CROPS.map((c) => (
                      <option key={c} value={c}>
                        {t.crops[c]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-semibold text-slate-600">
                    {lang === 'pa' ? 'ਖੋਜੋ' : 'Search'}
                  </label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder={bb.searchPlaceholder}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <label className="flex min-h-[44px] flex-1 cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-slate-50/70 px-3 text-xs font-semibold text-slate-800 sm:text-sm">
                    <input
                      type="checkbox"
                      checked={onlyPositiveBalance}
                      onChange={(e) => setOnlyPositiveBalance(e.target.checked)}
                      className="h-4 w-4 rounded accent-[#166534]"
                    />
                    <span className="truncate">{bb.onlyBalancePositive}</span>
                  </label>
                  {(asOnDate !== todayISO || onlyPositiveBalance || searchQuery || cropFilterLocal !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setAsOnDate(todayISO);
                        setCropFilterLocal('all');
                        setOnlyPositiveBalance(false);
                        setSearchQuery('');
                      }}
                      title={t.boli.clearFilters}
                      className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            </section>

            {/* List Table / Mobile Cards */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              {!loading && listResult.rows.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <Package className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-base font-bold text-slate-900">{bb.emptyList}</p>
                </div>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="space-y-3 md:hidden">
                    {listResult.rows.map((r) => (
                      <button
                        key={r.kisan.id}
                        type="button"
                        onClick={() => openKisanDetail(r.kisan.id)}
                        className="w-full rounded-xl border border-slate-200 bg-white p-4 text-left transition-colors hover:border-[#166534]/50"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <KisanAvatar
                              name={r.kisan.name}
                              photoUrl={photoMap.get(r.kisan.id)}
                              subtitle={r.kisan.village}
                              size="sm"
                              enlargeOnTap={false}
                              lang={lang}
                            />
                            <div className="min-w-0">
                              <div className="font-mono-num text-xs font-bold text-[#166534]">
                                {r.kisan.code}
                              </div>
                              <div className="truncate text-base font-bold text-slate-900">
                                {r.kisan.name}
                              </div>
                              <div className="truncate text-xs text-slate-500">
                                {r.kisan.village || '—'}
                                {formatMaskedAadhaar(r.kisan.aadhaar_no) ? (
                                  <span className="font-mono-num">
                                    {' '}
                                    · {formatMaskedAadhaar(r.kisan.aadhaar_no)}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-[11px] font-bold shrink-0 ${statusBadgeClass(
                              r.status
                            )}`}
                          >
                            {statusLabel(r.status)}
                          </span>
                        </div>

                        <div className="mt-3 grid grid-cols-4 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                          <div>
                            <div className="text-slate-500">{bb.col.aamadBags}</div>
                            <div className="font-mono-num font-semibold text-slate-800">
                              {r.aamadBags}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">{bb.col.soldBags}</div>
                            <div className="font-mono-num font-semibold text-slate-800">
                              {r.soldBags}
                            </div>
                          </div>
                          <div>
                            <div className="text-slate-500">{bb.col.balanceBags}</div>
                            <div
                              className={`font-mono-num font-bold ${
                                r.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'
                              }`}
                            >
                              {r.balanceBags}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-slate-500">{bb.col.balanceQtl}</div>
                            <div className="font-mono-num font-bold text-slate-900">
                              {formatQtlCell(r.balanceQtl)}
                            </div>
                          </div>
                        </div>
                      </button>
                    ))}

                    {/* Mobile Totals */}
                    <div className="rounded-xl border border-[#166534]/30 bg-emerald-50/70 p-3.5 text-xs">
                      <div className="font-bold text-[#166534]">
                        {bb.totalsRow} ({listResult.totals.kisanCount})
                      </div>
                      <div className="mt-2 grid grid-cols-4 gap-2">
                        <div>
                          <div className="text-slate-500">{bb.col.aamadBags}</div>
                          <div className="font-mono-num font-bold text-slate-900">
                            {listResult.totals.aamadBags}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">{bb.col.soldBags}</div>
                          <div className="font-mono-num font-bold text-slate-900">
                            {listResult.totals.soldBags}
                          </div>
                        </div>
                        <div>
                          <div className="text-slate-500">{bb.col.balanceBags}</div>
                          <div
                            className={`font-mono-num font-bold ${
                              listResult.totals.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'
                            }`}
                          >
                            {listResult.totals.balanceBags}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-slate-500">{bb.col.balanceQtl}</div>
                          <div className="font-mono-num font-bold text-slate-900">
                            {formatQtlCell(listResult.totals.balanceQtl)}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-3 pr-3">{bb.col.code}</th>
                          <th className="py-3 px-3">{bb.col.name}</th>
                          <th className="py-3 px-3">{bb.col.village}</th>
                          <th className="py-3 px-3">{bb.col.aadhaar}</th>
                          <th className="py-3 px-3 text-right">{bb.col.aamadBags}</th>
                          <th className="py-3 px-3 text-right">{bb.col.soldBags}</th>
                          <th className="py-3 px-3 text-right">{bb.col.balanceBags}</th>
                          <th className="py-3 px-3 text-right">{bb.col.balanceQtl}</th>
                          <th className="py-3 pl-3 text-right">{bb.col.status}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {listResult.rows.map((r) => (
                          <tr
                            key={r.kisan.id}
                            onClick={() => openKisanDetail(r.kisan.id)}
                            className="cursor-pointer transition-colors hover:bg-emerald-50/40"
                          >
                            <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                              {r.kisan.code}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-2.5">
                                <KisanAvatar
                                  name={r.kisan.name}
                                  photoUrl={photoMap.get(r.kisan.id)}
                                  subtitle={r.kisan.village}
                                  size="xs"
                                  enlargeOnTap={false}
                                  lang={lang}
                                />
                                <span className="font-semibold text-slate-900">{r.kisan.name}</span>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-600">{r.kisan.village || '—'}</td>
                            <td className="font-mono-num py-3 px-3 text-xs text-slate-600">
                              {formatMaskedAadhaar(r.kisan.aadhaar_no) || '—'}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                              {r.aamadBags}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                              {r.soldBags}
                            </td>
                            <td
                              className={`font-mono-num py-3 px-3 text-right font-bold ${
                                r.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'
                              }`}
                            >
                              {r.balanceBags}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-900">
                              {formatQtlCell(r.balanceQtl)}
                            </td>
                            <td className="py-3 pl-3 text-right">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 text-xs font-bold ${statusBadgeClass(
                                  r.status
                                )}`}
                              >
                                {statusLabel(r.status)}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-300 bg-emerald-50/70 font-bold text-slate-900">
                          <td className="py-3 pr-3">{bb.totalsRow}</td>
                          <td className="font-mono-num py-3 px-3">{listResult.totals.kisanCount}</td>
                          <td className="py-3 px-3" />
                          <td className="py-3 px-3" />
                          <td className="font-mono-num py-3 px-3 text-right">
                            {listResult.totals.aamadBags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right">
                            {listResult.totals.soldBags}
                          </td>
                          <td
                            className={`font-mono-num py-3 px-3 text-right ${
                              listResult.totals.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'
                            }`}
                          >
                            {listResult.totals.balanceBags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right">
                            {formatQtlCell(listResult.totals.balanceQtl)}
                          </td>
                          <td className="py-3 pl-3" />
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}
            </section>
          </>
        )}

        {/* DETAIL VIEW (Rule 9) */}
        {selectedKisanId && detailResult && (
          <>
            {/* Kisan Header + Date Range Controls */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3.5">
                  <KisanAvatar
                    name={detailResult.mainKisan?.name || '—'}
                    photoUrl={photoMap.get(selectedKisanId)}
                    subtitle={detailResult.mainKisan?.village}
                    size="lg"
                    lang={lang}
                  />
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[#166534]">
                        {detailResult.mainKisan?.code || '—'}
                      </span>
                      <h2 className="text-xl font-bold text-slate-900">
                        {detailResult.mainKisan?.name || '—'}
                      </h2>
                      <span
                        className={`rounded-md border px-2 py-0.5 text-xs font-bold ${statusBadgeClass(
                          detailResult.cards.status
                        )}`}
                      >
                        {statusLabel(detailResult.cards.status)}
                      </span>
                      {detailResult.reconciliation.hasMismatch && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-red-400 bg-red-600 px-2.5 py-0.5 text-xs font-extrabold text-white">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          <span>{bb.checkBadge}</span>
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      {[
                        detailResult.mainKisan?.village,
                        detailResult.mainKisan?.mobile,
                        formatMaskedAadhaar(detailResult.mainKisan?.aadhaar_no)
                          ? `${t.kisan.aadhaarLabelShort}: ${formatMaskedAadhaar(detailResult.mainKisan?.aadhaar_no)}`
                          : '',
                        `${bb.closingAsOn}: ${formatDateIN(detailResult.toDate)}`,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 sm:flex sm:items-end">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {bb.fromDate}
                    </label>
                    <input
                      type="date"
                      value={fromDate}
                      onChange={(e) => setFromDate(e.target.value)}
                      className="font-mono-num min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-600">
                      {bb.toDate}
                    </label>
                    <input
                      type="date"
                      value={toDate}
                      onChange={(e) => setToDate(e.target.value)}
                      className="font-mono-num min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  {!isSingleCrop && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-600">
                        {t.cropSelector.label}
                      </label>
                      <select
                        value={effectiveCropFilter}
                        onChange={(e) => setCropFilterLocal(e.target.value as 'all' | CropCode)}
                        className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                      >
                        <option value="all">{t.cropSelector.allCrops}</option>
                        {CROPS.map((c) => (
                          <option key={c} value={c}>
                            {t.crops[c]}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {detailResult.reconciliation.hasMismatch && (
                <div className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-red-900">
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
                    <span>{bb.checkMismatchWarn}</span>
                  </div>
                  <ul className="mt-1.5 list-disc pl-5 font-mono-num">
                    {detailResult.reconciliation.mismatches.map((m, i) => (
                      <li key={i}>{m}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            {/* a. Summary Cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-500">{bb.col.aamadBags}</div>
                <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
                  {formatBagsLabel(detailResult.cards.aamadBags, lang)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-500">{bb.col.soldBags}</div>
                <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
                  {formatBagsLabel(detailResult.cards.soldBags, lang)}
                </div>
              </div>

              <div
                className={`rounded-2xl border p-4 ${
                  detailResult.cards.balanceBags < 0
                    ? 'border-red-300 bg-red-50/70'
                    : 'border-[#166534]/30 bg-emerald-50/60'
                }`}
              >
                <div
                  className={`text-xs font-semibold ${
                    detailResult.cards.balanceBags < 0 ? 'text-red-800' : 'text-[#166534]'
                  }`}
                >
                  {bb.col.balanceBags} / {bb.col.balanceQtl}
                </div>
                <div className="mt-1.5 flex items-baseline gap-2.5">
                  <span
                    className={`font-mono-num text-2xl font-bold ${
                      detailResult.cards.balanceBags < 0 ? 'text-red-700' : 'text-slate-900'
                    }`}
                  >
                    {formatBagsLabel(detailResult.cards.balanceBags, lang)}
                  </span>
                  <span className="font-mono-num text-sm font-bold text-slate-600">
                    (
                    {detailResult.cards.balanceQtl === null
                      ? '-'
                      : `${detailResult.cards.balanceQtl.toFixed(2)} ${lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}`}
                    )
                  </span>
                </div>
              </div>
            </div>

            {/* b. Party-wise */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-base font-bold text-slate-900">{bb.sec.partyWise}</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[540px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">{bb.col.party}</th>
                      <th className="py-2.5 px-3">{bb.col.relation}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.bagsSold}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.qtl}</th>
                      <th className="py-2.5 pl-3 text-right">{bb.col.amount}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {detailResult.partyWise.rows.map((r) => (
                      <tr key={r.partyId} className="hover:bg-slate-50">
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-2">
                            <KisanAvatar
                              name={r.partyName}
                              photoUrl={photoMap.get(r.partyId)}
                              size="xs"
                              enlargeOnTap={false}
                              lang={lang}
                            />
                            <span className="font-semibold text-slate-900">{r.partyName}</span>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          {getRelationLabel(r.relation, lang)}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                          {r.bagsSold}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                          {r.qtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num py-2.5 pl-3 text-right font-semibold text-slate-900">
                          {formatINR(r.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                      <td className="py-2.5 pr-3" colSpan={2}>
                        {bb.totalsRow}
                      </td>
                      <td className="font-mono-num py-2.5 px-3 text-right">
                        {detailResult.partyWise.totals.bagsSold}
                      </td>
                      <td className="font-mono-num py-2.5 px-3 text-right">
                        {detailResult.partyWise.totals.qtl.toFixed(2)}
                      </td>
                      <td className="font-mono-num py-2.5 pl-3 text-right text-[#166534]">
                        {formatINR(detailResult.partyWise.totals.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>

            {/* c. Slip-wise (as on To date) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-base font-bold text-slate-900">{bb.sec.slipWise}</h3>
              {detailResult.slipWise.rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">{bb.emptySlips}</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[660px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{bb.col.date}</th>
                        <th className="py-2.5 px-3">{bb.col.slipNo}</th>
                        <th className="py-2.5 px-3">{bb.col.crop}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.aamadBags}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.soldBags}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.balanceBags}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.balanceQtl}</th>
                        <th className="py-2.5 pl-3 text-right">{bb.col.status}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailResult.slipWise.rows.map((r) => (
                        <tr key={r.slipId} className="hover:bg-slate-50">
                          <td className="font-mono-num py-2.5 pr-3 text-slate-700">
                            {formatDateIN(r.date)}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 font-semibold text-slate-900">
                            {r.slipNo}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{t.crops[r.cropCode]}</td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                            {r.aamadBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                            {r.soldBags}
                          </td>
                          <td
                            className={`font-mono-num py-2.5 px-3 text-right font-bold ${
                              r.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'
                            }`}
                          >
                            {r.balanceBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                            {formatQtlCell(r.balanceQtl)}
                          </td>
                          <td className="py-2.5 pl-3 text-right">
                            <span
                              className={`inline-block rounded-md border px-2 py-0.5 text-xs font-bold ${statusBadgeClass(
                                r.status
                              )}`}
                            >
                              {statusLabel(r.status)}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td className="py-2.5 pr-3" colSpan={3}>
                          {bb.totalsRow}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right">
                          {detailResult.slipWise.totals.aamadBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right">
                          {detailResult.slipWise.totals.soldBags}
                        </td>
                        <td
                          className={`font-mono-num py-2.5 px-3 text-right ${
                            detailResult.slipWise.totals.balanceBags < 0
                              ? 'text-red-700'
                              : 'text-[#166534]'
                          }`}
                        >
                          {detailResult.slipWise.totals.balanceBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right">
                          {formatQtlCell(detailResult.slipWise.totals.balanceQtl)}
                        </td>
                        <td className="py-2.5 pl-3" />
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* d. Aamad in range */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-base font-bold text-slate-900">{bb.sec.aamadInRange}</h3>
              {detailResult.aamadInRange.rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">{bb.emptyAamadRange}</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[600px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{bb.col.date}</th>
                        <th className="py-2.5 px-3">{bb.col.slipNo}</th>
                        <th className="py-2.5 px-3">{bb.col.crop}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.oldBags}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.newBags}</th>
                        <th className="py-2.5 px-3 text-right">{bb.col.totalBags}</th>
                        <th className="py-2.5 pl-3 text-right">{bb.col.qtl}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailResult.aamadInRange.rows.map((r) => (
                        <tr key={r.slipId} className="hover:bg-slate-50">
                          <td className="font-mono-num py-2.5 pr-3 text-slate-700">
                            {formatDateIN(r.date)}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 font-semibold text-slate-900">
                            {r.slipNo}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{t.crops[r.cropCode]}</td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                            {r.oldBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                            {r.newBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right font-bold text-[#166534]">
                            {r.totalBags}
                          </td>
                          <td className="font-mono-num py-2.5 pl-3 text-right font-semibold text-slate-900">
                            {r.qtl.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td className="py-2.5 pr-3" colSpan={3}>
                          {bb.totalsRow}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right">
                          {detailResult.aamadInRange.totals.oldBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right">
                          {detailResult.aamadInRange.totals.newBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-3 text-right text-[#166534]">
                          {detailResult.aamadInRange.totals.totalBags}
                        </td>
                        <td className="font-mono-num py-2.5 pl-3 text-right">
                          {detailResult.aamadInRange.totals.qtl.toFixed(2)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* e. Boli in range */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-base font-bold text-slate-900">{bb.sec.boliInRange}</h3>
              {detailResult.boliInRange.rows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">{bb.emptyBoliRange}</p>
              ) : (
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{bb.col.date}</th>
                        <th className="py-2.5 px-2.5">{bb.col.jformNo}</th>
                        <th className="py-2.5 px-2.5">{bb.col.party}</th>
                        <th className="py-2.5 px-2.5">{bb.col.relation}</th>
                        <th className="py-2.5 px-2.5">{bb.col.agency}</th>
                        <th className="py-2.5 px-2.5">{bb.col.slipNo}</th>
                        <th className="py-2.5 px-2.5 text-right">{bb.col.oldBags}</th>
                        <th className="py-2.5 px-2.5 text-right">{bb.col.newBags}</th>
                        <th className="py-2.5 px-2.5 text-right">{bb.col.totalBags}</th>
                        <th className="py-2.5 px-2.5 text-right">{bb.col.qtl}</th>
                        <th className="py-2.5 px-2.5 text-right">{bb.col.rate}</th>
                        <th className="py-2.5 pl-2.5 text-right">{bb.col.amount}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {detailResult.boliInRange.rows.map((r) => (
                        <tr key={r.boliId} className="hover:bg-slate-50">
                          <td className="font-mono-num py-2.5 pr-3 text-slate-700">
                            {formatDateIN(r.date)}
                          </td>
                          <td className="font-mono-num py-2.5 px-2.5 font-bold text-[#166534]">
                            {r.jformNo}
                          </td>
                          <td className="py-2.5 px-2.5 font-semibold text-slate-900">
                            {r.partyName}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600">
                            {getRelationLabel(r.relation, lang)}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-800">{r.buyerName}</td>
                          <td className="font-mono-num py-2.5 px-2.5 text-slate-700">{r.slipNo}</td>
                          <td className="font-mono-num py-2.5 px-2.5 text-right text-slate-700">
                            {r.oldBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-2.5 text-right text-slate-700">
                            {r.newBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-2.5 text-right font-bold text-slate-900">
                            {r.totalBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-2.5 text-right text-slate-800">
                            {r.qtl.toFixed(2)}
                          </td>
                          <td className="font-mono-num py-2.5 px-2.5 text-right text-slate-700">
                            {formatINR(r.rate)}
                          </td>
                          <td className="font-mono-num py-2.5 pl-2.5 text-right font-semibold text-slate-900">
                            {formatINR(r.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-300 bg-slate-50 font-bold text-slate-900">
                        <td className="py-2.5 pr-3" colSpan={6}>
                          {bb.totalsRow}
                        </td>
                        <td className="font-mono-num py-2.5 px-2.5 text-right">
                          {detailResult.boliInRange.totals.oldBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-2.5 text-right">
                          {detailResult.boliInRange.totals.newBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-2.5 text-right">
                          {detailResult.boliInRange.totals.totalBags}
                        </td>
                        <td className="font-mono-num py-2.5 px-2.5 text-right">
                          {detailResult.boliInRange.totals.qtl.toFixed(2)}
                        </td>
                        <td className="py-2.5 px-2.5" />
                        <td className="font-mono-num py-2.5 pl-2.5 text-right text-[#166534]">
                          {formatINR(detailResult.boliInRange.totals.amount)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
            </section>

            {/* f. Running Ledger */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h3 className="text-base font-bold text-slate-900">{bb.sec.runningLedger}</h3>
              <div className="mt-3 overflow-x-auto">
                <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">{bb.col.date}</th>
                      <th className="py-2.5 px-3">{bb.col.slipNo}</th>
                      <th className="py-2.5 px-3">{bb.col.crop}</th>
                      <th className="py-2.5 px-3">{bb.col.particulars}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.oldBags}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.newBags}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.plusAamad}</th>
                      <th className="py-2.5 px-3 text-right">{bb.col.minusBoli}</th>
                      <th className="py-2.5 pl-3 text-right">{bb.col.balanceAfter}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {/* Opening Balance Row */}
                    <tr className="bg-slate-50/80 font-semibold text-slate-700">
                      <td className="font-mono-num py-2.5 pr-3">
                        {formatDateIN(detailResult.fromDate)}
                      </td>
                      <td className="py-2.5 px-3">—</td>
                      <td className="py-2.5 px-3">—</td>
                      <td className="py-2.5 px-3">
                        {bb.sec.openingBalance} ({bb.sec.openingBefore}{' '}
                        {formatDateIN(detailResult.fromDate)})
                      </td>
                      <td className="py-2.5 px-3 text-right">—</td>
                      <td className="py-2.5 px-3 text-right">—</td>
                      <td className="font-mono-num py-2.5 px-3 text-right">
                        {detailResult.ledger.openingAamadBags}
                      </td>
                      <td className="font-mono-num py-2.5 px-3 text-right">
                        {detailResult.ledger.openingSoldBags}
                      </td>
                      <td
                        className={`font-mono-num py-2.5 pl-3 text-right font-bold ${
                          detailResult.ledger.openingBalanceBags < 0
                            ? 'text-red-700'
                            : 'text-slate-900'
                        }`}
                      >
                        {detailResult.ledger.openingBalanceBags}
                      </td>
                    </tr>

                    {detailResult.ledger.rows.length === 0 ? (
                      <tr>
                        <td colSpan={9} className="py-6 text-center text-sm text-slate-500">
                          {bb.emptyLedger}
                        </td>
                      </tr>
                    ) : (
                      detailResult.ledger.rows.map((r) => (
                        <tr key={r.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-2.5 pr-3 text-slate-700">
                            {formatDateIN(r.date)}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 font-semibold text-slate-800">
                            {r.refNo}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700">{t.crops[r.cropCode]}</td>
                          <td className="py-2.5 px-3 text-slate-800">
                            <span
                              className={`mr-2 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                                r.kind === 'aamad'
                                  ? 'bg-emerald-100 text-[#166534]'
                                  : 'bg-amber-100 text-amber-800'
                              }`}
                            >
                              {r.kind === 'aamad' ? at.title : t.boli.title}
                            </span>
                            <span>{r.particulars}</span>
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                            {r.oldBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                            {r.newBags}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-[#166534]">
                            {r.plusBags > 0 ? `+${r.plusBags}` : '—'}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-amber-700">
                            {r.minusBags > 0 ? `-${r.minusBags}` : '—'}
                          </td>
                          <td
                            className={`font-mono-num py-2.5 pl-3 text-right font-bold ${
                              r.balanceAfter < 0 ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {r.balanceAfter}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-300 bg-emerald-50/70 font-bold text-slate-900">
                      <td className="font-mono-num py-3 pr-3">
                        {formatDateIN(detailResult.toDate)}
                      </td>
                      <td className="py-3 px-3" colSpan={5}>
                        {bb.sec.closingBalance} ({bb.closingAsOn})
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right text-[#166534]">
                        {detailResult.cards.aamadBags}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right text-amber-700">
                        {detailResult.cards.soldBags}
                      </td>
                      <td
                        className={`font-mono-num py-3 pl-3 text-right text-base ${
                          detailResult.ledger.closingBalanceBags < 0
                            ? 'text-red-700'
                            : 'text-[#166534]'
                        }`}
                      >
                        {detailResult.ledger.closingBalanceBags}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </section>
          </>
        )}
      </div>

      {/* A4 Print Sheet (List or Detail) */}
      <div
        id="balance-bags-print-sheet"
        className="print-sheet hidden text-slate-900 print:block"
      >
        <div className="mb-4 border-b-2 border-[#166534] pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {activeFirm.logo_url ? (
                <img
                  src={activeFirm.logo_url}
                  alt={activeFirm.name}
                  className="h-12 w-12 rounded-lg border border-slate-300 object-contain"
                />
              ) : null}
              <div>
                <h2 className="text-xl font-bold text-[#166534]">{activeFirm.name}</h2>
                {activeFirm.address && (
                  <p className="text-xs text-slate-600">{activeFirm.address}</p>
                )}
              </div>
            </div>
            <div className="text-right text-xs text-slate-700">
              <div className="text-sm font-bold text-slate-900">{bb.title}</div>
              <div className="font-mono-num mt-0.5">
                {selectedKisanId
                  ? `${bb.fromDate}: ${formatDateIN(detailResult?.fromDate || fromDate)} · ${bb.toDate}: ${formatDateIN(detailResult?.toDate || toDate)}`
                  : `${bb.asOnDate}: ${formatDateIN(asOnDate || todayISO)}`}
              </div>
              <div className="mt-0.5 font-semibold text-[#166534]">
                {t.cropSelector.headingCropPrefix}: {activeCropLabel} · {t.seasonYear}:{' '}
                {activeSeasonYear}
              </div>
            </div>
          </div>
        </div>

        {/* Print Sheet: List */}
        {!selectedKisanId && (
          <table className="w-full border-collapse border border-slate-400 text-[11px]">
            <thead>
              <tr className="bg-slate-100 font-bold">
                <th className="border border-slate-400 px-2 py-1.5 text-left">{bb.col.code}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">{bb.col.name}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">{bb.col.village}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-left">{bb.col.aadhaar}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">{bb.col.aamadBags}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">{bb.col.soldBags}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">{bb.col.balanceBags}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">{bb.col.balanceQtl}</th>
                <th className="border border-slate-400 px-2 py-1.5 text-right">{bb.col.status}</th>
              </tr>
            </thead>
            <tbody>
              {listResult.rows.map((r) => (
                <tr key={r.kisan.id}>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 font-semibold">
                    {r.kisan.code}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 font-semibold">{r.kisan.name}</td>
                  <td className="border border-slate-300 px-2 py-1">{r.kisan.village || '—'}</td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1">
                    {formatMaskedAadhaar(r.kisan.aadhaar_no) || '—'}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                    {r.aamadBags}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                    {r.soldBags}
                  </td>
                  <td
                    className={`font-mono-num border border-slate-300 px-2 py-1 text-right font-bold ${
                      r.balanceBags < 0 ? 'text-red-700' : ''
                    }`}
                  >
                    {r.balanceBags}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                    {formatQtlCell(r.balanceQtl)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1 text-right">
                    {statusLabel(r.status)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="bg-emerald-50 font-bold">
                <td className="border border-slate-400 px-2 py-1.5">{bb.totalsRow}</td>
                <td className="font-mono-num border border-slate-400 px-2 py-1.5">
                  {listResult.totals.kisanCount}
                </td>
                <td className="border border-slate-400 px-2 py-1.5" />
                <td className="border border-slate-400 px-2 py-1.5" />
                <td className="font-mono-num border border-slate-400 px-2 py-1.5 text-right">
                  {listResult.totals.aamadBags}
                </td>
                <td className="font-mono-num border border-slate-400 px-2 py-1.5 text-right">
                  {listResult.totals.soldBags}
                </td>
                <td className="font-mono-num border border-slate-400 px-2 py-1.5 text-right">
                  {listResult.totals.balanceBags}
                </td>
                <td className="font-mono-num border border-slate-400 px-2 py-1.5 text-right">
                  {formatQtlCell(listResult.totals.balanceQtl)}
                </td>
                <td className="border border-slate-400 px-2 py-1.5" />
              </tr>
            </tfoot>
          </table>
        )}

        {/* Print Sheet: Detail */}
        {selectedKisanId && detailResult && (
          <div className="space-y-4 text-[11px]">
            <div className="flex items-center justify-between rounded-lg border border-slate-300 bg-slate-50 px-3 py-2">
              <div className="flex items-center gap-2.5">
                {printKisanPhoto && (
                  <img
                    src={printKisanPhoto}
                    alt={detailResult.mainKisan?.name || ''}
                    className="h-10 w-10 rounded-full border border-slate-300 object-cover"
                  />
                )}
                <div>
                  <div className="text-sm font-bold">
                    {detailResult.mainKisan?.code} · {detailResult.mainKisan?.name}
                  </div>
                  <div className="text-slate-600">
                    {detailResult.mainKisan?.village || '—'} ·{' '}
                    {detailResult.mainKisan?.mobile || '—'}
                    {formatMaskedAadhaar(detailResult.mainKisan?.aadhaar_no)
                      ? ` · ${t.kisan.aadhaarLabelShort}: ${formatMaskedAadhaar(detailResult.mainKisan?.aadhaar_no)}`
                      : ''}
                  </div>
                </div>
              </div>
              <div className="text-right font-bold">
                <div>
                  {bb.col.aamadBags}: {detailResult.cards.aamadBags} | {bb.col.soldBags}:{' '}
                  {detailResult.cards.soldBags}
                </div>
                <div className={detailResult.cards.balanceBags < 0 ? 'text-red-700' : 'text-[#166534]'}>
                  {bb.col.balanceBags}: {detailResult.cards.balanceBags} (
                  {formatQtlCell(detailResult.cards.balanceQtl)}{' '}
                  {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}) · {statusLabel(detailResult.cards.status)}
                </div>
              </div>
            </div>

            {detailResult.reconciliation.hasMismatch && (
              <div className="border border-red-400 bg-red-50 px-3 py-2 font-bold text-red-800">
                {bb.checkBadge}: {detailResult.reconciliation.mismatches.join('; ')}
              </div>
            )}

            {/* b. Party-wise */}
            <div>
              <h4 className="mb-1 font-bold">{bb.sec.partyWise}</h4>
              <table className="w-full border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.party}</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.relation}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.bagsSold}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.qtl}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.amount}</th>
                  </tr>
                </thead>
                <tbody>
                  {detailResult.partyWise.rows.map((r) => (
                    <tr key={r.partyId}>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">{r.partyName}</td>
                      <td className="border border-slate-300 px-2 py-1">
                        {getRelationLabel(r.relation, lang)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.bagsSold}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.qtl.toFixed(2)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {formatINR(r.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={2} className="border border-slate-400 px-2 py-1">
                      {bb.totalsRow}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.partyWise.totals.bagsSold}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.partyWise.totals.qtl.toFixed(2)}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {formatINR(detailResult.partyWise.totals.amount)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* c. Slip-wise */}
            <div>
              <h4 className="mb-1 font-bold">{bb.sec.slipWise}</h4>
              <table className="w-full border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.date}</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.slipNo}</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.crop}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.aamadBags}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.soldBags}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.balanceBags}</th>
                  </tr>
                </thead>
                <tbody>
                  {detailResult.slipWise.rows.map((r) => (
                    <tr key={r.slipId}>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">
                        {formatDateIN(r.date)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">{r.slipNo}</td>
                      <td className="border border-slate-300 px-2 py-1">{t.crops[r.cropCode]}</td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.aamadBags}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.soldBags}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-bold">
                        {r.balanceBags}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    <td colSpan={3} className="border border-slate-400 px-2 py-1">
                      {bb.totalsRow}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.slipWise.totals.aamadBags}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.slipWise.totals.soldBags}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.slipWise.totals.balanceBags}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* d. Aamad in range */}
            {detailResult.aamadInRange.rows.length > 0 && (
              <div>
                <h4 className="mb-1 font-bold">{bb.sec.aamadInRange}</h4>
                <table className="w-full border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 font-bold">
                      <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.date}</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.slipNo}</th>
                      <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.crop}</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.oldBags}</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.newBags}</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.totalBags}</th>
                      <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.qtl}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailResult.aamadInRange.rows.map((r) => (
                      <tr key={r.slipId}>
                        <td className="font-mono-num border border-slate-300 px-2 py-1">
                          {formatDateIN(r.date)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1">{r.slipNo}</td>
                        <td className="border border-slate-300 px-2 py-1">{t.crops[r.cropCode]}</td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {r.oldBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {r.newBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-bold">
                          {r.totalBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {r.qtl.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={3} className="border border-slate-400 px-2 py-1">
                        {bb.totalsRow}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                        {detailResult.aamadInRange.totals.oldBags}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                        {detailResult.aamadInRange.totals.newBags}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                        {detailResult.aamadInRange.totals.totalBags}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                        {detailResult.aamadInRange.totals.qtl.toFixed(2)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* e. Boli in range */}
            {detailResult.boliInRange.rows.length > 0 && (
              <div>
                <h4 className="mb-1 font-bold">{bb.sec.boliInRange}</h4>
                <table className="w-full border-collapse border border-slate-400">
                  <thead>
                    <tr className="bg-slate-100 font-bold">
                      <th className="border border-slate-400 px-1.5 py-1 text-left">{bb.col.date}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-left">{bb.col.jformNo}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-left">{bb.col.party}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-left">{bb.col.agency}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-left">{bb.col.slipNo}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">{bb.col.totalBags}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">{bb.col.qtl}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">{bb.col.rate}</th>
                      <th className="border border-slate-400 px-1.5 py-1 text-right">{bb.col.amount}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailResult.boliInRange.rows.map((r) => (
                      <tr key={r.boliId}>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1">
                          {formatDateIN(r.date)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1">
                          {r.jformNo}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1">
                          {r.partyName} ({getRelationLabel(r.relation, lang)})
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1">{r.buyerName}</td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1">{r.slipNo}</td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {r.totalBags} ({r.oldBags}+{r.newBags})
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {r.qtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {formatINR(r.rate)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {formatINR(r.amount)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={5} className="border border-slate-400 px-1.5 py-1">
                        {bb.totalsRow}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-1.5 py-1 text-right">
                        {detailResult.boliInRange.totals.totalBags}
                      </td>
                      <td className="font-mono-num border border-slate-400 px-1.5 py-1 text-right">
                        {detailResult.boliInRange.totals.qtl.toFixed(2)}
                      </td>
                      <td className="border border-slate-400 px-1.5 py-1" />
                      <td className="font-mono-num border border-slate-400 px-1.5 py-1 text-right">
                        {formatINR(detailResult.boliInRange.totals.amount)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}

            {/* f. Running Ledger */}
            <div>
              <h4 className="mb-1 font-bold">{bb.sec.runningLedger}</h4>
              <table className="w-full border-collapse border border-slate-400">
                <thead>
                  <tr className="bg-slate-100 font-bold">
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.date}</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.slipNo}</th>
                    <th className="border border-slate-400 px-2 py-1 text-left">{bb.col.particulars}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.plusAamad}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.minusBoli}</th>
                    <th className="border border-slate-400 px-2 py-1 text-right">{bb.col.balanceAfter}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-slate-50 font-semibold">
                    <td className="font-mono-num border border-slate-300 px-2 py-1">
                      {formatDateIN(detailResult.fromDate)}
                    </td>
                    <td className="border border-slate-300 px-2 py-1">—</td>
                    <td className="border border-slate-300 px-2 py-1">{bb.sec.openingBalance}</td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {detailResult.ledger.openingAamadBags}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {detailResult.ledger.openingSoldBags}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {detailResult.ledger.openingBalanceBags}
                    </td>
                  </tr>
                  {detailResult.ledger.rows.map((r) => (
                    <tr key={r.id}>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">
                        {formatDateIN(r.date)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">{r.refNo}</td>
                      <td className="border border-slate-300 px-2 py-1">{r.particulars}</td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.plusBags > 0 ? `+${r.plusBags}` : '—'}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {r.minusBags > 0 ? `-${r.minusBags}` : '—'}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-bold">
                        {r.balanceAfter}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-emerald-50 font-bold">
                    <td className="font-mono-num border border-slate-400 px-2 py-1">
                      {formatDateIN(detailResult.toDate)}
                    </td>
                    <td colSpan={2} className="border border-slate-400 px-2 py-1">
                      {bb.sec.closingBalance}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.cards.aamadBags}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.cards.soldBags}
                    </td>
                    <td className="font-mono-num border border-slate-400 px-2 py-1 text-right">
                      {detailResult.ledger.closingBalanceBags}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>
        )}
      </div>
    </>
  );
};
