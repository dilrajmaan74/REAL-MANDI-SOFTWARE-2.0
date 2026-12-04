import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Download, FileBarChart, FileDown, MessageCircle, Printer, RotateCcw} from 'lucide-react';
import * as XLSX from 'xlsx';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {formatBagsLabel, getAamadBags, getBardanaBagType} from '../lib/bagUtils';
import {useCrop} from '../lib/cropContext';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  buildPartyBreakdownRows,
  formatPartyLabel,
  getMainKisans,
  isLinkedParty,
  resolveMainKisanId,
  resolvePartyAndMain,
} from '../lib/linkedParties';
import {
  computeAllKisanLedgers,
  computeBoliLiftedMap,
  computeBoliPaidMap,
  diffDaysISO,
  getTodayISO,
  loadFirmDataset,
  round2,
  type FirmDataset,
} from '../lib/mandiCalcs';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildDocMessage} from '../lib/templates';
import type {CropCode, Firm, FirmCropSetting, FirmSettings, Lang} from '../types/mandi';

interface ReportsViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
  cropSettings: FirmCropSetting[];
}

type ReportId =
  | 'daily_aamad_kharid'
  | 'crop_summary'
  | 'kisan_ledger'
  | 'udhaar_due_long_pending'
  | 'agency_boli_lifting'
  | 'bardana_stock'
  | 'labour_hisaab'
  | 'jform_payment_pending'
  | 'commission_summary'
  | 'interest_report'
  | 'season_summary';

const REPORT_IDS: ReportId[] = [
  'daily_aamad_kharid',
  'crop_summary',
  'kisan_ledger',
  'udhaar_due_long_pending',
  'agency_boli_lifting',
  'bardana_stock',
  'labour_hisaab',
  'jform_payment_pending',
  'commission_summary',
  'interest_report',
  'season_summary',
];

const CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];
const NON_CROP_REPORTS: ReportId[] = [
  'kisan_ledger',
  'udhaar_due_long_pending',
  'bardana_stock',
  'interest_report',
];

interface ReportTableData {
  title?: string;
  sheetName: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  totalsRow: Array<string | number>;
  numericCols: number[];
  currencyCols: number[];
  bagsCols?: number[];
}

export const ReportsView: React.FC<ReportsViewProps> = ({
  lang,
  activeFirm,
  settings,
  cropSettings,
}) => {
  const t = TEXT[lang];
  const rt = t.reports;
  const {crop, isSingleCrop} = useCrop();
  const todayISO = getTodayISO();

  const [dataset, setDataset] = useState<FirmDataset | null>(null);
  const [loading, setLoading] = useState(true);
  const [pdfBusy, setPdfBusy] = useState<'pdf' | 'share' | null>(null);

  const [selectedReport, setSelectedReport] = useState<ReportId>('daily_aamad_kharid');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState(todayISO);
  const [seasonFilter, setSeasonFilter] = useState(settings?.season_year || '2026-27');
  const [cropFilter, setCropFilter] = useState<'all' | CropCode>('all');
  const [kisanFilter, setKisanFilter] = useState('all');
  const [agencyFilter, setAgencyFilter] = useState('all');

  const isNonCropReport = NON_CROP_REPORTS.includes(selectedReport);
  const effectiveCropFilter: 'all' | CropCode = isNonCropReport
    ? 'all'
    : isSingleCrop
      ? crop
      : cropFilter;
  const activeReportCropLabel =
    effectiveCropFilter === 'all' ? rt.allCrops : t.crops[effectiveCropFilter];

  useEffect(() => {
    if (settings?.season_year) {
      setSeasonFilter(settings.season_year);
    }
  }, [settings?.season_year]);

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

  const clearFilters = () => {
    setFromDate('');
    setToDate(todayISO);
    setSeasonFilter(settings?.season_year || '2026-27');
    setCropFilter('all');
    setKisanFilter('all');
    setAgencyFilter('all');
  };

  const inRange = useCallback(
    (date: string) => {
      if (fromDate && date < fromDate) return false;
      if (toDate && date > toDate) return false;
      return true;
    },
    [fromDate, toDate]
  );

  const reportTables: ReportTableData[] = useMemo(() => {
    if (!dataset) return [];

    const col = rt.col;
    const kisanMap = new Map(dataset.kisans.map((k) => [k.id, k]));
    const buyerMap = new Map(dataset.buyers.map((b) => [b.id, b]));
    const jformByBoli = new Map(dataset.jforms.map((j) => [j.boli_id, j]));
    const effectiveAsOnDate = toDate || todayISO;

    const filteredAamad = dataset.aamad.filter((a) => {
      if (!inRange(a.date)) return false;
      if (effectiveCropFilter !== 'all' && a.crop_code !== effectiveCropFilter) return false;
      if (kisanFilter !== 'all' && a.kisan_id !== kisanFilter) return false;
      return true;
    });

    const filteredBoli = dataset.boli.filter((b) => {
      if (!inRange(b.date)) return false;
      if (effectiveCropFilter !== 'all' && b.crop_code !== effectiveCropFilter) return false;
      if (kisanFilter !== 'all') {
        const mainId = resolveMainKisanId(b.party_kisan_id || b.kisan_id, kisanMap) || b.kisan_id;
        if (mainId !== kisanFilter && b.kisan_id !== kisanFilter) return false;
      }
      if (agencyFilter !== 'all' && b.buyer_id !== agencyFilter) return false;
      return true;
    });

    const boliMap = new Map(dataset.boli.map((b) => [b.id, b]));
    const filteredLifting = dataset.lifting.filter((l) => {
      if (!inRange(l.date)) return false;
      if (effectiveCropFilter !== 'all' && l.crop_code !== effectiveCropFilter) return false;
      if (kisanFilter !== 'all') {
        const b = boliMap.get(l.boli_id);
        const mainId =
          resolveMainKisanId(b?.party_kisan_id || l.kisan_id, kisanMap) || l.kisan_id;
        if (mainId !== kisanFilter && l.kisan_id !== kisanFilter) return false;
      }
      if (agencyFilter !== 'all' && l.buyer_id !== agencyFilter) return false;
      return true;
    });

    // a. Daily Aamad & Kharid
    if (selectedReport === 'daily_aamad_kharid') {
      const byDate = new Map<
        string,
        {
          slips: number;
          aOldBags: number;
          aNewBags: number;
          aBags: number;
          aQtl: number;
          bolis: number;
          bQtl: number;
          gross: number;
          comm: number;
          net: number;
        }
      >();

      const ensure = (d: string) => {
        let row = byDate.get(d);
        if (!row) {
          row = {
            slips: 0,
            aOldBags: 0,
            aNewBags: 0,
            aBags: 0,
            aQtl: 0,
            bolis: 0,
            bQtl: 0,
            gross: 0,
            comm: 0,
            net: 0,
          };
          byDate.set(d, row);
        }
        return row;
      };

      for (const a of filteredAamad) {
        const r = ensure(a.date);
        const {oldBags, newBags, totalBags} = getAamadBags(a);
        r.slips += 1;
        r.aOldBags += oldBags;
        r.aNewBags += newBags;
        r.aBags += totalBags;
        r.aQtl = round2(r.aQtl + (Number(a.weight_qtl) || 0));
      }
      for (const b of filteredBoli) {
        const r = ensure(b.date);
        r.bolis += 1;
        r.bQtl = round2(r.bQtl + (Number(b.weight_qtl) || 0));
        r.gross = round2(r.gross + (Number(b.total_amount) || 0));
        r.comm = round2(r.comm + (Number(b.commission_amount) || 0));
        r.net = round2(r.net + (Number(b.net_for_kisan) || 0));
      }

      const dates = Array.from(byDate.keys()).sort((a, b) => b.localeCompare(a));
      let tSlips = 0;
      let tAOldBags = 0;
      let tANewBags = 0;
      let tABags = 0;
      let tAQtl = 0;
      let tBolis = 0;
      let tBQtl = 0;
      let tGross = 0;
      let tComm = 0;
      let tNet = 0;

      const rows = dates.map((d) => {
        const r = byDate.get(d)!;
        tSlips += r.slips;
        tAOldBags += r.aOldBags;
        tANewBags += r.aNewBags;
        tABags += r.aBags;
        tAQtl = round2(tAQtl + r.aQtl);
        tBolis += r.bolis;
        tBQtl = round2(tBQtl + r.bQtl);
        tGross = round2(tGross + r.gross);
        tComm = round2(tComm + r.comm);
        tNet = round2(tNet + r.net);
        return [
          formatDateIN(d),
          r.slips,
          r.aOldBags,
          r.aNewBags,
          r.aBags,
          r.aQtl,
          r.bolis,
          r.bQtl,
          r.gross,
          r.comm,
          r.net,
        ];
      });

      return [
        {
          sheetName: 'Daily Aamad Kharid',
          headers: [
            col.date,
            col.slips,
            col.oldBags,
            col.newBags,
            col.totalBags,
            col.qtl,
            col.boliCount,
            col.kharidQtl,
            col.grossAmount,
            col.commission,
            col.netForKisan,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            tSlips,
            tAOldBags,
            tANewBags,
            tABags,
            tAQtl,
            tBolis,
            tBQtl,
            tGross,
            tComm,
            tNet,
          ],
          numericCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
          currencyCols: [8, 9, 10],
          bagsCols: [4],
        },
      ];
    }

    // b. Crop-wise Summary
    if (selectedReport === 'crop_summary') {
      const cropsToShow = effectiveCropFilter === 'all' ? CROPS : [effectiveCropFilter];
      let tAOldBags = 0;
      let tANewBags = 0;
      let tABags = 0;
      let tAQtl = 0;
      let tSoldQtl = 0;
      let tUnsoldQtl = 0;
      let tGross = 0;
      let tComm = 0;
      let tNet = 0;
      let tLiftedQtl = 0;

      const rows = cropsToShow.map((c) => {
        const aList = filteredAamad.filter((a) => a.crop_code === c);
        const bList = filteredBoli.filter((b) => b.crop_code === c);
        const lList = filteredLifting.filter((l) => l.crop_code === c);

        let aOldBags = 0;
        let aNewBags = 0;
        let aBags = 0;
        for (const a of aList) {
          const bagSplit = getAamadBags(a);
          aOldBags += bagSplit.oldBags;
          aNewBags += bagSplit.newBags;
          aBags += bagSplit.totalBags;
        }
        const aQtl = round2(aList.reduce((s, a) => s + (Number(a.weight_qtl) || 0), 0));
        const soldQtl = round2(bList.reduce((s, b) => s + (Number(b.weight_qtl) || 0), 0));
        const unsoldQtl = round2(Math.max(0, aQtl - soldQtl));
        const gross = round2(bList.reduce((s, b) => s + (Number(b.total_amount) || 0), 0));
        const comm = round2(bList.reduce((s, b) => s + (Number(b.commission_amount) || 0), 0));
        const net = round2(bList.reduce((s, b) => s + (Number(b.net_for_kisan) || 0), 0));
        const avgRate = soldQtl > 0 ? round2(gross / soldQtl) : 0;
        const liftedQtl = round2(lList.reduce((s, l) => s + (Number(l.weight_qtl) || 0), 0));

        tAOldBags += aOldBags;
        tANewBags += aNewBags;
        tABags += aBags;
        tAQtl = round2(tAQtl + aQtl);
        tSoldQtl = round2(tSoldQtl + soldQtl);
        tUnsoldQtl = round2(tUnsoldQtl + unsoldQtl);
        tGross = round2(tGross + gross);
        tComm = round2(tComm + comm);
        tNet = round2(tNet + net);
        tLiftedQtl = round2(tLiftedQtl + liftedQtl);

        return [
          t.crops[c],
          aOldBags,
          aNewBags,
          aBags,
          aQtl,
          soldQtl,
          unsoldQtl,
          avgRate,
          gross,
          comm,
          net,
          liftedQtl,
        ];
      });

      const overallAvg = tSoldQtl > 0 ? round2(tGross / tSoldQtl) : 0;

      return [
        {
          sheetName: 'Crop Summary',
          headers: [
            col.crop,
            col.oldBags,
            col.newBags,
            col.totalBags,
            col.qtl,
            col.soldQtl,
            col.unsoldQtl,
            col.avgRate,
            col.grossAmount,
            col.commission,
            col.netForKisan,
            col.liftedQtl,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            tAOldBags,
            tANewBags,
            tABags,
            tAQtl,
            tSoldQtl,
            tUnsoldQtl,
            overallAvg,
            tGross,
            tComm,
            tNet,
            tLiftedQtl,
          ],
          numericCols: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
          currencyCols: [7, 8, 9, 10],
          bagsCols: [3],
        },
      ];
    }

    // c. Kisan Ledger (Udhaar, Wapsi, Interest as on date)
    if (selectedReport === 'kisan_ledger') {
      const allLedgers = computeAllKisanLedgers(dataset, settings, effectiveAsOnDate);

      if (kisanFilter !== 'all') {
        const entry = allLedgers.find((item) => item.kisan.id === kisanFilter);
        if (!entry) {
          return [
            {
              sheetName: 'Kisan Ledger',
              headers: [
                col.date,
                col.eventType,
                col.details,
                col.udhaarIn,
                col.wapsiOut,
                col.runningPrincipal,
                col.paidToInterest,
                col.paidToPrincipal,
              ],
              rows: [],
              totalsRow: [rt.totalsRow, '', '', 0, 0, 0, 0, 0],
              numericCols: [3, 4, 5, 6, 7],
              currencyCols: [3, 4, 5, 6, 7],
            },
          ];
        }

        const filteredEvents = entry.ledger.events.filter((ev) => inRange(ev.date));
        let sumUdhaar = 0;
        let sumWapsi = 0;
        let sumToInt = 0;
        let sumToPrin = 0;

        const rows = filteredEvents.map((ev) => {
          sumUdhaar = round2(sumUdhaar + ev.udhaarAmount);
          sumWapsi = round2(sumWapsi + ev.wapsiAmount);
          sumToInt = round2(sumToInt + ev.paidToInterest);
          sumToPrin = round2(sumToPrin + ev.paidToPrincipal);
          const typeLabel =
            ev.kind === 'opening'
              ? t.udhaar.openingBalance
              : ev.kind === 'udhaar'
                ? t.udhaar.types[ev.label as keyof typeof t.udhaar.types] || ev.label
                : t.udhaar.modes[ev.label as keyof typeof t.udhaar.modes] || ev.label;

          return [
            formatDateIN(ev.date),
            typeLabel,
            ev.sublabel || '—',
            ev.udhaarAmount,
            ev.wapsiAmount,
            ev.runningPrincipal,
            ev.paidToInterest,
            ev.paidToPrincipal,
          ];
        });

        const paidByBoli = computeBoliPaidMap(dataset.kisanPayments, effectiveAsOnDate);
        const scopedBolisForParty = dataset.boli.filter(
          (b) => (!fromDate || b.date >= fromDate) && b.date <= effectiveAsOnDate
        );
        const partyBreakdown = buildPartyBreakdownRows({
          mainKisanId: entry.kisan.id,
          boliRows: scopedBolisForParty,
          jformByBoli,
          paidByBoli,
          kisanMap,
          lang,
        });
        const pQtl = round2(partyBreakdown.reduce((s, r) => s + r.qtl, 0));
        const pAmt = round2(partyBreakdown.reduce((s, r) => s + r.amount, 0));
        const pPaid = round2(partyBreakdown.reduce((s, r) => s + r.paid, 0));
        const pBal = round2(partyBreakdown.reduce((s, r) => s + r.balance, 0));

        return [
          {
            title: `${entry.kisan.code} · ${entry.kisan.name} (${entry.kisan.village || '—'})${formatMaskedAadhaar(entry.kisan.aadhaar_no) ? ` · ${t.kisan.aadhaarLabelShort}: ${formatMaskedAadhaar(entry.kisan.aadhaar_no)}` : ''} — ${col.interestDue}: ${formatINR(entry.ledger.interestDue)} | ${col.totalDue}: ${formatINR(entry.ledger.totalDue)}`,
            sheetName: `Ledger ${entry.kisan.code}`,
            headers: [
              col.date,
              col.eventType,
              col.details,
              col.udhaarIn,
              col.wapsiOut,
              col.runningPrincipal,
              col.paidToInterest,
              col.paidToPrincipal,
            ],
            rows,
            totalsRow: [
              rt.totalsRow,
              '',
              `${col.interestDue}: ${formatINR(entry.ledger.interestDue)}`,
              sumUdhaar,
              sumWapsi,
              entry.ledger.principalDue,
              sumToInt,
              sumToPrin,
            ],
            numericCols: [3, 4, 5, 6, 7],
            currencyCols: [3, 4, 5, 6, 7],
          },
          {
            title: rt.partyBreakdownTitle,
            sheetName: `Parties ${entry.kisan.code}`,
            headers: [
              col.party,
              col.relation,
              col.jformNo,
              col.qtl,
              col.saleAmount,
              col.paidAmount,
              col.balance,
            ],
            rows: partyBreakdown.map((pr) => [
              pr.partyName,
              pr.relationLabel,
              pr.jformNo,
              pr.qtl,
              pr.amount,
              pr.paid,
              pr.balance,
            ]),
            totalsRow: [rt.totalsRow, `${partyBreakdown.length}`, '', pQtl, pAmt, pPaid, pBal],
            numericCols: [3, 4, 5, 6],
            currencyCols: [4, 5, 6],
          },
        ];
      }

      const activeRows = allLedgers.filter(
        (x) =>
          x.ledger.totalUdhaar > 0 ||
          x.ledger.totalWapsi > 0 ||
          x.ledger.totalDue > 0
      );

      let tUdhaar = 0;
      let tWapsi = 0;
      let tPrincipal = 0;
      let tInterest = 0;
      let tTotal = 0;

      const rows = activeRows
        .sort((a, b) => b.ledger.totalDue - a.ledger.totalDue)
        .map(({kisan, ledger}) => {
          tUdhaar = round2(tUdhaar + ledger.totalUdhaar);
          tWapsi = round2(tWapsi + ledger.totalWapsi);
          tPrincipal = round2(tPrincipal + ledger.principalDue);
          tInterest = round2(tInterest + ledger.interestDue);
          tTotal = round2(tTotal + ledger.totalDue);
          return [
            kisan.code,
            kisan.name,
            kisan.village || '—',
            formatMaskedAadhaar(kisan.aadhaar_no) || '—',
            ledger.totalUdhaar,
            ledger.totalWapsi,
            ledger.principalDue,
            ledger.interestDue,
            ledger.totalDue,
          ];
        });

      return [
        {
          sheetName: 'Kisan Ledgers',
          headers: [
            col.code,
            col.kisan,
            col.village,
            col.aadhaar,
            col.totalUdhaar,
            col.totalWapsi,
            col.principalDue,
            col.interestDue,
            col.totalDue,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            `${rows.length}`,
            '',
            '',
            tUdhaar,
            tWapsi,
            tPrincipal,
            tInterest,
            tTotal,
          ],
          numericCols: [4, 5, 6, 7, 8],
          currencyCols: [4, 5, 6, 7, 8],
        },
      ];
    }

    // d. Udhaar / Interest Due List & Long-Pending Kisans
    if (selectedReport === 'udhaar_due_long_pending') {
      const allLedgers = computeAllKisanLedgers(dataset, settings, effectiveAsOnDate);
      const filtered = allLedgers.filter(
        ({kisan, ledger}) =>
          ledger.totalDue > 0.01 &&
          (kisanFilter === 'all' || kisan.id === kisanFilter)
      );

      const enriched = filtered.map(({kisan, ledger}) => {
        const wapsiDates = dataset.wapsi
          .filter((w) => w.kisan_id === kisan.id && w.date <= effectiveAsOnDate)
          .map((w) => w.date)
          .sort();
        const lastWapsiDate = wapsiDates.length > 0 ? wapsiDates[wapsiDates.length - 1] : '';

        const firstEventDate = ledger.events[0]?.date || (kisan.created_at || effectiveAsOnDate).slice(0, 10);
        const refDate = lastWapsiDate || firstEventDate;
        const daysPending = diffDaysISO(refDate, effectiveAsOnDate);

        return {kisan, ledger, lastWapsiDate, daysPending};
      });

      enriched.sort((a, b) => {
        if (b.daysPending !== a.daysPending) return b.daysPending - a.daysPending;
        return b.ledger.totalDue - a.ledger.totalDue;
      });

      let tPrincipal = 0;
      let tInterest = 0;
      let tTotal = 0;

      const rows = enriched.map(({kisan, ledger, lastWapsiDate, daysPending}) => {
        tPrincipal = round2(tPrincipal + ledger.principalDue);
        tInterest = round2(tInterest + ledger.interestDue);
        tTotal = round2(tTotal + ledger.totalDue);
        return [
          kisan.code,
          kisan.name,
          kisan.village || '—',
          kisan.mobile || '—',
          formatMaskedAadhaar(kisan.aadhaar_no) || '—',
          ledger.principalDue,
          ledger.interestDue,
          ledger.totalDue,
          lastWapsiDate ? formatDateIN(lastWapsiDate) : '—',
          daysPending,
        ];
      });

      return [
        {
          sheetName: 'Udhaar Due Long Pending',
          headers: [
            col.code,
            col.kisan,
            col.village,
            col.mobile,
            col.aadhaar,
            col.principalDue,
            col.interestDue,
            col.totalDue,
            col.lastWapsiDate,
            col.daysSinceWapsi,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            `${rows.length}`,
            '',
            '',
            '',
            tPrincipal,
            tInterest,
            tTotal,
            '',
            '',
          ],
          numericCols: [5, 6, 7, 9],
          currencyCols: [5, 6, 7],
        },
      ];
    }

    // e. Agency-wise Boli & Lifting Pending
    if (selectedReport === 'agency_boli_lifting') {
      const liftedMap = computeBoliLiftedMap(dataset.lifting, toDate || undefined);
      const agencyStats = new Map<
        string,
        {
          bolis: number;
          soldBags: number;
          soldQtl: number;
          gross: number;
          liftedBags: number;
          liftedQtl: number;
          pendingBags: number;
          pendingQtl: number;
        }
      >();

      for (const b of filteredBoli) {
        const st = agencyStats.get(b.buyer_id) || {
          bolis: 0,
          soldBags: 0,
          soldQtl: 0,
          gross: 0,
          liftedBags: 0,
          liftedQtl: 0,
          pendingBags: 0,
          pendingQtl: 0,
        };
        const lifted = liftedMap.get(b.id) || {bags: 0, qtl: 0};
        const sBags = Number(b.bags) || 0;
        const sQtl = Number(b.weight_qtl) || 0;
        const lBags = lifted.bags;
        const lQtl = lifted.qtl;

        st.bolis += 1;
        st.soldBags += sBags;
        st.soldQtl = round2(st.soldQtl + sQtl);
        st.gross = round2(st.gross + (Number(b.total_amount) || 0));
        st.liftedBags += lBags;
        st.liftedQtl = round2(st.liftedQtl + lQtl);
        st.pendingBags += Math.max(0, sBags - lBags);
        st.pendingQtl = round2(st.pendingQtl + Math.max(0, round2(sQtl - lQtl)));
        agencyStats.set(b.buyer_id, st);
      }

      let tBolis = 0;
      let tSoldBags = 0;
      let tSoldQtl = 0;
      let tGross = 0;
      let tLiftedBags = 0;
      let tLiftedQtl = 0;
      let tPendBags = 0;
      let tPendQtl = 0;

      const rows = Array.from(agencyStats.entries())
        .sort((a, b) => b[1].pendingQtl - a[1].pendingQtl)
        .map(([buyerId, st]) => {
          const buyer = buyerMap.get(buyerId);
          tBolis += st.bolis;
          tSoldBags += st.soldBags;
          tSoldQtl = round2(tSoldQtl + st.soldQtl);
          tGross = round2(tGross + st.gross);
          tLiftedBags += st.liftedBags;
          tLiftedQtl = round2(tLiftedQtl + st.liftedQtl);
          tPendBags += st.pendingBags;
          tPendQtl = round2(tPendQtl + st.pendingQtl);

          const typeLabel =
            buyer?.type === 'govt_agency'
              ? t.boli.govtAgency
              : buyer?.type === 'private_buyer'
                ? t.boli.privateBuyer
                : '—';

          return [
            buyer?.name || '—',
            typeLabel,
            st.bolis,
            st.soldBags,
            st.soldQtl,
            st.gross,
            st.liftedBags,
            st.liftedQtl,
            st.pendingBags,
            st.pendingQtl,
          ];
        });

      return [
        {
          sheetName: 'Agency Boli Lifting',
          headers: [
            col.agency,
            col.agencyType,
            col.boliCount,
            col.bags,
            col.soldQtl,
            col.grossAmount,
            col.liftedBags,
            col.liftedQtl,
            col.pendingBags,
            col.pendingQtl,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            '',
            tBolis,
            tSoldBags,
            tSoldQtl,
            tGross,
            tLiftedBags,
            tLiftedQtl,
            tPendBags,
            tPendQtl,
          ],
          numericCols: [2, 3, 4, 5, 6, 7, 8, 9],
          currencyCols: [5],
        },
      ];
    }

    // f. Bardana Stock (Kisan-wise Balance)
    if (selectedReport === 'bardana_stock') {
      const stockMap = new Map<
        string,
        {oldIssued: number; oldReturned: number; newIssued: number; newReturned: number}
      >();
      for (const bd of dataset.bardana) {
        if (!inRange(bd.date)) continue;
        if (kisanFilter !== 'all' && bd.kisan_id !== kisanFilter) continue;
        const cur = stockMap.get(bd.kisan_id) || {
          oldIssued: 0,
          oldReturned: 0,
          newIssued: 0,
          newReturned: 0,
        };
        const bagType = getBardanaBagType(bd);
        const qty = Number(bd.bags) || 0;
        if (bd.type === 'issue') {
          if (bagType === 'old') cur.oldIssued += qty;
          else cur.newIssued += qty;
        } else {
          if (bagType === 'old') cur.oldReturned += qty;
          else cur.newReturned += qty;
        }
        stockMap.set(bd.kisan_id, cur);
      }

      let tOldBal = 0;
      let tNewBal = 0;
      let tIssued = 0;
      let tReturned = 0;
      let tBal = 0;

      const rows = Array.from(stockMap.entries())
        .map(([kId, st]) => {
          const k = kisanMap.get(kId);
          const oldBal = st.oldIssued - st.oldReturned;
          const newBal = st.newIssued - st.newReturned;
          const issued = st.oldIssued + st.newIssued;
          const returned = st.oldReturned + st.newReturned;
          const bal = oldBal + newBal;
          return {k, oldBal, newBal, issued, returned, bal};
        })
        .sort((a, b) => b.bal - a.bal)
        .map((r) => {
          tOldBal += r.oldBal;
          tNewBal += r.newBal;
          tIssued += r.issued;
          tReturned += r.returned;
          tBal += r.bal;
          return [
            r.k?.code || '—',
            r.k?.name || '—',
            r.k?.village || '—',
            r.k?.mobile || '—',
            formatMaskedAadhaar(r.k?.aadhaar_no) || '—',
            r.oldBal,
            r.newBal,
            r.issued,
            r.returned,
            r.bal,
          ];
        });

      return [
        {
          sheetName: 'Bardana Stock',
          headers: [
            col.code,
            col.kisan,
            col.village,
            col.mobile,
            col.aadhaar,
            col.oldBalance,
            col.newBalance,
            col.issuedBags,
            col.returnedBags,
            col.balanceBags,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            `${rows.length}`,
            '',
            '',
            '',
            tOldBal,
            tNewBal,
            tIssued,
            tReturned,
            tBal,
          ],
          numericCols: [5, 6, 7, 8, 9],
          currencyCols: [],
        },
      ];
    }

    // g. Labour Hisaab (Group-wise)
    if (selectedReport === 'labour_hisaab') {
      let tCount = 0;
      let tWork = 0;
      let tPaid = 0;
      let tBal = 0;

      const rows = dataset.labourGroups.map((grp) => {
        const works = dataset.labourWork.filter(
          (w) =>
            w.group_id === grp.id &&
            inRange(w.date) &&
            (effectiveCropFilter === 'all' || w.crop_code === effectiveCropFilter)
        );
        const pays = dataset.labourPayments.filter(
          (p) => p.group_id === grp.id && inRange(p.date)
        );
        const workAmt = round2(works.reduce((s, w) => s + (Number(w.amount) || 0), 0));
        const paidAmt = round2(pays.reduce((s, p) => s + (Number(p.amount) || 0), 0));
        const bal = round2(workAmt - paidAmt);

        tCount += works.length;
        tWork = round2(tWork + workAmt);
        tPaid = round2(tPaid + paidAmt);
        tBal = round2(tBal + bal);

        return [grp.name, grp.mobile || '—', works.length, workAmt, paidAmt, bal];
      });

      return [
        {
          sheetName: 'Labour Hisaab',
          headers: [
            col.labourGroup,
            col.mobile,
            col.workCount,
            col.totalWork,
            col.totalPaid,
            col.balanceDue,
          ],
          rows,
          totalsRow: [rt.totalsRow, '', tCount, tWork, tPaid, tBal],
          numericCols: [2, 3, 4, 5],
          currencyCols: [3, 4, 5],
        },
      ];
    }

    // h. J-Form Register & Payment Pending
    if (selectedReport === 'jform_payment_pending') {
      const paidMap = computeBoliPaidMap(dataset.kisanPayments, toDate || undefined);
      let tQtl = 0;
      let tGross = 0;
      let tComm = 0;
      let tNet = 0;
      let tPaid = 0;
      let tPending = 0;

      const sortedBolis = [...filteredBoli].sort((a, b) => b.date.localeCompare(a.date));
      const rows = sortedBolis.map((b) => {
        const jf = jformByBoli.get(b.id);
        const {mainKisan, partyKisan} = resolvePartyAndMain(
          kisanMap,
          b.kisan_id,
          b.party_kisan_id
        );
        const buyer = buyerMap.get(b.buyer_id);
        const qtl = Number(b.weight_qtl) || 0;
        const gross = Number(b.total_amount) || 0;
        const comm = Number(b.commission_amount) || 0;
        const net = Number(b.net_for_kisan) || 0;
        const paid = paidMap.get(b.id) || 0;
        const pending = round2(Math.max(0, net - paid));

        const statusLabel =
          pending <= 0.01
            ? t.payment.paid
            : paid > 0
              ? t.payment.partlyPaid
              : t.payment.unpaid;

        tQtl = round2(tQtl + qtl);
        tGross = round2(tGross + gross);
        tComm = round2(tComm + comm);
        tNet = round2(tNet + net);
        tPaid = round2(tPaid + paid);
        tPending = round2(tPending + pending);

        const partyText =
          partyKisan && isLinkedParty(partyKisan)
            ? formatPartyLabel(partyKisan, mainKisan, lang)
            : mainKisan?.name || partyKisan?.name || '—';

        return [
          jf?.jform_no || '—',
          formatDateIN(b.date),
          mainKisan ? `${mainKisan.code} · ${mainKisan.name}` : '—',
          partyText,
          formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no) || '—',
          t.crops[b.crop_code],
          buyer?.name || '—',
          qtl,
          Number(b.rate_per_qtl) || 0,
          net,
          paid,
          pending,
          statusLabel,
        ];
      });

      return [
        {
          sheetName: 'JForm Payment Pending',
          headers: [
            col.jformNo,
            col.date,
            col.kisan,
            col.party,
            col.aadhaar,
            col.crop,
            col.agency,
            col.qtl,
            col.rate,
            col.netForKisan,
            col.paidAmount,
            col.pendingAmount,
            col.status,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            `${rows.length}`,
            '',
            '',
            '',
            '',
            '',
            tQtl,
            '',
            tNet,
            tPaid,
            tPending,
            '',
          ],
          numericCols: [7, 8, 9, 10, 11],
          currencyCols: [8, 9, 10, 11],
        },
      ];
    }

    // i. Commission Summary
    if (selectedReport === 'commission_summary') {
      const cropsToShow = effectiveCropFilter === 'all' ? CROPS : [effectiveCropFilter];
      let tCount = 0;
      let tQtl = 0;
      let tGross = 0;
      let tComm = 0;
      let tNet = 0;

      const rows = cropsToShow.map((c) => {
        const list = filteredBoli.filter((b) => b.crop_code === c);
        const qtl = round2(list.reduce((s, b) => s + (Number(b.weight_qtl) || 0), 0));
        const gross = round2(list.reduce((s, b) => s + (Number(b.total_amount) || 0), 0));
        const comm = round2(list.reduce((s, b) => s + (Number(b.commission_amount) || 0), 0));
        const net = round2(list.reduce((s, b) => s + (Number(b.net_for_kisan) || 0), 0));
        const cfgRate =
          cropSettings.find((cs) => cs.crop_code === c)?.commission_per_quintal || 0;
        const effectiveRate = qtl > 0 ? round2(comm / qtl) : cfgRate;

        tCount += list.length;
        tQtl = round2(tQtl + qtl);
        tGross = round2(tGross + gross);
        tComm = round2(tComm + comm);
        tNet = round2(tNet + net);

        return [t.crops[c], list.length, qtl, effectiveRate, gross, comm, net];
      });

      return [
        {
          sheetName: 'Commission Summary',
          headers: [
            col.crop,
            col.boliCount,
            col.soldQtl,
            col.commRate,
            col.grossAmount,
            col.commission,
            col.netForKisan,
          ],
          rows,
          totalsRow: [
            rt.totalsRow,
            tCount,
            tQtl,
            tQtl > 0 ? round2(tComm / tQtl) : 0,
            tGross,
            tComm,
            tNet,
          ],
          numericCols: [1, 2, 3, 4, 5, 6],
          currencyCols: [3, 4, 5, 6],
        },
      ];
    }

    // j. Interest Report (Kisan-wise, Month-wise, Total Recovered)
    if (selectedReport === 'interest_report') {
      const allLedgers = computeAllKisanLedgers(dataset, settings, effectiveAsOnDate);
      const targetLedgers = allLedgers.filter(
        ({kisan, ledger}) =>
          (kisanFilter === 'all' || kisan.id === kisanFilter) &&
          (ledger.totalUdhaar > 0 || ledger.segments.length > 0 || ledger.interestDue > 0)
      );

      let tkUdhaar = 0;
      let tkPrinDue = 0;
      let tkAccrued = 0;
      let tkRecovered = 0;
      let tkIntDue = 0;

      const monthAccruedMap = new Map<string, number>();
      const monthRecoveredMap = new Map<string, number>();

      const kisanRows = targetLedgers.map(({kisan, ledger}) => {
        const recovered = round2(
          ledger.events
            .filter((e) => e.kind === 'wapsi')
            .reduce((s, e) => s + e.paidToInterest, 0)
        );
        const accrued = round2(recovered + ledger.interestDue);

        for (const seg of ledger.segments) {
          if (inRange(seg.toDate)) {
            const ym = seg.toDate.slice(0, 7);
            monthAccruedMap.set(ym, round2((monthAccruedMap.get(ym) || 0) + seg.interest));
          }
        }
        for (const ev of ledger.events) {
          if (ev.kind === 'wapsi' && ev.paidToInterest > 0 && inRange(ev.date)) {
            const ym = ev.date.slice(0, 7);
            monthRecoveredMap.set(
              ym,
              round2((monthRecoveredMap.get(ym) || 0) + ev.paidToInterest)
            );
          }
        }

        tkUdhaar = round2(tkUdhaar + ledger.totalUdhaar);
        tkPrinDue = round2(tkPrinDue + ledger.principalDue);
        tkAccrued = round2(tkAccrued + accrued);
        tkRecovered = round2(tkRecovered + recovered);
        tkIntDue = round2(tkIntDue + ledger.interestDue);

        return [
          kisan.code,
          kisan.name,
          formatMaskedAadhaar(kisan.aadhaar_no) || '—',
          ledger.totalUdhaar,
          ledger.principalDue,
          accrued,
          recovered,
          ledger.interestDue,
        ];
      });

      const months = Array.from(
        new Set([...monthAccruedMap.keys(), ...monthRecoveredMap.keys()])
      ).sort();

      let tmAccrued = 0;
      let tmRecovered = 0;
      let tmNet = 0;

      const monthRows = months.map((ym) => {
        const acc = monthAccruedMap.get(ym) || 0;
        const rec = monthRecoveredMap.get(ym) || 0;
        const net = round2(acc - rec);
        tmAccrued = round2(tmAccrued + acc);
        tmRecovered = round2(tmRecovered + rec);
        tmNet = round2(tmNet + net);
        return [ym, acc, rec, net];
      });

      return [
        {
          title: rt.interestKisanTitle,
          sheetName: 'Interest Kisan-wise',
          headers: [
            col.code,
            col.kisan,
            col.aadhaar,
            col.totalUdhaar,
            col.principalDue,
            col.interestAccrued,
            col.interestRecovered,
            col.interestDue,
          ],
          rows: kisanRows,
          totalsRow: [
            rt.totalsRow,
            `${kisanRows.length}`,
            '',
            tkUdhaar,
            tkPrinDue,
            tkAccrued,
            tkRecovered,
            tkIntDue,
          ],
          numericCols: [3, 4, 5, 6, 7],
          currencyCols: [3, 4, 5, 6, 7],
        },
        {
          title: rt.interestMonthTitle,
          sheetName: 'Interest Month-wise',
          headers: [
            col.month,
            col.interestAccrued,
            col.interestRecovered,
            col.interestDue,
          ],
          rows: monthRows,
          totalsRow: [rt.totalsRow, tmAccrued, tmRecovered, tmNet],
          numericCols: [1, 2, 3],
          currencyCols: [1, 2, 3],
        },
      ];
    }

    // k. Season-End Summary (Sale, Commission, Udhaar, Interest, Expenses, Profit)
    const sm = rt.seasonMetrics;
    const grossSale = round2(
      filteredBoli.reduce((s, b) => s + (Number(b.total_amount) || 0), 0)
    );
    const soldQtl = round2(
      filteredBoli.reduce((s, b) => s + (Number(b.weight_qtl) || 0), 0)
    );
    const commissionEarned = round2(
      filteredBoli.reduce((s, b) => s + (Number(b.commission_amount) || 0), 0)
    );

    const periodUdhaar = dataset.udhaar.filter(
      (u) => inRange(u.date) && (kisanFilter === 'all' || u.kisan_id === kisanFilter)
    );
    const udhaarGiven = round2(
      periodUdhaar.reduce((s, u) => s + (Number(u.amount) || 0), 0)
    );

    const periodWapsi = dataset.wapsi.filter(
      (w) => inRange(w.date) && (kisanFilter === 'all' || w.kisan_id === kisanFilter)
    );
    const wapsiRecovered = round2(
      periodWapsi.reduce((s, w) => s + (Number(w.amount) || 0), 0)
    );

    const allLedgers = computeAllKisanLedgers(dataset, settings, effectiveAsOnDate).filter(
      ({kisan}) => kisanFilter === 'all' || kisan.id === kisanFilter
    );
    const interestRecovered = round2(
      allLedgers.reduce(
        (s, x) =>
          s + x.ledger.events.filter((e) => e.kind === 'wapsi').reduce((a, e) => a + e.paidToInterest, 0),
        0
      )
    );
    const interestDue = round2(allLedgers.reduce((s, x) => s + x.ledger.interestDue, 0));
    const interestAccrued = round2(interestRecovered + interestDue);

    const voucherExpensesList = dataset.rokerVouchers.filter(
      (v) => v.type === 'payment' && inRange(v.date)
    );
    const voucherExpenses = round2(
      voucherExpensesList.reduce((s, v) => s + (Number(v.amount) || 0), 0)
    );

    const labourWorkList = dataset.labourWork.filter(
      (w) => inRange(w.date) && (effectiveCropFilter === 'all' || w.crop_code === effectiveCropFilter)
    );
    const labourCost = round2(
      labourWorkList.reduce((s, w) => s + (Number(w.amount) || 0), 0)
    );

    const transportFirmList = filteredLifting.filter(
      (l) => l.transport_paid_by === 'firm' && (Number(l.transport_amount) || 0) > 0
    );
    const transportFirmPaid = round2(
      transportFirmList.reduce((s, l) => s + (Number(l.transport_amount) || 0), 0)
    );

    const totalOperatingExpenses = round2(voucherExpenses + transportFirmPaid);
    const estimatedProfit = round2(
      commissionEarned + interestAccrued - totalOperatingExpenses
    );

    const rows: Array<Array<string | number>> = [
      [sm.grossSale, `${filteredBoli.length} (${soldQtl} Qtl)`, grossSale],
      [sm.commissionEarned, `${filteredBoli.length}`, commissionEarned],
      [sm.udhaarGiven, `${periodUdhaar.length}`, udhaarGiven],
      [sm.udhaarRecovered, `${periodWapsi.length}`, wapsiRecovered],
      [sm.interestAccrued, `${allLedgers.length}`, interestAccrued],
      [sm.interestRecovered, '', interestRecovered],
      [sm.voucherExpenses, `${voucherExpensesList.length}`, voucherExpenses],
      [sm.labourCost, `${labourWorkList.length}`, labourCost],
      [sm.transportFirmPaid, `${transportFirmList.length}`, transportFirmPaid],
      [sm.totalOperatingExpenses, '', totalOperatingExpenses],
    ];

    return [
      {
        sheetName: 'Season Summary',
        headers: [col.particulars, col.countQty, col.amount],
        rows,
        totalsRow: [sm.estimatedProfit, seasonFilter || '—', estimatedProfit],
        numericCols: [2],
        currencyCols: [2],
      },
    ];
  }, [
    dataset,
    selectedReport,
    rt,
    t,
    lang,
    inRange,
    fromDate,
    toDate,
    todayISO,
    effectiveCropFilter,
    kisanFilter,
    agencyFilter,
    settings,
    cropSettings,
    seasonFilter,
  ]);

  const appliedFiltersSummary = useMemo(() => {
    const kObj =
      kisanFilter === 'all' ? null : dataset?.kisans.find((k) => k.id === kisanFilter);
    const aObj =
      agencyFilter === 'all' ? null : dataset?.buyers.find((b) => b.id === agencyFilter);

    const kObjMaskedAadhaar = kObj ? formatMaskedAadhaar(kObj.aadhaar_no) : '';

    const parts = [
      `${rt.season}: ${seasonFilter || '—'}`,
      `${rt.fromDate}: ${fromDate ? formatDateIN(fromDate) : '—'}`,
      `${rt.toDate}: ${toDate ? formatDateIN(toDate) : formatDateIN(todayISO)}`,
      `${rt.crop}: ${activeReportCropLabel}`,
      `${rt.kisan}: ${kObj ? `${kObj.code} ${kObj.name}${kObjMaskedAadhaar ? ` (${kObjMaskedAadhaar})` : ''}` : rt.allKisans}`,
      `${rt.agency}: ${aObj ? aObj.name : rt.allAgencies}`,
    ];
    return parts.join('  |  ');
  }, [rt, seasonFilter, fromDate, toDate, todayISO, activeReportCropLabel, kisanFilter, agencyFilter, dataset]);

  const handleExportExcel = () => {
    if (reportTables.length === 0) return;
    const wb = XLSX.utils.book_new();
    const reportTitle = rt.reportNames[selectedReport];

    for (const table of reportTables) {
      const sheetRows: Array<Array<string | number>> = [
        [activeFirm.name, reportTitle],
        [appliedFiltersSummary],
        [],
        table.headers,
        ...table.rows,
        table.totalsRow,
      ];
      const ws = XLSX.utils.aoa_to_sheet(sheetRows);
      const safeName = table.sheetName.slice(0, 31).replace(/[\\/?*[\]]/g, ' ');
      XLSX.utils.book_append_sheet(wb, ws, safeName || 'Report');
    }

    const fileName = `${selectedReport}_${toDate || todayISO}.xlsx`;
    XLSX.writeFile(wb, fileName);
  };

  const handleReportPdf = async (mode: 'pdf' | 'share') => {
    if (reportTables.length === 0 || pdfBusy) return;
    const printEl = document.getElementById('reports-print-sheet');
    if (!printEl) return;
    setPdfBusy(mode);
    try {
      const reportTitle = rt.reportNames[selectedReport];
      const fileName = `${selectedReport}_${toDate || todayISO}.pdf`;
      const blob = await makePdf(printEl, fileName, {
        firm: activeFirm,
        dateLabel: formatDateIN(todayISO),
        cropLabel: activeReportCropLabel,
      });
      if (mode === 'pdf') {
        downloadPdfBlob(blob, fileName);
      } else {
        const kObj =
          kisanFilter === 'all' ? null : dataset?.kisans.find((k) => k.id === kisanFilter);
        const msg = buildDocMessage(settings, 'report', {
          kisan: kObj?.name || '',
          aadhaar: kObj ? formatMaskedAadhaar(kObj.aadhaar_no) : '',
          firm: activeFirm.name,
          amount: '',
          date: formatDateIN(toDate || todayISO),
          due: '',
          slipno: reportTitle,
        });
        await sharePdf(blob, fileName, msg);
      }
    } finally {
      setPdfBusy(null);
    }
  };

  const renderCell = (
    val: string | number,
    colIndex: number,
    table: ReportTableData
  ): string => {
    if (typeof val === 'number') {
      if (table.currencyCols.includes(colIndex)) {
        return formatINR(val);
      }
      if (table.bagsCols?.includes(colIndex)) {
        return formatBagsLabel(val, lang);
      }
      return Number.isInteger(val) ? String(val) : val.toFixed(2);
    }
    return val;
  };

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header & Actions */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {rt.title}
              </h1>
              <span
                className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                  !isNonCropReport && isSingleCrop
                    ? 'border-[#166534] bg-[#166534] text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {activeReportCropLabel}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {activeFirm.name} · {rt.reportNames[selectedReport]}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => handleReportPdf('share')}
              disabled={loading || reportTables.length === 0 || pdfBusy !== null}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{pdfBusy === 'share' ? t.pdfShare.generatingPdf : t.pdfShare.shareWhatsApp}</span>
            </button>
            <button
              type="button"
              onClick={() => handleReportPdf('pdf')}
              disabled={loading || reportTables.length === 0 || pdfBusy !== null}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <FileDown className="h-4 w-4 text-[#166534]" />
              <span>{pdfBusy === 'pdf' ? t.pdfShare.generatingPdf : t.pdfShare.downloadPdf}</span>
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={loading || reportTables.length === 0}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Download className="h-4 w-4" />
              <span>{rt.exportExcel}</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              disabled={loading || reportTables.length === 0}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Printer className="h-4 w-4 text-[#166534]" />
              <span>{rt.printA4}</span>
            </button>
          </div>
        </div>

        {/* Report Picker Grid */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="mb-2.5 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-slate-500">
            <FileBarChart className="h-4 w-4 text-[#166534]" />
            <span>{rt.selectReport}</span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {REPORT_IDS.map((rid) => {
              const active = selectedReport === rid;
              return (
                <button
                  key={rid}
                  type="button"
                  onClick={() => setSelectedReport(rid)}
                  className={`min-h-[44px] rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'border-[#166534] bg-[#166534] text-white'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-[#166534]/40 hover:bg-emerald-50/50'
                  }`}
                >
                  {rt.reportNames[rid]}
                </button>
              );
            })}
          </div>
        </section>

        {/* Filters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.fromDate}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.toDate}
              </label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.season}
              </label>
              <input
                type="text"
                value={seasonFilter}
                onChange={(e) => setSeasonFilter(e.target.value)}
                placeholder="2026-27"
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.crop}
              </label>
              <select
                value={effectiveCropFilter}
                disabled={isSingleCrop || isNonCropReport}
                onChange={(e) => setCropFilter(e.target.value as 'all' | CropCode)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="all">{rt.allCrops}</option>
                {CROPS.map((c) => (
                  <option key={c} value={c}>
                    {t.crops[c]}
                  </option>
                ))}
              </select>
              {isNonCropReport ? (
                <p className="mt-1 text-[11px] font-medium text-slate-500">
                  {t.cropSelector.debtCommonBadge}
                </p>
              ) : isSingleCrop ? (
                <p className="mt-1 text-[11px] font-medium text-[#166534]">
                  {t.cropSelector.lockedHint}
                </p>
              ) : null}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.kisan}
              </label>
              <select
                value={kisanFilter}
                onChange={(e) => setKisanFilter(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              >
                <option value="all">{rt.allKisans}</option>
                {getMainKisans(dataset?.kisans || []).map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.code} · {k.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-600">
                {rt.agency}
              </label>
              <select
                value={agencyFilter}
                onChange={(e) => setAgencyFilter(e.target.value)}
                className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              >
                <option value="all">{rt.allAgencies}</option>
                {(dataset?.buyers || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
            <p className="text-xs text-slate-500">{appliedFiltersSummary}</p>
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{rt.clearFilters}</span>
            </button>
          </div>
        </section>

        {/* Tables */}
        {loading ? (
          <div className="flex min-h-[200px] items-center justify-center rounded-2xl border border-slate-200 bg-white">
            <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-[#166534]" />
          </div>
        ) : (
          <div className="space-y-5">
            {reportTables.map((table, tIdx) => (
              <section
                key={`${selectedReport}_${tIdx}`}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
              >
                <div className="border-b border-slate-200 bg-slate-50/70 px-4 py-3">
                  <h2 className="text-sm font-bold text-slate-900">
                    {table.title || rt.reportNames[selectedReport]}
                  </h2>
                </div>

                {table.rows.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    {rt.noRows}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                          {table.headers.map((h, ci) => (
                            <th
                              key={ci}
                              className={`px-3.5 py-2.5 ${
                                table.numericCols.includes(ci) ? 'text-right' : 'text-left'
                              }`}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {table.rows.map((row, ri) => (
                          <tr key={ri} className="hover:bg-slate-50/60">
                            {row.map((cell, ci) => (
                              <td
                                key={ci}
                                className={`px-3.5 py-2.5 text-slate-800 ${
                                  table.numericCols.includes(ci)
                                    ? 'font-mono-num text-right font-medium'
                                    : ''
                                }`}
                              >
                                {renderCell(cell, ci, table)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-[#166534]/30 bg-emerald-50/60 font-bold text-slate-900">
                          {table.totalsRow.map((cell, ci) => (
                            <td
                              key={ci}
                              className={`px-3.5 py-2.5 ${
                                table.numericCols.includes(ci)
                                  ? 'font-mono-num text-right text-[#166534]'
                                  : ''
                              }`}
                            >
                              {renderCell(cell, ci, table)}
                            </td>
                          ))}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>
            ))}
          </div>
        )}
      </div>

      {/* A4 Print Layout */}
      <div id="reports-print-sheet" className="print-sheet hidden text-slate-900 print:block">
        <div className="border-b-2 border-slate-800 pb-3">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-3">
              {activeFirm.logo_url ? (
                <img
                  src={activeFirm.logo_url}
                  alt={activeFirm.name}
                  className="h-12 w-12 rounded object-cover"
                />
              ) : null}
              <div>
                <h1 className="text-xl font-bold text-slate-900">{activeFirm.name}</h1>
                <p className="text-xs text-slate-600">
                  {[
                    activeFirm.address,
                    activeFirm.mobile ? `M: ${activeFirm.mobile}` : '',
                    activeFirm.license_no ? `Lic: ${activeFirm.license_no}` : '',
                  ]
                    .filter(Boolean)
                    .join('  ·  ')}
                </p>
              </div>
            </div>
            <div className="text-right text-xs">
              <div className="font-bold text-sm">{rt.reportNames[selectedReport]}</div>
              <div className="mt-0.5 font-semibold text-slate-800">
                {t.cropSelector.label}: {activeReportCropLabel}
              </div>
              <div className="mt-0.5 text-slate-600">
                {t.todayDate}: {formatDateIN(todayISO)}
              </div>
            </div>
          </div>

          <div className="mt-2 rounded border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-[11px] text-slate-700">
            <strong>{rt.filtersApplied}:</strong> {appliedFiltersSummary}
          </div>
        </div>

        <div className="mt-4 space-y-5">
          {reportTables.map((table, idx) => (
            <div key={idx}>
              {table.title ? (
                <h2 className="mb-1.5 text-xs font-bold uppercase text-slate-800">
                  {table.title}
                </h2>
              ) : null}
              <table className="w-full border-collapse border border-slate-400 text-[11px]">
                <thead>
                  <tr className="bg-slate-100">
                    {table.headers.map((h, ci) => (
                      <th
                        key={ci}
                        className={`border border-slate-400 px-2 py-1.5 font-bold ${
                          table.numericCols.includes(ci) ? 'text-right' : 'text-left'
                        }`}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table.rows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={table.headers.length}
                        className="border border-slate-400 px-2 py-4 text-center text-slate-500"
                      >
                        {rt.noRows}
                      </td>
                    </tr>
                  ) : (
                    table.rows.map((row, ri) => (
                      <tr key={ri}>
                        {row.map((cell, ci) => (
                          <td
                            key={ci}
                            className={`border border-slate-300 px-2 py-1 ${
                              table.numericCols.includes(ci)
                                ? 'font-mono-num text-right'
                                : ''
                            }`}
                          >
                            {renderCell(cell, ci, table)}
                          </td>
                        ))}
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 font-bold">
                    {table.totalsRow.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`border border-slate-400 px-2 py-1.5 ${
                          table.numericCols.includes(ci)
                            ? 'font-mono-num text-right'
                            : ''
                        }`}
                      >
                        {renderCell(cell, ci, table)}
                      </td>
                    ))}
                  </tr>
                </tfoot>
              </table>
            </div>
          ))}
        </div>
      </div>
    </>
  );
};
