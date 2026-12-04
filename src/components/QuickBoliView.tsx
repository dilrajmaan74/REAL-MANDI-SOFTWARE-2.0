import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Download,
  Edit3,
  FileText,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {
  computeWeightQtlFromBags,
  formatBagsLabel,
  getCropBagWeightKg,
} from '../lib/bagUtils';
import {
  computeNextAamadStatus,
  computeSlipBalance,
  getBoliBagsSplit,
  normalizeISODate,
  validateBoliAgainstSlip,
} from '../lib/balance';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  formatPartyLabel,
  getPartiesForMain,
  getRelationLabel,
  isLinkedParty,
  resolveMainKisanId,
  resolvePartyAndMain,
} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {
  buildBoliSlipHtml,
  buildDailyBoliReportHtml,
  type DailyBoliReportAgencyGroup,
  type DailyBoliReportEntry,
  type DailyBoliReportParams,
} from '../lib/slipHtml';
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
} from '../types/mandi';

interface QuickBoliViewProps {
  lang: Lang;
  activeFirm: Firm;
  cropSettings: FirmCropSetting[];
  settings?: FirmSettings | null;
}

interface QuickBoliRow {
  rowKey: string;
  kisan_id: string;
  kisan_query: string;
  party_kisan_id: string;
  buyer_id: string;
  old_bags: string;
  new_bags: string;
  weight_qtl: string;
  editingBoliId?: string;
  editingJformId?: string;
  editingJformNo?: string;
}

interface QuickBoliDraft {
  date: string;
  topBuyerId: string;
  topRate?: string;
  topRateTouched?: boolean;
  rows: QuickBoliRow[];
}

interface EditingBatchContext {
  date: string;
  buyerId?: string;
  buyerName?: string;
  boliIds: string[];
  originalAamadIds: string[];
  jformsByBoliId: Record<string, {id: string; jform_no: string; remarks: string}>;
}

interface LetterheadMeta {
  mandiName: string;
  mcLicenseNo: string;
}

interface DeleteConfirmTarget {
  date: string;
  buyerId?: string;
  buyerName?: string;
  items: SavedBoliResult[];
  totalBags: number;
  totalQtl: number;
  totalAmount: number;
}

interface PendingSlipInfo {
  slip: Aamad;
  slipTotalBags: number;
  slipOldBags: number;
  slipNewBags: number;
  soldBags: number;
  soldOldBags: number;
  soldNewBags: number;
  balanceBags: number;
  remBags: number;
  remOldBags: number;
  remNewBags: number;
  remQtl: number;
}

interface SlipAllocationChunk {
  slip: Aamad;
  oldBags: number;
  newBags: number;
  totalBags: number;
  weightQtl: number;
  ratePerQtl: number;
  amount: number;
  commRate: number;
  commissionAmount: number;
  netForKisan: number;
  cumulativeSlipUsedBags: number;
  cumulativeSlipUsedQtl: number;
}

interface QuickBoliRowState {
  empty: boolean;
  valid: boolean;
  errorMsg: string | null;
  exceedsBags: boolean;
  hasSlip: boolean;
  aayaBags: number;
  pehlanBikaBags: number;
  pichliRowsBags: number;
  availableBags: number;
  isRowBags: number;
  balanceAfterRow: number;
  oldBags: number;
  newBags: number;
  totalBags: number;
  primaryCropCode: CropCode;
  bagWeightKg: number | null;
  isAutoWeight: boolean;
  effectiveWeight: number;
  ratePerQtl: number;
  amount: number;
  commissionAmount: number;
  netForKisan: number;
  allocations: SlipAllocationChunk[];
  openSlipCount: number;
}

interface SavedBoliResult {
  boli: Boli;
  jform: JForm;
  slipNo: string;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function makeRowKey(): string {
  return `qbr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyRow(defaultBuyerId = ''): QuickBoliRow {
  return {
    rowKey: makeRowKey(),
    kisan_id: '',
    kisan_query: '',
    party_kisan_id: '',
    buyer_id: defaultBuyerId,
    old_bags: '',
    new_bags: '',
    weight_qtl: '',
  };
}

function createEmptyRows(count: number, defaultBuyerId = ''): QuickBoliRow[] {
  return Array.from({length: count}, () => createEmptyRow(defaultBuyerId));
}

function isRowEmpty(row: QuickBoliRow): boolean {
  return (
    !row.kisan_id &&
    !row.kisan_query.trim() &&
    !row.old_bags.trim() &&
    !row.new_bags.trim() &&
    !row.weight_qtl.trim()
  );
}

function getMaxJFormNumber(allRows: JForm[]): number {
  let maxNum = 0;
  for (const r of allRows) {
    const match = /^J(\d+)$/i.exec(r.jform_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return maxNum;
}

function rateKey(buyerId: string, cropCode: CropCode): string {
  return `${buyerId}__${cropCode}`;
}

function buildPendingSlipsData(
  aamadRows: Aamad[],
  boliRows: Boli[],
  cropSettings: FirmCropSetting[],
  isSingleCrop: boolean,
  singleCrop?: CropCode | null,
  excludeBoliIds?: Set<string>
) {
  const sortedAamad = [...aamadRows]
    .filter((slip) => !slip.is_deleted)
    .sort((a, b) => {
      if (a.date !== b.date) return a.date.localeCompare(b.date);
      const slipCmp = (a.slip_no || '').localeCompare(b.slip_no || '');
      if (slipCmp !== 0) return slipCmp;
      return a.created_at.localeCompare(b.created_at);
    });

  const byKisan = new Map<string, PendingSlipInfo[]>();

  for (const slip of sortedAamad) {
    if (isSingleCrop && singleCrop && slip.crop_code !== singleCrop) continue;

    const bal = computeSlipBalance(
      slip,
      boliRows,
      cropSettings,
      excludeBoliIds && excludeBoliIds.size > 0 ? {excludeBoliIds} : undefined
    );
    const remQtl =
      bal.balanceQtl !== null
        ? Math.max(0, bal.balanceQtl)
        : Math.max(0, round2((Number(slip.weight_qtl) || 0) - bal.soldQtl));

    const hasPendingBags = bal.balanceBags > 0;
    const hasPendingManualWeight = bal.aamadBags === 0 && remQtl > 0.001;
    if (!hasPendingBags && !hasPendingManualWeight) continue;

    const info: PendingSlipInfo = {
      slip,
      slipTotalBags: bal.aamadBags,
      slipOldBags: bal.aamadOldBags,
      slipNewBags: bal.aamadNewBags,
      soldBags: bal.soldBags,
      soldOldBags: bal.soldOldBags,
      soldNewBags: bal.soldNewBags,
      balanceBags: bal.balanceBags,
      remBags: bal.remBags,
      remOldBags: bal.remOldBags,
      remNewBags: bal.remNewBags,
      remQtl,
    };
    const list = byKisan.get(slip.kisan_id) || [];
    list.push(info);
    byKisan.set(slip.kisan_id, list);
  }

  return byKisan;
}

export const QuickBoliView: React.FC<QuickBoliViewProps> = ({
  lang,
  activeFirm,
  cropSettings,
  settings,
}) => {
  const t = TEXT[lang];
  const bt = t.boli;
  const at = t.aamad;
  const qb = t.quickBoli;
  const liveLabels = useMemo(
    () =>
      lang === 'pa'
        ? {
            aayaCol: 'ਆਇਆ',
            pehlanBikaCol: 'ਪਹਿਲਾਂ ਵਿਕਿਆ',
            pichliRowsCol: 'ਪਿਛਲੀਆਂ ਕਤਾਰਾਂ',
            isRowCol: 'ਇਹ ਕਤਾਰ',
            balanceCol: 'ਬਾਕੀ',
            availTag: 'ਉਪਲਬਧ',
            clearedTag: 'Cleared',
            batchSlipsBalanceLabel: 'ਖੁੱਲੀਆਂ ਪਰਚੀਆਂ ਦਾ ਕੁੱਲ ਬਾਕੀ',
            slipsCountUnit: 'ਖੁੱਲੀਆਂ ਪਰਚੀਆਂ',
            noBalanceAfterAboveErr: 'ਉੱਪਰ ਵਾਲੀਆਂ ਕਤਾਰਾਂ ਤੋਂ ਬਾਅਦ ਕੋਈ ਬਾਕੀ ਪਰਚੀ ਨਹੀਂ ਬਚੀ',
            splitPrefix: (n: number) => `${n} ਪਰਚੀਆਂ ਵਿੱਚ ਵੰਡਿਆ`,
            autoSlipPrefix: 'ਪਰਚੀ',
            moveUp: 'ਕਤਾਰ ਉੱਪਰ ਭੇਜੋ',
            moveDown: 'ਕਤਾਰ ਹੇਠਾਂ ਭੇਜੋ',
          }
        : {
            aayaCol: 'Aaya',
            pehlanBikaCol: 'Pehlan Bika',
            pichliRowsCol: 'Pichli Rows',
            isRowCol: 'Is Row',
            balanceCol: 'Balance',
            availTag: 'Avail',
            clearedTag: 'Cleared',
            batchSlipsBalanceLabel: 'Open Slips Total Balance',
            slipsCountUnit: 'open slips',
            noBalanceAfterAboveErr: 'No slip balance left after rows above',
            splitPrefix: (n: number) => `Split (${n} slips)`,
            autoSlipPrefix: 'Slip',
            moveUp: 'Move row up',
            moveDown: 'Move row down',
          },
    [lang]
  );
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const seasonKey = settings?.season_year || '2026-27';
  const draftPrefKey = `quick_boli_draft_${activeFirm.id}_${seasonKey}_${crop}`;
  const lastRatesPrefKey = `quick_boli_last_rates_${activeFirm.id}`;
  const letterheadPrefKey = `quick_boli_letterhead_${activeFirm.id}`;

  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jformsList, setJformsList] = useState<JForm[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const [entryDate, setEntryDate] = useState(todayISO);
  const [topBuyerId, setTopBuyerId] = useState('');
  const [topRate, setTopRate] = useState('');
  const [topRateTouched, setTopRateTouched] = useState(false);
  const [lastRatesByAgencyCrop, setLastRatesByAgencyCrop] = useState<Record<string, number>>({});
  const [rows, setRows] = useState<QuickBoliRow[]>(() => createEmptyRows(10, ''));
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  const [letterheadMeta, setLetterheadMeta] = useState<LetterheadMeta>({
    mandiName: '',
    mcLicenseNo: '',
  });
  const [expandedDates, setExpandedDates] = useState<Set<string>>(() => new Set());
  const [editingContext, setEditingContext] = useState<EditingBatchContext | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmTarget | null>(null);
  const [deletingBatch, setDeletingBatch] = useState(false);

  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBatch, setSavedBatch] = useState<SavedBoliResult[]>([]);
  const [printSlips, setPrintSlips] = useState<SavedBoliResult[]>([]);
  const [printReport, setPrintReport] = useState<DailyBoliReportParams | null>(null);
  const [busySlipId, setBusySlipId] = useState<string | null>(null);
  const [busyReportKey, setBusyReportKey] = useState<string | null>(null);

  // Floating Kisan + Linked Party type-ahead dropdown
  const [dropdownRowIdx, setDropdownRowIdx] = useState<number | null>(null);
  const [dropdownHighlight, setDropdownHighlight] = useState(0);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);

  const gridContainerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const topRateInputRef = useRef<HTMLInputElement>(null);

  const commissionByCrop = useMemo(() => {
    const map = new Map<CropCode, number>();
    for (const c of cropSettings) {
      map.set(c.crop_code, Number(c.commission_per_quintal) || 0);
    }
    return map;
  }, [cropSettings]);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    setError(null);
    setEditingContext(null);
    setSavedBatch([]);
    setDeleteConfirm(null);
    setPrintReport(null);
    setPrintSlips([]);
    try {
      const [
        kisanRows,
        aamadRows,
        boliRows,
        jformRows,
        buyerRows,
        photos,
        savedRatesPref,
        savedDraft,
        savedLetterhead,
      ] = await Promise.all([
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
        db.list<Buyer>('buyers', activeFirm.id),
        db.getPhotoMap(activeFirm.id),
        db.getPref<Record<string, number>>(lastRatesPrefKey, {}),
        db.getPref<QuickBoliDraft | null>(draftPrefKey, null),
        db.getPref<LetterheadMeta>(letterheadPrefKey, {mandiName: '', mcLicenseNo: ''}),
      ]);

      setKisans(kisanRows);
      setAamadList(aamadRows);
      setBoliList(boliRows);
      setJformsList(jformRows);
      setBuyers(buyerRows);
      setPhotoMap(photos);
      setLetterheadMeta({
        mandiName: savedLetterhead?.mandiName || '',
        mcLicenseNo: savedLetterhead?.mcLicenseNo || '',
      });

      // Build latest rate map per agency+crop from saved pref + most recent Boli records
      const mergedRates: Record<string, number> = {...(savedRatesPref || {})};
      const sortedBoli = [...boliRows].sort((a, b) =>
        b.date !== a.date
          ? b.date.localeCompare(a.date)
          : b.created_at.localeCompare(a.created_at)
      );
      for (const b of sortedBoli) {
        const key = rateKey(b.buyer_id, b.crop_code);
        const rate = Number(b.rate_per_qtl) || 0;
        if (rate > 0 && !mergedRates[key]) {
          mergedRates[key] = rate;
        }
      }
      setLastRatesByAgencyCrop(mergedRates);

      const actBuyers = buyerRows.filter((b) => b.is_active);
      const fallbackBuyer = actBuyers[0]?.id || buyerRows[0]?.id || '';
      const validBuyerIds = new Set(buyerRows.map((b) => b.id));

      const fallbackCrop: CropCode = singleCrop || 'kanak';
      if (savedDraft && Array.isArray(savedDraft.rows) && savedDraft.rows.length > 0) {
        const restoredTopBuyer =
          savedDraft.topBuyerId && validBuyerIds.has(savedDraft.topBuyerId)
            ? savedDraft.topBuyerId
            : fallbackBuyer;
        const kisanLookup = new Map(kisanRows.map((k) => [k.id, k]));
        const fallbackRateVal = restoredTopBuyer
          ? mergedRates[rateKey(restoredTopBuyer, fallbackCrop)]
          : 0;
        const restoredRate =
          savedDraft.topRate !== undefined
            ? savedDraft.topRate
            : fallbackRateVal > 0
              ? String(fallbackRateVal)
              : '';
        setEntryDate(savedDraft.date || todayISO);
        setTopBuyerId(restoredTopBuyer);
        setTopRate(restoredRate);
        setTopRateTouched(Boolean(savedDraft.topRateTouched));
        setRows(
          savedDraft.rows.map((r) => {
            const rawPartyId = r.party_kisan_id || r.kisan_id || '';
            const mainId = rawPartyId ? resolveMainKisanId(rawPartyId, kisanLookup) : '';
            return {
              rowKey: r.rowKey || makeRowKey(),
              kisan_id: mainId || r.kisan_id || '',
              kisan_query: r.kisan_query || '',
              party_kisan_id: rawPartyId || mainId || '',
              buyer_id:
                r.buyer_id && validBuyerIds.has(r.buyer_id) ? r.buyer_id : restoredTopBuyer,
              old_bags: r.old_bags ?? '',
              new_bags: r.new_bags ?? '',
              weight_qtl: r.weight_qtl ?? '',
            };
          })
        );
      } else {
        const fallbackRateVal = fallbackBuyer
          ? mergedRates[rateKey(fallbackBuyer, fallbackCrop)]
          : 0;
        setEntryDate(todayISO);
        setTopBuyerId(fallbackBuyer);
        setTopRate(fallbackRateVal > 0 ? String(fallbackRateVal) : '');
        setTopRateTouched(false);
        setRows(createEmptyRows(10, fallbackBuyer));
      }
      setHydrated(true);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id, draftPrefKey, lastRatesPrefKey, letterheadPrefKey, singleCrop, todayISO]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Auto-save draft locally (skip while editing a previously saved batch)
  useEffect(() => {
    if (!hydrated || editingContext) return;
    const timer = window.setTimeout(async () => {
      await db.setPref<QuickBoliDraft>(draftPrefKey, {
        date: entryDate,
        topBuyerId,
        topRate,
        topRateTouched,
        rows,
      });
      setDraftSavedAt(new Date().toISOString());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hydrated, editingContext, draftPrefKey, entryDate, topBuyerId, topRate, topRateTouched, rows]);

  // Close floating Kisan dropdown on outside click / scroll
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (dropdownRef.current?.contains(target)) return;
      if (target.closest('[data-qb-kisan-input="true"]')) return;
      setDropdownRowIdx(null);
    };
    const handleScroll = (e: Event) => {
      const target = e.target as Node | null;
      if (target && dropdownRef.current?.contains(target)) return;
      setDropdownRowIdx(null);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, []);

  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const selectableParties = useMemo(() => {
    const active = kisans.filter((k) => k.is_active);
    return active.length > 0 ? active : kisans;
  }, [kisans]);
  const activeBuyers = useMemo(() => buyers.filter((b) => b.is_active), [buyers]);
  const selectableBuyers = activeBuyers.length > 0 ? activeBuyers : buyers;
  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);

  const editingExcludeBoliIds = useMemo(
    () => (editingContext ? new Set(editingContext.boliIds) : undefined),
    [editingContext]
  );

  // Pending Aamad slips per kisan computed via src/lib/balance.ts, sorted oldest first
  const pendingSlipsByKisan = useMemo(
    () =>
      buildPendingSlipsData(
        aamadList,
        boliList,
        cropSettings,
        isSingleCrop,
        singleCrop,
        editingExcludeBoliIds
      ),
    [aamadList, boliList, cropSettings, isSingleCrop, singleCrop, editingExcludeBoliIds]
  );

  const getLastRateStr = useCallback(
    (
      buyerId: string,
      cropCode: CropCode,
      mapOverride?: Record<string, number>
    ): string => {
      if (!buyerId) return '';
      const src = mapOverride || lastRatesByAgencyCrop;
      const val = src[rateKey(buyerId, cropCode)];
      return val && val > 0 ? String(val) : '';
    },
    [lastRatesByAgencyCrop]
  );

  // Determine a row's primary crop code (for rate/weight lookup)
  const getPrimaryCropForKisan = useCallback(
    (kisanId: string): CropCode => {
      if (isSingleCrop && singleCrop) return singleCrop;
      const slips = kisanId ? pendingSlipsByKisan.get(kisanId) : undefined;
      return slips?.[0]?.slip.crop_code || singleCrop || 'kanak';
    },
    [isSingleCrop, pendingSlipsByKisan, singleCrop]
  );

  const topRateNum = Math.max(0, Number(topRate) || 0);

  // Core FIFO allocator across rows (used both for live UI and fresh-DB save validation)
  const computeFifoRowStates = useCallback(
    (
      targetRows: QuickBoliRow[],
      slipsByKisan: Map<string, PendingSlipInfo[]>,
      bolisSource: Boli[],
      targetDate: string,
      batchRatePerQtl: number,
      excludeBoliIds?: Set<string>
    ): QuickBoliRowState[] => {
      const slipTracker = new Map<
        string,
        {
          remTotal: number;
          remOld: number;
          remNew: number;
          remQtl: number;
          usedBags: number;
          usedQtl: number;
        }
      >();
      for (const slips of slipsByKisan.values()) {
        for (const s of slips) {
          slipTracker.set(s.slip.id, {
            remTotal: s.balanceBags,
            remOld: s.remOldBags,
            remNew: s.remNewBags,
            remQtl: s.remQtl,
            usedBags: 0,
            usedQtl: 0,
          });
        }
      }

      const aboveBagsByKisan = new Map<string, number>();
      const aboveQtlByKisan = new Map<string, number>();
      const results: QuickBoliRowState[] = [];

      for (let idx = 0; idx < targetRows.length; idx++) {
        const r = targetRows[idx];
        const fallbackCrop: CropCode = singleCrop || 'kanak';
        const fallbackKg = getCropBagWeightKg(cropSettings, fallbackCrop);
        const fallbackAuto = fallbackKg !== null && fallbackKg > 0;

        if (isRowEmpty(r)) {
          results.push({
            empty: true,
            valid: false,
            errorMsg: null,
            exceedsBags: false,
            hasSlip: false,
            aayaBags: 0,
            pehlanBikaBags: 0,
            pichliRowsBags: 0,
            availableBags: 0,
            isRowBags: 0,
            balanceAfterRow: 0,
            oldBags: 0,
            newBags: 0,
            totalBags: 0,
            primaryCropCode: fallbackCrop,
            bagWeightKg: fallbackKg,
            isAutoWeight: fallbackAuto,
            effectiveWeight: 0,
            ratePerQtl: batchRatePerQtl,
            amount: 0,
            commissionAmount: 0,
            netForKisan: 0,
            allocations: [],
            openSlipCount: 0,
          });
          continue;
        }

        const oldRaw = Number(r.old_bags) || 0;
        const newRaw = Number(r.new_bags) || 0;
        const rowOldBags = Math.max(0, Math.round(oldRaw));
        const rowNewBags = Math.max(0, Math.round(newRaw));
        const isRowBags = rowOldBags + rowNewBags;
        const ratePerQtl = Math.max(0, batchRatePerQtl);

        if (!r.kisan_id) {
          const effW = fallbackAuto
            ? computeWeightQtlFromBags(isRowBags, fallbackKg)
            : Math.max(0, Number(r.weight_qtl) || 0);
          const amt = round2(effW * ratePerQtl);
          const comm = round2(effW * (commissionByCrop.get(fallbackCrop) ?? 0));
          results.push({
            empty: false,
            valid: false,
            errorMsg: qb.missingKisanErr,
            exceedsBags: false,
            hasSlip: false,
            aayaBags: 0,
            pehlanBikaBags: 0,
            pichliRowsBags: 0,
            availableBags: 0,
            isRowBags,
            balanceAfterRow: 0,
            oldBags: rowOldBags,
            newBags: rowNewBags,
            totalBags: isRowBags,
            primaryCropCode: fallbackCrop,
            bagWeightKg: fallbackKg,
            isAutoWeight: fallbackAuto,
            effectiveWeight: effW,
            ratePerQtl,
            amount: amt,
            commissionAmount: comm,
            netForKisan: round2(amt - comm),
            allocations: [],
            openSlipCount: 0,
          });
          continue;
        }

        const kisanSlips = slipsByKisan.get(r.kisan_id) || [];
        if (kisanSlips.length === 0) {
          const effW = fallbackAuto
            ? computeWeightQtlFromBags(isRowBags, fallbackKg)
            : Math.max(0, Number(r.weight_qtl) || 0);
          const amt = round2(effW * ratePerQtl);
          const comm = round2(effW * (commissionByCrop.get(fallbackCrop) ?? 0));
          results.push({
            empty: false,
            valid: false,
            errorMsg: qb.noPendingSlipErr,
            exceedsBags: false,
            hasSlip: false,
            aayaBags: 0,
            pehlanBikaBags: 0,
            pichliRowsBags: 0,
            availableBags: 0,
            isRowBags,
            balanceAfterRow: 0,
            oldBags: rowOldBags,
            newBags: rowNewBags,
            totalBags: isRowBags,
            primaryCropCode: fallbackCrop,
            bagWeightKg: fallbackKg,
            isAutoWeight: fallbackAuto,
            effectiveWeight: effW,
            ratePerQtl,
            amount: amt,
            commissionAmount: comm,
            netForKisan: round2(amt - comm),
            allocations: [],
            openSlipCount: 0,
          });
          continue;
        }

        // Kisan-level live totals across all his open slips
        let aayaBags = 0;
        let pehlanBikaBags = 0;
        let totalOpenBalanceBags = 0;
        let totalOpenRemQtl = 0;
        for (const s of kisanSlips) {
          aayaBags += s.slipTotalBags;
          pehlanBikaBags += s.soldBags;
          totalOpenBalanceBags += s.balanceBags;
          totalOpenRemQtl = round2(totalOpenRemQtl + s.remQtl);
        }

        const pichliRowsBags = aboveBagsByKisan.get(r.kisan_id) || 0;
        const pichliRowsQtl = aboveQtlByKisan.get(r.kisan_id) || 0;
        const availableBags = totalOpenBalanceBags - pichliRowsBags;
        const availableQtl = round2(totalOpenRemQtl - pichliRowsQtl);
        const balanceAfterRow = availableBags - isRowBags;

        // First open slip still having remaining balance for crop hint when row exceeds or has 0 bags
        const firstAvailableSlip = kisanSlips.find((s) => {
          const tr = slipTracker.get(s.slip.id);
          if (!tr) return false;
          return s.slipTotalBags > 0 ? tr.remTotal > 0 : tr.remQtl > 0.001;
        });
        const primaryCropCode: CropCode =
          firstAvailableSlip?.slip.crop_code || kisanSlips[0].slip.crop_code;
        const primaryBagKg = getCropBagWeightKg(cropSettings, primaryCropCode);
        const primaryIsAuto = primaryBagKg !== null && primaryBagKg > 0;

        const isBagMode = aayaBags > 0;
        const allocations: SlipAllocationChunk[] = [];
        let dateErrorMsg: string | null = null;
        let dateExceedError = false;

        if (isBagMode) {
          aboveBagsByKisan.set(r.kisan_id, pichliRowsBags + isRowBags);

          if (isRowBags > 0 && availableBags > 0) {
            const allocatableTotal = Math.min(isRowBags, availableBags);
            let remainingToAllocate = allocatableTotal;
            let remRowOld = Math.min(rowOldBags, allocatableTotal);
            let remRowNew = Math.max(0, allocatableTotal - remRowOld);

            // Count auto vs manual chunks for weight calculation
            const tentativeChunks: Array<{
              slipInfo: PendingSlipInfo;
              takeBags: number;
              chunkOld: number;
              chunkNew: number;
              bagKg: number | null;
            }> = [];

            for (const slipInfo of kisanSlips) {
              if (remainingToAllocate <= 0) break;
              const tr = slipTracker.get(slipInfo.slip.id);
              if (!tr || tr.remTotal <= 0) continue;

              const takeBags = Math.min(remainingToAllocate, tr.remTotal);
              const minOld = Math.max(0, takeBags - remRowNew);
              const maxOld = Math.min(takeBags, remRowOld);
              const chunkOld = Math.min(maxOld, Math.max(minOld, tr.remOld));
              const chunkNew = takeBags - chunkOld;

              remRowOld -= chunkOld;
              remRowNew -= chunkNew;
              remainingToAllocate -= takeBags;

              tentativeChunks.push({
                slipInfo,
                takeBags,
                chunkOld,
                chunkNew,
                bagKg: getCropBagWeightKg(cropSettings, slipInfo.slip.crop_code),
              });
            }

            const manualTotalEntered = Math.max(0, Number(r.weight_qtl) || 0);
            const manualBagsSum = tentativeChunks.reduce(
              (sum, c) => (c.bagKg === null || c.bagKg <= 0 ? sum + c.takeBags : sum),
              0
            );
            let manualBagsAllocatedSoFar = 0;
            let manualQtlAllocatedSoFar = 0;

            for (const tc of tentativeChunks) {
              const tr = slipTracker.get(tc.slipInfo.slip.id)!;
              let chunkQtl = 0;
              if (tc.bagKg !== null && tc.bagKg > 0) {
                chunkQtl = computeWeightQtlFromBags(tc.takeBags, tc.bagKg);
              } else if (manualBagsSum > 0) {
                manualBagsAllocatedSoFar += tc.takeBags;
                if (manualBagsAllocatedSoFar >= manualBagsSum) {
                  chunkQtl = Math.max(0, round2(manualTotalEntered - manualQtlAllocatedSoFar));
                } else {
                  chunkQtl = round2((manualTotalEntered * tc.takeBags) / manualBagsSum);
                  manualQtlAllocatedSoFar = round2(manualQtlAllocatedSoFar + chunkQtl);
                }
              }

              tr.remTotal -= tc.takeBags;
              tr.remOld = Math.max(0, tr.remOld - tc.chunkOld);
              tr.remNew = Math.max(0, tr.remTotal - tr.remOld);
              tr.usedBags += tc.takeBags;
              tr.usedQtl = round2(tr.usedQtl + chunkQtl);

              const chunkAmt = round2(chunkQtl * ratePerQtl);
              const commRate = commissionByCrop.get(tc.slipInfo.slip.crop_code) ?? 0;
              const chunkComm = round2(chunkQtl * commRate);

              allocations.push({
                slip: tc.slipInfo.slip,
                oldBags: tc.chunkOld,
                newBags: tc.chunkNew,
                totalBags: tc.takeBags,
                weightQtl: chunkQtl,
                ratePerQtl,
                amount: chunkAmt,
                commRate,
                commissionAmount: chunkComm,
                netForKisan: round2(chunkAmt - chunkComm),
                cumulativeSlipUsedBags: tr.usedBags,
                cumulativeSlipUsedQtl: tr.usedQtl,
              });

              if (!dateErrorMsg) {
                const check = validateBoliAgainstSlip({
                  slip: tc.slipInfo.slip,
                  boliDate: targetDate,
                  candidateBags: tr.usedBags,
                  existingBolis: bolisSource,
                  excludeBoliIds,
                });
                if (!check.valid) {
                  if (check.code === 'date_before_aamad') {
                    dateErrorMsg = `${qb.dateBeforeAamadErr} (${tc.slipInfo.slip.slip_no}: ${formatDateIN(tc.slipInfo.slip.date)})`;
                    dateExceedError = false;
                  } else {
                    dateErrorMsg = `${qb.exceedsRemainingErr} (${tc.slipInfo.slip.slip_no}: ${tr.usedBags}/${check.remainingBags})`;
                    dateExceedError = true;
                  }
                }
              }
            }
          }
        } else {
          // Manual-weight-only slips (aamadBags === 0)
          const manualEnteredQtl = Math.max(0, Number(r.weight_qtl) || 0);
          aboveQtlByKisan.set(r.kisan_id, round2(pichliRowsQtl + manualEnteredQtl));
          let remQtlToAllocate = Math.min(manualEnteredQtl, Math.max(0, availableQtl));

          for (const slipInfo of kisanSlips) {
            if (remQtlToAllocate <= 0.001) break;
            const tr = slipTracker.get(slipInfo.slip.id);
            if (!tr || tr.remQtl <= 0.001) continue;

            const takeQtl = round2(Math.min(remQtlToAllocate, tr.remQtl));
            remQtlToAllocate = round2(remQtlToAllocate - takeQtl);
            tr.remQtl = Math.max(0, round2(tr.remQtl - takeQtl));
            tr.usedQtl = round2(tr.usedQtl + takeQtl);

            const chunkAmt = round2(takeQtl * ratePerQtl);
            const commRate = commissionByCrop.get(slipInfo.slip.crop_code) ?? 0;
            const chunkComm = round2(takeQtl * commRate);

            allocations.push({
              slip: slipInfo.slip,
              oldBags: 0,
              newBags: 0,
              totalBags: 0,
              weightQtl: takeQtl,
              ratePerQtl,
              amount: chunkAmt,
              commRate,
              commissionAmount: chunkComm,
              netForKisan: round2(chunkAmt - chunkComm),
              cumulativeSlipUsedBags: 0,
              cumulativeSlipUsedQtl: tr.usedQtl,
            });

            if (!dateErrorMsg) {
              const check = validateBoliAgainstSlip({
                slip: slipInfo.slip,
                boliDate: targetDate,
                candidateBags: 0,
                existingBolis: bolisSource,
                excludeBoliIds,
              });
              if (!check.valid && check.code === 'date_before_aamad') {
                dateErrorMsg = `${qb.dateBeforeAamadErr} (${slipInfo.slip.slip_no}: ${formatDateIN(slipInfo.slip.date)})`;
                dateExceedError = false;
              }
            }
          }
        }

        // Compute row display weight / money
        const allAllocatedAuto =
          allocations.length > 0
            ? allocations.every((c) => {
                const kg = getCropBagWeightKg(cropSettings, c.slip.crop_code);
                return kg !== null && kg > 0;
              })
            : primaryIsAuto;

        let effectiveWeight = 0;
        let amount = 0;
        let commissionAmount = 0;
        if (allocations.length > 0 && isRowBags <= availableBags && isBagMode) {
          for (const c of allocations) {
            effectiveWeight = round2(effectiveWeight + c.weightQtl);
            amount = round2(amount + c.amount);
            commissionAmount = round2(commissionAmount + c.commissionAmount);
          }
        } else if (!isBagMode && allocations.length > 0 && (Number(r.weight_qtl) || 0) <= availableQtl + 0.001) {
          for (const c of allocations) {
            effectiveWeight = round2(effectiveWeight + c.weightQtl);
            amount = round2(amount + c.amount);
            commissionAmount = round2(commissionAmount + c.commissionAmount);
          }
        } else {
          effectiveWeight = primaryIsAuto
            ? computeWeightQtlFromBags(isRowBags, primaryBagKg)
            : Math.max(0, Number(r.weight_qtl) || 0);
          amount = round2(effectiveWeight * ratePerQtl);
          const commRate = commissionByCrop.get(primaryCropCode) ?? 0;
          commissionAmount = round2(effectiveWeight * commRate);
        }
        const netForKisan = round2(amount - commissionAmount);

        const noBagsLeftBeforeRow = isBagMode && availableBags <= 0;
        const exceedsTotalOpenBags = isBagMode && (noBagsLeftBeforeRow || balanceAfterRow < 0);
        const manualQtlEntered = Math.max(0, Number(r.weight_qtl) || 0);
        const exceedsManualQtl = !isBagMode && manualQtlEntered > availableQtl + 0.001;

        const baseMetrics = {
          empty: false,
          hasSlip: true,
          aayaBags,
          pehlanBikaBags,
          pichliRowsBags,
          availableBags,
          isRowBags,
          balanceAfterRow,
          oldBags: rowOldBags,
          newBags: rowNewBags,
          totalBags: isRowBags,
          primaryCropCode: allocations[0]?.slip.crop_code || primaryCropCode,
          bagWeightKg: primaryBagKg,
          isAutoWeight: allAllocatedAuto,
          effectiveWeight,
          ratePerQtl,
          amount,
          commissionAmount,
          netForKisan,
          allocations,
          openSlipCount: kisanSlips.length,
        };

        if (noBagsLeftBeforeRow) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: liveLabels.noBalanceAfterAboveErr,
            exceedsBags: true,
          });
          continue;
        }

        if (exceedsTotalOpenBags) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: `${qb.exceedsRemainingErr} (${isRowBags}/${Math.max(0, availableBags)})`,
            exceedsBags: true,
          });
          continue;
        }

        if (exceedsManualQtl) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: `${qb.exceedsRemainingErr} (${manualQtlEntered.toFixed(2)}/${Math.max(0, availableQtl).toFixed(2)})`,
            exceedsBags: true,
          });
          continue;
        }

        if (dateErrorMsg) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: dateErrorMsg,
            exceedsBags: dateExceedError,
          });
          continue;
        }

        const allowedIds = new Set(getPartiesForMain(kisans, r.kisan_id).map((p) => p.id));
        if (!r.party_kisan_id || !allowedIds.has(r.party_kisan_id)) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: qb.missingPartyErr,
            exceedsBags: false,
          });
          continue;
        }

        if (!r.buyer_id) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: qb.missingBuyerErr,
            exceedsBags: false,
          });
          continue;
        }

        if (
          oldRaw < 0 ||
          newRaw < 0 ||
          (isBagMode && isRowBags <= 0) ||
          effectiveWeight <= 0
        ) {
          results.push({
            ...baseMetrics,
            valid: false,
            errorMsg: qb.missingQtyRateErr,
            exceedsBags: false,
          });
          continue;
        }

        results.push({
          ...baseMetrics,
          valid: true,
          errorMsg: null,
          exceedsBags: false,
        });
      }

      return results;
    },
    [
      commissionByCrop,
      cropSettings,
      kisans,
      liveLabels.noBalanceAfterAboveErr,
      qb,
      singleCrop,
    ]
  );

  // Compute remaining oldest slip balance for a Kisan after consuming rows strictly above rowIdx
  const getKisanNextOpenSlipPrefill = useCallback(
    (kisanId: string, list: QuickBoliRow[], rowIdx: number) => {
      const kisanSlips = pendingSlipsByKisan.get(kisanId) || [];
      if (kisanSlips.length === 0) return null;

      const tracker = kisanSlips.map((s) => ({
        slipInfo: s,
        remTotal: s.balanceBags,
        remOld: s.remOldBags,
        remNew: s.remNewBags,
        remQtl: s.remQtl,
      }));

      for (let i = 0; i < rowIdx; i++) {
        const r = list[i];
        if (!r || r.kisan_id !== kisanId || isRowEmpty(r)) continue;
        const ob = Math.max(0, Math.round(Number(r.old_bags) || 0));
        const nb = Math.max(0, Math.round(Number(r.new_bags) || 0));
        const rowTotal = ob + nb;

        if (rowTotal > 0) {
          let remToConsume = rowTotal;
          let remRowOld = ob;
          let remRowNew = nb;
          for (const tr of tracker) {
            if (remToConsume <= 0) break;
            if (tr.remTotal <= 0) continue;
            const take = Math.min(remToConsume, tr.remTotal);
            const minOld = Math.max(0, take - remRowNew);
            const maxOld = Math.min(take, remRowOld);
            const takeOld = Math.min(maxOld, Math.max(minOld, tr.remOld));
            const takeNew = take - takeOld;
            tr.remTotal -= take;
            tr.remOld = Math.max(0, tr.remOld - takeOld);
            tr.remNew = Math.max(0, tr.remTotal - tr.remOld);
            remRowOld -= takeOld;
            remRowNew -= takeNew;
            remToConsume -= take;
          }
        } else {
          let remQtlToConsume = Math.max(0, Number(r.weight_qtl) || 0);
          for (const tr of tracker) {
            if (remQtlToConsume <= 0.001) break;
            if (tr.slipInfo.slipTotalBags > 0 || tr.remQtl <= 0.001) continue;
            const takeQ = round2(Math.min(remQtlToConsume, tr.remQtl));
            tr.remQtl = Math.max(0, round2(tr.remQtl - takeQ));
            remQtlToConsume = round2(remQtlToConsume - takeQ);
          }
        }
      }

      const firstAvail = tracker.find((tr) =>
        tr.slipInfo.slipTotalBags > 0 ? tr.remTotal > 0 : tr.remQtl > 0.001
      );
      return firstAvail || null;
    },
    [pendingSlipsByKisan]
  );

  // Col indices: 0=Kisan/Party, 1=Buyer, 2=OldBags, 3=NewBags, 4=Weight
  const focusCell = (rowIdx: number, colIdx: number) => {
    let targetRow = rowIdx;
    let targetCol = colIdx;
    if (targetCol > 4) {
      targetRow += 1;
      targetCol = 0;
    }
    if (targetCol < 0) {
      targetRow = Math.max(0, targetRow - 1);
      targetCol = 4;
    }

    if (targetCol !== 0) {
      setDropdownRowIdx(null);
    }

    if (targetRow >= rows.length) {
      setRows((prev) => [...prev, createEmptyRow(topBuyerId)]);
      window.setTimeout(() => {
        const el = gridContainerRef.current?.querySelector<HTMLElement>(
          `[data-qb-row="${targetRow}"][data-qb-col="${targetCol}"]`
        );
        el?.focus();
        if (el instanceof HTMLInputElement) el.select();
      }, 30);
      return;
    }

    while (targetCol <= 4) {
      const candidate = gridContainerRef.current?.querySelector<HTMLElement>(
        `[data-qb-row="${targetRow}"][data-qb-col="${targetCol}"]`
      );
      const isDisabled =
        (candidate instanceof HTMLInputElement && (candidate.disabled || candidate.readOnly)) ||
        (candidate instanceof HTMLSelectElement && candidate.disabled);
      if (candidate && !isDisabled) {
        candidate.focus();
        if (candidate instanceof HTMLInputElement) {
          candidate.select();
        }
        return;
      }
      targetCol += 1;
    }
    focusCell(targetRow + 1, 0);
  };

  const handleTopBuyerChange = (nextBuyerId: string) => {
    setTopBuyerId(nextBuyerId);
    if (!topRateTouched) {
      const firstRowWithKisan = rows.find((r) => Boolean(r.kisan_id));
      const cropCode = firstRowWithKisan
        ? getPrimaryCropForKisan(firstRowWithKisan.kisan_id)
        : singleCrop || 'kanak';
      const nextLastRate = getLastRateStr(nextBuyerId, cropCode);
      if (nextLastRate) {
        setTopRate(nextLastRate);
      }
    }
    setRows((prev) =>
      prev.map((row) => ({
        ...row,
        buyer_id: nextBuyerId,
      }))
    );
  };

  const handleTopRateChange = (val: string) => {
    setTopRate(val);
    setTopRateTouched(true);
    const num = Math.max(0, Number(val) || 0);
    if (num > 0 && topBuyerId) {
      const firstRowWithKisan = rows.find((r) => Boolean(r.kisan_id));
      const cropCode = firstRowWithKisan
        ? getPrimaryCropForKisan(firstRowWithKisan.kisan_id)
        : singleCrop || 'kanak';
      const key = rateKey(topBuyerId, cropCode);
      setLastRatesByAgencyCrop((prev) => {
        const nextMap = {...prev, [key]: num};
        void db.setPref(lastRatesPrefKey, nextMap);
        return nextMap;
      });
    }
  };

  const updateRowField = (
    rowIdx: number,
    patch: Partial<QuickBoliRow>,
    options?: {isBagsEdit?: boolean}
  ) => {
    setRows((prev) => {
      const next = [...prev];
      const current = next[rowIdx];
      if (!current) return prev;

      const updated: QuickBoliRow = {...current, ...patch};
      const rowCrop = getPrimaryCropForKisan(updated.kisan_id);

      // Keep weight_qtl synced when crop has fixed bag weight
      if (options?.isBagsEdit && updated.kisan_id) {
        const oldB = Math.max(0, Math.round(Number(updated.old_bags) || 0));
        const newB = Math.max(0, Math.round(Number(updated.new_bags) || 0));
        const totalB = Number(oldB) + Number(newB);
        const bagWeightKg = getCropBagWeightKg(cropSettings, rowCrop);
        if (bagWeightKg !== null && bagWeightKg > 0) {
          updated.weight_qtl =
            totalB > 0 ? computeWeightQtlFromBags(totalB, bagWeightKg).toFixed(2) : '';
        }
      }

      next[rowIdx] = updated;
      return next;
    });
  };

  const openDropdownForRow = (rowIdx: number, inputEl: HTMLInputElement) => {
    const rect = inputEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 240 && rect.top > 240;
    setDropdownRect({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(300, rect.width) - 8)),
      width: Math.max(300, rect.width),
      openUp,
    });
    setDropdownRowIdx(rowIdx);
    setDropdownHighlight(0);
  };

  const formatTypeAheadDisplay = useCallback(
    (picked: Kisan) => {
      if (isLinkedParty(picked)) {
        const mainId = resolveMainKisanId(picked.id, kisanMap);
        const mainK = kisanMap.get(mainId);
        return formatPartyLabel(picked, mainK, lang);
      }
      return `${picked.code} · ${picked.name}${picked.village ? ` (${picked.village})` : ''}`;
    },
    [kisanMap, lang]
  );

  const selectKisanForRow = (rowIdx: number, picked: Kisan, advanceFocus = true) => {
    const mainId = resolveMainKisanId(picked.id, kisanMap);
    const displayLabel = formatTypeAheadDisplay(picked);
    let suggestedRateForTop = '';

    setRows((prev) => {
      const next = [...prev];
      const cur = next[rowIdx];
      if (!cur) return prev;
      const effBuyer = cur.buyer_id || topBuyerId;

      const nextAvail = getKisanNextOpenSlipPrefill(mainId, next, rowIdx);

      let oldBagsStr = '';
      let newBagsStr = '';
      let weightStr = '';

      if (nextAvail) {
        const slip = nextAvail.slipInfo.slip;
        const bagWeightKg = getCropBagWeightKg(cropSettings, slip.crop_code);
        oldBagsStr = nextAvail.remTotal > 0 ? String(nextAvail.remOld) : '';
        newBagsStr = nextAvail.remTotal > 0 ? String(nextAvail.remNew) : '';

        if (bagWeightKg !== null && bagWeightKg > 0) {
          weightStr =
            nextAvail.remTotal > 0
              ? computeWeightQtlFromBags(nextAvail.remTotal, bagWeightKg).toFixed(2)
              : '';
        } else if (nextAvail.slipInfo.slipTotalBags > 0 && nextAvail.remTotal > 0) {
          const propQtl = round2(
            ((Number(slip.weight_qtl) || 0) / nextAvail.slipInfo.slipTotalBags) *
              nextAvail.remTotal
          );
          weightStr = propQtl > 0 ? propQtl.toFixed(2) : '';
        } else if (nextAvail.remQtl > 0) {
          weightStr = nextAvail.remQtl.toFixed(2);
        }

        suggestedRateForTop = getLastRateStr(effBuyer, slip.crop_code);
      }

      next[rowIdx] = {
        ...cur,
        kisan_id: mainId,
        party_kisan_id: picked.id,
        kisan_query: displayLabel,
        buyer_id: effBuyer,
        old_bags: oldBagsStr,
        new_bags: newBagsStr,
        weight_qtl: weightStr,
      };
      return next;
    });

    if (!topRateTouched && !topRate.trim() && suggestedRateForTop) {
      setTopRate(suggestedRateForTop);
    }

    setDropdownRowIdx(null);
    if (advanceFocus) {
      const targetCol = rows[rowIdx]?.buyer_id || topBuyerId ? 2 : 1;
      window.setTimeout(() => focusCell(rowIdx, targetCol), 15);
    }
  };

  const filteredDropdownKisans = useMemo(() => {
    if (dropdownRowIdx === null) return [];
    const row = rows[dropdownRowIdx];
    if (!row) return [];
    const selectedParty = row.party_kisan_id
      ? kisanMap.get(row.party_kisan_id)
      : row.kisan_id
        ? kisanMap.get(row.kisan_id)
        : undefined;
    const formattedSelected = selectedParty ? formatTypeAheadDisplay(selectedParty) : '';
    const rawQ = row.kisan_query.trim();
    const q = rawQ === formattedSelected ? '' : rawQ.toLowerCase();

    const matched = !q
      ? selectableParties
      : selectableParties.filter((k) => {
          const mainId = resolveMainKisanId(k.id, kisanMap);
          const mainK = kisanMap.get(mainId);
          const partyLabel = isLinkedParty(k) ? formatPartyLabel(k, mainK, lang).toLowerCase() : '';
          return (
            k.name.toLowerCase().includes(q) ||
            (k.code || '').toLowerCase().includes(q) ||
            (k.village || '').toLowerCase().includes(q) ||
            (k.mobile || '').toLowerCase().includes(q) ||
            (mainK?.name || '').toLowerCase().includes(q) ||
            (mainK?.code || '').toLowerCase().includes(q) ||
            partyLabel.includes(q)
          );
        });

    // Prioritize kisans/parties whose main kisan has pending Aamad slips
    return [...matched]
      .sort((a, b) => {
        const aMainId = resolveMainKisanId(a.id, kisanMap);
        const bMainId = resolveMainKisanId(b.id, kisanMap);
        const aHas = (pendingSlipsByKisan.get(aMainId)?.length || 0) > 0 ? 1 : 0;
        const bHas = (pendingSlipsByKisan.get(bMainId)?.length || 0) > 0 ? 1 : 0;
        if (aHas !== bHas) return bHas - aHas;
        const aMainName = kisanMap.get(aMainId)?.name || a.name;
        const bMainName = kisanMap.get(bMainId)?.name || b.name;
        const mainCmp = aMainName.localeCompare(bMainName);
        if (mainCmp !== 0) return mainCmp;
        const aLinked = isLinkedParty(a) ? 1 : 0;
        const bLinked = isLinkedParty(b) ? 1 : 0;
        if (aLinked !== bLinked) return aLinked - bLinked;
        return a.name.localeCompare(b.name);
      })
      .slice(0, 50);
  }, [dropdownRowIdx, rows, kisanMap, formatTypeAheadDisplay, selectableParties, lang, pendingSlipsByKisan]);

  const handleCellKeyDown = (
    e: React.KeyboardEvent<HTMLElement>,
    rowIdx: number,
    colIdx: number
  ) => {
    if (colIdx === 0 && dropdownRowIdx === rowIdx) {
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setDropdownHighlight((prev) =>
          Math.min(Math.max(0, filteredDropdownKisans.length - 1), prev + 1)
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setDropdownHighlight((prev) => Math.max(0, prev - 1));
        return;
      }
      if (e.key === 'Escape') {
        e.preventDefault();
        setDropdownRowIdx(null);
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        const chosen = filteredDropdownKisans[dropdownHighlight];
        if (chosen) {
          selectKisanForRow(rowIdx, chosen, true);
        } else if (rows[rowIdx]?.kisan_id) {
          setDropdownRowIdx(null);
          focusCell(rowIdx, rows[rowIdx]?.buyer_id || topBuyerId ? 2 : 1);
        }
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      focusCell(rowIdx, colIdx + 1);
    }
  };

  // Live sequential balance, FIFO slip allocation & validation per row via src/lib/balance.ts
  const rowStates = useMemo<QuickBoliRowState[]>(
    () =>
      computeFifoRowStates(
        rows,
        pendingSlipsByKisan,
        boliList,
        entryDate || todayISO,
        topRateNum,
        editingExcludeBoliIds
      ),
    [
      rows,
      pendingSlipsByKisan,
      boliList,
      entryDate,
      todayISO,
      topRateNum,
      editingExcludeBoliIds,
      computeFifoRowStates,
    ]
  );

  const summary = useMemo(() => {
    let validRows = 0;
    let invalidRows = 0;
    let totalOldBags = 0;
    let totalNewBags = 0;
    let totalBags = 0;
    let totalWeight = 0;
    let totalAmount = 0;
    let totalCommission = 0;
    const finalBalanceByKisan = new Map<string, {balance: number; slipCount: number}>();
    const byCrop: Record<
      CropCode,
      {rows: number; bags: number; weight: number; amount: number}
    > = {
      kanak: {rows: 0, bags: 0, weight: 0, amount: 0},
      jhona: {rows: 0, bags: 0, weight: 0, amount: 0},
      makki: {rows: 0, bags: 0, weight: 0, amount: 0},
    };

    rows.forEach((r, idx) => {
      const st = rowStates[idx];
      if (st.empty) return;
      if (st.hasSlip && r.kisan_id) {
        finalBalanceByKisan.set(r.kisan_id, {
          balance: st.balanceAfterRow,
          slipCount: st.openSlipCount,
        });
      }
      if (!st.valid) {
        invalidRows += 1;
        return;
      }
      validRows += 1;
      totalOldBags += st.oldBags;
      totalNewBags += st.newBags;
      totalBags += st.totalBags;
      totalWeight = round2(totalWeight + st.effectiveWeight);
      totalAmount = round2(totalAmount + st.amount);
      totalCommission = round2(totalCommission + st.commissionAmount);
      if (st.allocations.length > 0) {
        for (const chunk of st.allocations) {
          const c = chunk.slip.crop_code;
          if (byCrop[c]) {
            byCrop[c].bags += chunk.totalBags;
            byCrop[c].weight = round2(byCrop[c].weight + chunk.weightQtl);
            byCrop[c].amount = round2(byCrop[c].amount + chunk.amount);
          }
        }
        const countedCrops = new Set(st.allocations.map((c) => c.slip.crop_code));
        for (const c of countedCrops) {
          if (byCrop[c]) byCrop[c].rows += 1;
        }
      } else if (byCrop[st.primaryCropCode]) {
        byCrop[st.primaryCropCode].rows += 1;
        byCrop[st.primaryCropCode].bags += st.totalBags;
        byCrop[st.primaryCropCode].weight = round2(
          byCrop[st.primaryCropCode].weight + st.effectiveWeight
        );
        byCrop[st.primaryCropCode].amount = round2(
          byCrop[st.primaryCropCode].amount + st.amount
        );
      }
    });

    let totalBatchSlipsBalance = 0;
    let totalOpenSlipsCount = 0;
    for (const item of finalBalanceByKisan.values()) {
      totalBatchSlipsBalance += item.balance;
      totalOpenSlipsCount += item.slipCount;
    }

    return {
      validRows,
      invalidRows,
      totalOldBags,
      totalNewBags,
      totalBags,
      totalWeight,
      totalAmount,
      totalCommission,
      batchSlipCount: totalOpenSlipsCount,
      totalBatchSlipsBalance,
      byCrop,
    };
  }, [rows, rowStates]);

  const handleAddRow = () => {
    setRows((prev) => [...prev, createEmptyRow(topBuyerId)]);
  };

  const handleMoveRow = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    setRows((prev) => {
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(idx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setDropdownRowIdx(null);
  };

  const handleRemoveRow = (idx: number) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [createEmptyRow(topBuyerId)];
      }
      return prev.filter((_, i) => i !== idx);
    });
    if (dropdownRowIdx === idx) setDropdownRowIdx(null);
  };

  const handleClearGrid = () => {
    setError(null);
    setEditingContext(null);
    setRows(createEmptyRows(10, topBuyerId));
    setDropdownRowIdx(null);
  };

  const handleCancelEdit = () => {
    setError(null);
    setEditingContext(null);
    setTopRateTouched(false);
    setRows(createEmptyRows(10, topBuyerId));
    setDropdownRowIdx(null);
  };

  const handleSaveAll = async () => {
    setError(null);

    if (summary.invalidRows > 0) {
      setError(qb.fixInvalidRowsErr);
      const firstBadIdx = rowStates.findIndex((s) => !s.empty && !s.valid);
      if (firstBadIdx >= 0) {
        const badRow = rows[firstBadIdx];
        const badState = rowStates[firstBadIdx];
        const col = !badRow.kisan_id
          ? 0
          : !badRow.buyer_id
            ? 1
            : badState.exceedsBags
              ? 2
              : 2;
        focusCell(firstBadIdx, col);
      }
      return;
    }

    if (summary.validRows === 0) {
      setError(qb.noValidRowsErr);
      return;
    }

    if (topRateNum <= 0) {
      setError(qb.missingQtyRateErr);
      topRateInputRef.current?.focus();
      topRateInputRef.current?.select();
      return;
    }

    setSavingAll(true);
    try {
      const [allJformsIncludingDeleted, latestBoli, latestAamad] = await Promise.all([
        db.list<JForm>('jforms', activeFirm.id, {includeDeleted: true}),
        db.list<Boli>('boli', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);

      const excludeSet = editingContext ? new Set(editingContext.boliIds) : undefined;
      const saveDate = entryDate || todayISO;
      const freshSlipsByKisan = buildPendingSlipsData(
        latestAamad,
        latestBoli,
        cropSettings,
        isSingleCrop,
        singleCrop,
        excludeSet
      );
      const freshStates = computeFifoRowStates(
        rows,
        freshSlipsByKisan,
        latestBoli,
        saveDate,
        topRateNum,
        excludeSet
      );

      // Race-safe re-check against fresh DB state via balance.ts
      for (let i = 0; i < rows.length; i++) {
        const fs = freshStates[i];
        if (fs.empty) continue;
        if (!fs.valid || fs.allocations.length === 0) {
          setError(fs.errorMsg || qb.fixInvalidRowsErr);
          setSavingAll(false);
          setAamadList(latestAamad);
          setBoliList(latestBoli);
          return;
        }
        for (const chunk of fs.allocations) {
          const v = validateBoliAgainstSlip({
            slip: chunk.slip,
            boliDate: saveDate,
            candidateBags: chunk.cumulativeSlipUsedBags,
            existingBolis: latestBoli,
            excludeBoliIds: excludeSet,
          });
          if (!v.valid) {
            setError(
              v.code === 'date_before_aamad'
                ? `${qb.dateBeforeAamadErr} (${chunk.slip.slip_no}: ${formatDateIN(chunk.slip.date)})`
                : `${qb.exceedsRemainingErr} (${chunk.slip.slip_no}: ${chunk.cumulativeSlipUsedBags}/${v.remainingBags})`
            );
            setSavingAll(false);
            setAamadList(latestAamad);
            setBoliList(latestBoli);
            return;
          }
        }
      }

      let nextJNum = getMaxJFormNumber(allJformsIncludingDeleted) + 1;
      const createdResults: SavedBoliResult[] = [];
      const affectedAamadIds = new Set<string>(editingContext?.originalAamadIds || []);
      const nextRatesMap: Record<string, number> = {...lastRatesByAgencyCrop};
      const unusedOriginalBoliIds = new Set<string>(editingContext?.boliIds || []);

      for (let i = 0; i < rows.length; i++) {
        const fs = freshStates[i];
        if (fs.empty || !fs.valid) continue;
        const r = rows[i];

        for (let chunkIdx = 0; chunkIdx < fs.allocations.length; chunkIdx++) {
          const chunk = fs.allocations[chunkIdx];
          const slip = chunk.slip;
          const canReuseOriginal =
            Boolean(editingContext) &&
            chunkIdx === 0 &&
            Boolean(r.editingBoliId) &&
            unusedOriginalBoliIds.has(r.editingBoliId!);

          if (canReuseOriginal && r.editingBoliId) {
            unusedOriginalBoliIds.delete(r.editingBoliId);
            const origJfMeta = editingContext?.jformsByBoliId[r.editingBoliId];

            const savedBoli = await db.save<Boli>('boli', {
              id: r.editingBoliId,
              firm_id: activeFirm.id,
              date: saveDate,
              aamad_id: slip.id,
              kisan_id: slip.kisan_id,
              party_kisan_id: r.party_kisan_id || slip.kisan_id,
              crop_code: slip.crop_code,
              buyer_id: r.buyer_id,
              rate_per_qtl: chunk.ratePerQtl,
              weight_qtl: chunk.weightQtl,
              bags: chunk.totalBags,
              old_bags: chunk.oldBags,
              new_bags: chunk.newBags,
              total_amount: chunk.amount,
              commission_rate: chunk.commRate,
              commission_amount: chunk.commissionAmount,
              net_for_kisan: chunk.netForKisan,
            });

            const existingJformId = r.editingJformId || origJfMeta?.id || '';
            const preservedJformNo =
              r.editingJformNo || origJfMeta?.jform_no || `J${String(nextJNum++).padStart(4, '0')}`;

            const savedJform = await db.save<JForm>('jforms', {
              ...(existingJformId ? {id: existingJformId} : {}),
              firm_id: activeFirm.id,
              jform_no: preservedJformNo,
              boli_id: savedBoli.id,
              date: savedBoli.date,
              kisan_id: savedBoli.kisan_id,
              party_kisan_id: savedBoli.party_kisan_id,
              crop_code: savedBoli.crop_code,
              bags: savedBoli.bags,
              old_bags: chunk.oldBags,
              new_bags: chunk.newBags,
              weight_qtl: savedBoli.weight_qtl,
              rate_per_qtl: savedBoli.rate_per_qtl,
              amount: savedBoli.total_amount,
              remarks: origJfMeta?.remarks || '',
            });

            if (chunk.ratePerQtl > 0) {
              nextRatesMap[rateKey(r.buyer_id, slip.crop_code)] = chunk.ratePerQtl;
            }
            affectedAamadIds.add(slip.id);
            createdResults.push({
              boli: savedBoli,
              jform: savedJform,
              slipNo: slip.slip_no,
            });
          } else {
            const savedBoli = await db.save<Boli>('boli', {
              firm_id: activeFirm.id,
              date: saveDate,
              aamad_id: slip.id,
              kisan_id: slip.kisan_id,
              party_kisan_id: r.party_kisan_id || slip.kisan_id,
              crop_code: slip.crop_code,
              buyer_id: r.buyer_id,
              rate_per_qtl: chunk.ratePerQtl,
              weight_qtl: chunk.weightQtl,
              bags: chunk.totalBags,
              old_bags: chunk.oldBags,
              new_bags: chunk.newBags,
              total_amount: chunk.amount,
              commission_rate: chunk.commRate,
              commission_amount: chunk.commissionAmount,
              net_for_kisan: chunk.netForKisan,
            });

            const jformNo = `J${String(nextJNum).padStart(4, '0')}`;
            nextJNum += 1;

            const savedJform = await db.save<JForm>('jforms', {
              firm_id: activeFirm.id,
              jform_no: jformNo,
              boli_id: savedBoli.id,
              date: savedBoli.date,
              kisan_id: savedBoli.kisan_id,
              party_kisan_id: savedBoli.party_kisan_id,
              crop_code: savedBoli.crop_code,
              bags: savedBoli.bags,
              old_bags: chunk.oldBags,
              new_bags: chunk.newBags,
              weight_qtl: savedBoli.weight_qtl,
              rate_per_qtl: savedBoli.rate_per_qtl,
              amount: savedBoli.total_amount,
              remarks: '',
            });

            if (chunk.ratePerQtl > 0) {
              nextRatesMap[rateKey(r.buyer_id, slip.crop_code)] = chunk.ratePerQtl;
            }
            affectedAamadIds.add(slip.id);
            createdResults.push({
              boli: savedBoli,
              jform: savedJform,
              slipNo: slip.slip_no,
            });
          }
        }
      }

      // Soft-delete any rows removed while editing a saved batch
      if (editingContext && unusedOriginalBoliIds.size > 0) {
        for (const unusedBoliId of unusedOriginalBoliIds) {
          await db.remove('boli', unusedBoliId);
          const jfMeta = editingContext.jformsByBoliId[unusedBoliId];
          if (jfMeta?.id) {
            await db.remove('jforms', jfMeta.id);
          }
        }
      }

      // Sync Aamad statuses via src/lib/balance.ts
      const [postBoli, postAamad] = await Promise.all([
        db.list<Boli>('boli', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);
      for (const aid of affectedAamadIds) {
        const slip = postAamad.find((a) => a.id === aid);
        if (!slip || slip.is_deleted) continue;
        const nextStatus: AamadStatus = computeNextAamadStatus(slip, postBoli, cropSettings);
        if (slip.status !== nextStatus) {
          await db.save<Aamad>('aamad', {
            id: slip.id,
            firm_id: activeFirm.id,
            status: nextStatus,
          });
        }
      }

      // Refresh local lists & clear grid for next batch
      const [refreshedAamad, refreshedBoli, refreshedJforms] = await Promise.all([
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
      ]);
      setAamadList(refreshedAamad);
      setBoliList(refreshedBoli);
      setJformsList(refreshedJforms);
      setLastRatesByAgencyCrop(nextRatesMap);
      await db.setPref(lastRatesPrefKey, nextRatesMap);

      const cleared = createEmptyRows(10, topBuyerId);
      setEditingContext(null);
      setRows(cleared);
      await db.setPref<QuickBoliDraft>(draftPrefKey, {
        date: saveDate,
        topBuyerId,
        topRate,
        topRateTouched,
        rows: cleared,
      });
      setSavedBatch(createdResults);
      setExpandedDates((prev) => {
        const nextSet = new Set(prev);
        nextSet.add(saveDate);
        return nextSet;
      });
      setDropdownRowIdx(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Boli batch');
    } finally {
      setSavingAll(false);
    }
  };

  // Saved list grouped by date (descending) then agency
  const savedDateGroups = useMemo(() => {
    const aamadById = new Map(aamadList.map((a) => [a.id, a]));
    const jformByBoliId = new Map(
      jformsList.filter((jf) => !jf.is_deleted).map((jf) => [jf.boli_id, jf])
    );

    const activeBolis = boliList.filter((b) => {
      if (b.is_deleted) return false;
      if (isSingleCrop && singleCrop && b.crop_code !== singleCrop) return false;
      return true;
    });

    const byDate = new Map<string, SavedBoliResult[]>();
    for (const b of activeBolis) {
      const dateStr = normalizeISODate(b.date) || b.date;
      const existingJf = jformByBoliId.get(b.id);
      const slip = aamadById.get(b.aamad_id);
      const split = getBoliBagsSplit(b);
      const fallbackJf: JForm = existingJf || {
        id: '',
        firm_id: b.firm_id,
        jform_no: '—',
        boli_id: b.id,
        date: b.date,
        kisan_id: b.kisan_id,
        party_kisan_id: b.party_kisan_id,
        crop_code: b.crop_code,
        bags: split.totalBags,
        old_bags: split.oldBags,
        new_bags: split.newBags,
        weight_qtl: b.weight_qtl,
        rate_per_qtl: b.rate_per_qtl,
        amount: b.total_amount,
        remarks: '',
        created_at: b.created_at,
        updated_at: b.updated_at,
        is_deleted: false,
      };
      const arr = byDate.get(dateStr) || [];
      arr.push({
        boli: b,
        jform: fallbackJf,
        slipNo: slip?.slip_no || '—',
      });
      byDate.set(dateStr, arr);
    }

    return Array.from(byDate.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([date, rawItems]) => {
        const sortedItems = [...rawItems].sort((a, b) => {
          const jCmp = (a.jform.jform_no || '').localeCompare(b.jform.jform_no || '');
          return jCmp !== 0 ? jCmp : a.boli.created_at.localeCompare(b.boli.created_at);
        });

        const byAgency = new Map<string, SavedBoliResult[]>();
        for (const item of sortedItems) {
          const bid = item.boli.buyer_id || '__none__';
          const list = byAgency.get(bid) || [];
          list.push(item);
          byAgency.set(bid, list);
        }

        const agencies = Array.from(byAgency.entries())
          .map(([buyerId, items]) => {
            const buyerName =
              buyerId === '__none__' ? '—' : buyerMap.get(buyerId)?.name || '—';
            let oldBags = 0;
            let newBags = 0;
            let totalBags = 0;
            let totalQtl = 0;
            let totalAmount = 0;
            for (const it of items) {
              const split = getBoliBagsSplit(it.boli);
              oldBags += split.oldBags;
              newBags += split.newBags;
              totalBags += split.totalBags;
              totalQtl = round2(totalQtl + (Number(it.boli.weight_qtl) || 0));
              totalAmount = round2(totalAmount + (Number(it.boli.total_amount) || 0));
            }
            return {
              buyerId,
              buyerName,
              items,
              entries: items.length,
              oldBags,
              newBags,
              totalBags,
              totalQtl,
              totalAmount,
            };
          })
          .sort((a, b) => a.buyerName.localeCompare(b.buyerName));

        let dayOldBags = 0;
        let dayNewBags = 0;
        let dayTotalBags = 0;
        let dayTotalQtl = 0;
        let dayTotalAmount = 0;
        for (const ag of agencies) {
          dayOldBags += ag.oldBags;
          dayNewBags += ag.newBags;
          dayTotalBags += ag.totalBags;
          dayTotalQtl = round2(dayTotalQtl + ag.totalQtl);
          dayTotalAmount = round2(dayTotalAmount + ag.totalAmount);
        }

        return {
          date,
          items: sortedItems,
          agencies,
          entries: sortedItems.length,
          oldBags: dayOldBags,
          newBags: dayNewBags,
          totalBags: dayTotalBags,
          totalQtl: dayTotalQtl,
          totalAmount: dayTotalAmount,
        };
      });
  }, [aamadList, boliList, buyerMap, isSingleCrop, jformsList, singleCrop]);

  const updateLetterheadField = (patch: Partial<LetterheadMeta>) => {
    setLetterheadMeta((prev) => {
      const next = {...prev, ...patch};
      void db.setPref(letterheadPrefKey, next);
      return next;
    });
  };

  const toggleDateExpanded = (date: string) => {
    setExpandedDates((prev) => {
      const next = new Set(prev);
      if (next.has(date)) {
        next.delete(date);
      } else {
        next.add(date);
      }
      return next;
    });
  };

  const buildReportParamsForGroup = useCallback(
    (date: string, items: SavedBoliResult[], targetBuyerId?: string): DailyBoliReportParams => {
      const sortedItems = [...items].sort((a, b) => {
        const jCmp = (a.jform.jform_no || '').localeCompare(b.jform.jform_no || '');
        return jCmp !== 0 ? jCmp : a.boli.created_at.localeCompare(b.boli.created_at);
      });

      const byAgency = new Map<string, DailyBoliReportEntry[]>();
      for (const item of sortedItems) {
        const {mainKisan, partyKisan} = resolvePartyAndMain(
          kisanMap,
          item.boli.kisan_id,
          item.boli.party_kisan_id
        );
        const bid = item.boli.buyer_id || '__none__';
        const buyerName = bid === '__none__' ? '—' : buyerMap.get(bid)?.name || '—';
        const kisanDisplay = mainKisan ? `${mainKisan.code} · ${mainKisan.name}` : '—';
        const linked = Boolean(partyKisan && isLinkedParty(partyKisan));
        const relLabel = getRelationLabel(
          linked ? partyKisan?.relation || 'other' : 'self',
          lang
        );
        const partyRelationDisplay = partyKisan
          ? `${partyKisan.name} (${relLabel})`
          : mainKisan
            ? `${mainKisan.name} (${relLabel})`
            : '—';
        const split = getBoliBagsSplit(item.boli);
        const entry: DailyBoliReportEntry = {
          jformNo: item.jform.jform_no || '—',
          kisanDisplay,
          partyRelationDisplay,
          buyerId: bid,
          buyerName,
          cropCode: item.boli.crop_code,
          oldBags: split.oldBags,
          newBags: split.newBags,
          totalBags: split.totalBags,
          weightQtl: Number(item.boli.weight_qtl) || 0,
          ratePerQtl: Number(item.boli.rate_per_qtl) || 0,
          amount: Number(item.boli.total_amount) || 0,
        };
        const arr = byAgency.get(bid) || [];
        arr.push(entry);
        byAgency.set(bid, arr);
      }

      const groups: DailyBoliReportAgencyGroup[] = Array.from(byAgency.entries())
        .map(([buyerId, entries]) => {
          const buyerName = entries[0]?.buyerName || '—';
          let oldBags = 0;
          let newBags = 0;
          let totalBags = 0;
          let weightQtl = 0;
          let amount = 0;
          for (const e of entries) {
            oldBags += e.oldBags;
            newBags += e.newBags;
            totalBags += e.totalBags;
            weightQtl = round2(weightQtl + e.weightQtl);
            amount = round2(amount + e.amount);
          }
          return {
            buyerId,
            buyerName,
            entries,
            oldBags,
            newBags,
            totalBags,
            weightQtl,
            amount,
          };
        })
        .sort((a, b) => a.buyerName.localeCompare(b.buyerName));

      let totalEntries = 0;
      let totalOldBags = 0;
      let totalNewBags = 0;
      let totalBags = 0;
      let totalQtl = 0;
      let totalAmount = 0;
      for (const g of groups) {
        totalEntries += g.entries.length;
        totalOldBags += g.oldBags;
        totalNewBags += g.newBags;
        totalBags += g.totalBags;
        totalQtl = round2(totalQtl + g.weightQtl);
        totalAmount = round2(totalAmount + g.amount);
      }

      const toTarget = targetBuyerId
        ? buyerMap.get(targetBuyerId)?.name || '—'
        : groups.map((g) => g.buyerName).filter(Boolean).join(', ') || '—';

      return {
        lang,
        firm: activeFirm,
        date,
        toTarget,
        mandiName: letterheadMeta.mandiName,
        mcLicenseNo: letterheadMeta.mcLicenseNo,
        cropLabel: cropBadgeLabel,
        groups,
        totals: {
          entries: totalEntries,
          oldBags: totalOldBags,
          newBags: totalNewBags,
          totalBags,
          weightQtl: totalQtl,
          amount: totalAmount,
        },
      };
    },
    [activeFirm, buyerMap, cropBadgeLabel, kisanMap, lang, letterheadMeta]
  );

  const handleReportAction = async (
    mode: 'pdf' | 'print' | 'share',
    date: string,
    items: SavedBoliResult[],
    targetBuyerId?: string
  ) => {
    if (items.length === 0) return;
    const reportParams = buildReportParamsForGroup(date, items, targetBuyerId);
    if (mode === 'print') {
      setPrintSlips([]);
      setPrintReport(reportParams);
      window.setTimeout(() => {
        window.print();
      }, 60);
      return;
    }

    const busyKey = `${date}_${targetBuyerId || 'all'}_${mode}`;
    setBusyReportKey(busyKey);
    try {
      const html = buildDailyBoliReportHtml(reportParams);
      const buyerSlug = targetBuyerId
        ? `_${(buyerMap.get(targetBuyerId)?.name || 'agency').replace(/[^a-zA-Z0-9_-]/g, '_')}`
        : '';
      const filename = `daily_boli_report_${date}${buyerSlug}.pdf`;
      const blob = await makePdf(html, filename, {
        firm: activeFirm,
        dateLabel: formatDateIN(date),
        cropLabel: cropBadgeLabel,
      });

      if (mode === 'pdf') {
        downloadPdfBlob(blob, filename);
      } else {
        const buyerObj = targetBuyerId ? buyerMap.get(targetBuyerId) : undefined;
        const msg = buildDocMessage(settings, 'report', {
          kisan: reportParams.toTarget,
          firm: activeFirm.name,
          amount: formatINR(reportParams.totals.amount),
          date: formatDateIN(date),
          due: '—',
          slipno: `Daily Boli Report (${reportParams.totals.entries})`,
        });
        await sharePdf(blob, filename, msg, buyerObj?.mobile);
      }
    } finally {
      setBusyReportKey(null);
    }
  };

  const handleEditAllGroup = (
    date: string,
    items: SavedBoliResult[],
    targetBuyerId?: string
  ) => {
    if (items.length === 0) return;
    setError(null);
    setSavedBatch([]);
    const sortedItems = [...items].sort((a, b) => {
      const jCmp = (a.jform.jform_no || '').localeCompare(b.jform.jform_no || '');
      return jCmp !== 0 ? jCmp : a.boli.created_at.localeCompare(b.boli.created_at);
    });

    const jformsByBoliId: Record<string, {id: string; jform_no: string; remarks: string}> = {};
    const origAamadSet = new Set<string>();

    const reopenedRows: QuickBoliRow[] = sortedItems.map((it) => {
      origAamadSet.add(it.boli.aamad_id);
      jformsByBoliId[it.boli.id] = {
        id: it.jform.id || '',
        jform_no: it.jform.jform_no || '',
        remarks: it.jform.remarks || '',
      };

      const partyId = it.boli.party_kisan_id || it.boli.kisan_id;
      const mainId = resolveMainKisanId(partyId, kisanMap) || it.boli.kisan_id;
      const partyObj = kisanMap.get(partyId) || kisanMap.get(mainId);
      const split = getBoliBagsSplit(it.boli);

      return {
        rowKey: makeRowKey(),
        kisan_id: mainId,
        kisan_query: partyObj ? formatTypeAheadDisplay(partyObj) : '',
        party_kisan_id: partyId,
        buyer_id: it.boli.buyer_id,
        old_bags: String(split.oldBags),
        new_bags: String(split.newBags),
        weight_qtl: Number(it.boli.weight_qtl).toFixed(2),
        editingBoliId: it.boli.id,
        editingJformId: it.jform.id || '',
        editingJformNo: it.jform.jform_no || '',
      };
    });

    const firstBuyerId = targetBuyerId || sortedItems[0]?.boli.buyer_id || topBuyerId;
    const firstRate = sortedItems[0]?.boli.rate_per_qtl;
    const buyerName = targetBuyerId ? buyerMap.get(targetBuyerId)?.name : undefined;

    setEditingContext({
      date,
      buyerId: targetBuyerId,
      buyerName,
      boliIds: sortedItems.map((it) => it.boli.id),
      originalAamadIds: Array.from(origAamadSet),
      jformsByBoliId,
    });
    setEntryDate(date);
    if (firstBuyerId) {
      setTopBuyerId(firstBuyerId);
    }
    if (firstRate && Number(firstRate) > 0) {
      setTopRate(String(firstRate));
      setTopRateTouched(true);
    }
    setRows(reopenedRows);
    setDropdownRowIdx(null);
    window.scrollTo({top: 0, behavior: 'smooth'});
  };

  const handleRequestDeleteGroup = (
    date: string,
    items: SavedBoliResult[],
    targetBuyerId?: string
  ) => {
    if (items.length === 0) return;
    let totalBags = 0;
    let totalQtl = 0;
    let totalAmount = 0;
    for (const it of items) {
      totalBags += getBoliBagsSplit(it.boli).totalBags;
      totalQtl = round2(totalQtl + (Number(it.boli.weight_qtl) || 0));
      totalAmount = round2(totalAmount + (Number(it.boli.total_amount) || 0));
    }
    setDeleteConfirm({
      date,
      buyerId: targetBuyerId,
      buyerName: targetBuyerId ? buyerMap.get(targetBuyerId)?.name : undefined,
      items,
      totalBags,
      totalQtl,
      totalAmount,
    });
  };

  const handleConfirmDeleteGroup = async () => {
    if (!deleteConfirm || deletingBatch) return;
    setDeletingBatch(true);
    setError(null);
    try {
      const affectedAamadIds = new Set<string>();
      const deletedBoliIds = new Set<string>();
      for (const it of deleteConfirm.items) {
        if (it.boli.aamad_id) affectedAamadIds.add(it.boli.aamad_id);
        deletedBoliIds.add(it.boli.id);
        await db.remove('boli', it.boli.id);
        if (it.jform?.id) {
          await db.remove('jforms', it.jform.id);
        }
      }

      const [postBoli, postAamad] = await Promise.all([
        db.list<Boli>('boli', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);
      for (const aid of affectedAamadIds) {
        const slip = postAamad.find((a) => a.id === aid);
        if (!slip || slip.is_deleted) continue;
        const nextStatus: AamadStatus = computeNextAamadStatus(slip, postBoli, cropSettings);
        if (slip.status !== nextStatus) {
          await db.save<Aamad>('aamad', {
            id: slip.id,
            firm_id: activeFirm.id,
            status: nextStatus,
          });
        }
      }

      const [refreshedAamad, refreshedBoli, refreshedJforms] = await Promise.all([
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
      ]);
      setAamadList(refreshedAamad);
      setBoliList(refreshedBoli);
      setJformsList(refreshedJforms);
      setSavedBatch((prev) => prev.filter((item) => !deletedBoliIds.has(item.boli.id)));
      if (editingContext && editingContext.boliIds.some((id) => deletedBoliIds.has(id))) {
        setEditingContext(null);
        setRows(createEmptyRows(10, topBuyerId));
      }
      setDeleteConfirm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete Boli entries');
      setDeleteConfirm(null);
    } finally {
      setDeletingBatch(false);
    }
  };

  const handleSlipPdfOrShare = async (
    item: SavedBoliResult,
    mode: 'download' | 'share'
  ) => {
    setBusySlipId(`${item.boli.id}_${mode}`);
    try {
      const {mainKisan, partyKisan} = resolvePartyAndMain(
        kisanMap,
        item.boli.kisan_id,
        item.boli.party_kisan_id
      );
      const buyer = buyerMap.get(item.boli.buyer_id);
      const photoUrl = settings?.show_kisan_photo_on_slips
        ? photoMap.get(partyKisan?.id || '') || photoMap.get(mainKisan?.id || '')
        : undefined;

      const html = buildBoliSlipHtml(
        lang,
        activeFirm,
        item.boli,
        item.jform,
        partyKisan,
        buyer,
        item.slipNo,
        mainKisan,
        photoUrl
      );
      const filename = `boli_${item.jform.jform_no}_${item.boli.date}.pdf`;
      const blob = await makePdf(html, filename, {
        firm: activeFirm,
        dateLabel: formatDateIN(item.boli.date),
      });

      if (mode === 'download') {
        downloadPdfBlob(blob, filename);
      } else {
        const msg = buildDocMessage(settings, 'boli', {
          kisan: partyKisan?.name || mainKisan?.name || '—',
          aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no),
          firm: activeFirm.name,
          amount: formatINR(item.boli.net_for_kisan),
          date: formatDateIN(item.boli.date),
          due: '—',
          slipno: item.jform.jform_no || item.slipNo,
        });
        await sharePdf(blob, filename, msg, partyKisan?.mobile || mainKisan?.mobile);
      }
    } finally {
      setBusySlipId(null);
    }
  };

  const triggerPrintSlips = (items: SavedBoliResult[]) => {
    setPrintReport(null);
    setPrintSlips(items);
    window.setTimeout(() => {
      window.print();
    }, 60);
  };

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Zap className="h-5 w-5 text-[#166534]" />
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{qb.title}</h1>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-xs font-bold ${
                  isSingleCrop
                    ? 'border-[#166534] bg-[#166534] text-white'
                    : 'border-slate-200 bg-slate-100 text-slate-700'
                }`}
              >
                {isSingleCrop && <Lock className="h-3 w-3" />}
                <span>{cropBadgeLabel}</span>
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">{qb.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {draftSavedAt && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#166534]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{qb.draftSavedBadge}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleClearGrid}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{qb.clearGrid}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={savingAll || loading}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingAll
                  ? qb.savingAll
                  : editingContext
                    ? `${lang === 'pa' ? 'ਅੱਪਡੇਟ ਸੰਭਾਲੋ' : 'Update Saved'} (${summary.validRows})`
                    : `${qb.saveAll} (${summary.validRows})`}
              </span>
            </button>
          </div>
        </div>

        {editingContext && (
          <div className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 font-semibold">
              <Edit3 className="h-4 w-4 shrink-0 text-amber-700" />
              <span>
                {lang === 'pa'
                  ? `ਸੰਪਾਦਨ ਮੋਡ: ${formatDateIN(editingContext.date)}${editingContext.buyerName ? ` · ${editingContext.buyerName}` : ''} (${editingContext.boliIds.length} ਐਂਟਰੀਆਂ) — ਜੇ-ਫਾਰਮ ਨੰਬਰ ਨਹੀਂ ਬਦਲਣਗੇ।`
                  : `Editing Saved Entries: ${formatDateIN(editingContext.date)}${editingContext.buyerName ? ` · ${editingContext.buyerName}` : ''} (${editingContext.boliIds.length} entries) — J-Form numbers stay unchanged.`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleCancelEdit}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-lg border border-amber-400 bg-white px-3 text-xs font-bold text-amber-900 hover:bg-amber-100"
            >
              <X className="h-3.5 w-3.5" />
              <span>{lang === 'pa' ? 'ਰੱਦ ਕਰੋ' : 'Cancel Edit'}</span>
            </button>
          </div>
        )}

        {!loading && buyers.length === 0 && (
          <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{qb.noBuyersWarn}</span>
          </div>
        )}

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Saved Results List after "Save All" */}
        {savedBatch.length > 0 && (
          <section className="rounded-2xl border border-emerald-300 bg-emerald-50/60 p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-[#166534]">
                  <CheckCircle2 className="h-5 w-5" />
                  <span>
                    {qb.savedBatchTitle} ({savedBatch.length})
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">{qb.savedBatchSubtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerPrintSlips(savedBatch)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 text-xs font-semibold text-white hover:bg-[#14532d] sm:text-sm"
                >
                  <Printer className="h-4 w-4" />
                  <span>{qb.printAllSlips}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSavedBatch([])}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                  <span>{qb.dismissResults}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 divide-y divide-emerald-200/70 rounded-xl border border-emerald-200 bg-white">
              {savedBatch.map((item) => {
                const {mainKisan, partyKisan} = resolvePartyAndMain(
                  kisanMap,
                  item.boli.kisan_id,
                  item.boli.party_kisan_id
                );
                const buyer = buyerMap.get(item.boli.buyer_id);
                const oldB = item.boli.old_bags ?? 0;
                const newB = item.boli.new_bags ?? item.boli.bags;
                return (
                  <div
                    key={item.boli.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <KisanAvatar
                        name={partyKisan?.name || mainKisan?.name || '—'}
                        photoUrl={
                          photoMap.get(partyKisan?.id || '') ||
                          photoMap.get(mainKisan?.id || '')
                        }
                        subtitle={mainKisan?.village}
                        size="sm"
                        lang={lang}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[#166534]">
                            {item.jform.jform_no}
                          </span>
                          <span className="font-mono-num text-xs font-semibold text-slate-500">
                            {item.slipNo}
                          </span>
                          <span className="font-bold text-slate-900">
                            {formatPartyLabel(partyKisan, mainKisan, lang)}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="font-semibold text-slate-800">
                            {buyer?.name || '—'}
                          </span>
                          <span>{t.crops[item.boli.crop_code]}</span>
                          <span className="font-mono-num font-semibold text-slate-800">
                            {formatBagsLabel(item.boli.bags, lang)}
                          </span>
                          <span className="font-mono-num text-slate-500">
                            ({at.oldShort}: {oldB} · {at.newShort}: {newB})
                          </span>
                          <span className="font-mono-num font-semibold text-slate-800">
                            {Number(item.boli.weight_qtl).toFixed(2)}{' '}
                            {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                          </span>
                          <span className="font-mono-num font-bold text-[#166534]">
                            {formatINR(item.boli.total_amount)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerPrintSlips([item])}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#166534]" />
                        <span>{qb.printSlip}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busySlipId !== null}
                        onClick={() => handleSlipPdfOrShare(item, 'download')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5 text-[#166534]" />
                        <span>
                          {busySlipId === `${item.boli.id}_download`
                            ? t.pdfShare.generatingPdf
                            : qb.pdfSlip}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busySlipId !== null}
                        onClick={() => handleSlipPdfOrShare(item, 'share')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white hover:bg-[#14532d] disabled:opacity-50"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>
                          {busySlipId === `${item.boli.id}_share`
                            ? t.pdfShare.generatingPdf
                            : qb.whatsappSlip}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Top Controls: Date + Compact Agency/Buyer + Single Rate (Rs/qtl) + Add Row */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex flex-wrap items-end gap-2.5 sm:gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {qb.dateLabel}
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="font-mono-num min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="w-44 sm:w-48">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {qb.topBuyerLabel}
                </label>
                <select
                  value={topBuyerId}
                  onChange={(e) => handleTopBuyerChange(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                >
                  <option value="">{qb.selectBuyerPlaceholder}</option>
                  {selectableBuyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="w-32 sm:w-36">
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {bt.ratePerQtl}
                </label>
                <input
                  ref={topRateInputRef}
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={topRate}
                  placeholder="0"
                  onChange={(e) => handleTopRateChange(e.target.value)}
                  className={`font-mono-num min-h-[44px] w-full rounded-xl border bg-white px-3 text-right text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 ${
                    summary.validRows > 0 && topRateNum <= 0
                      ? 'border-red-400 focus:border-red-600 focus:ring-red-200'
                      : 'border-slate-300 focus:border-[#166534] focus:ring-[#166534]/20'
                  }`}
                />
              </div>

              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#166534] bg-emerald-50/70 px-3.5 text-sm font-semibold text-[#166534] hover:bg-emerald-100"
              >
                <Plus className="h-4 w-4" />
                <span>{qb.addRow}</span>
              </button>
            </div>

            <div className="text-xs text-slate-500">{qb.keyboardHint}</div>
          </div>
        </section>

        {/* Spreadsheet Grid */}
        <section
          ref={gridContainerRef}
          className="overflow-hidden rounded-2xl border border-slate-200 bg-white"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="w-12 px-2.5 py-3 text-center">#</th>
                  <th className="min-w-[235px] px-2 py-3">{qb.kisanCol}</th>
                  <th className="w-40 px-2 py-3">{qb.buyerCol}</th>
                  <th className="w-28 px-2 py-3 text-right">{liveLabels.pichliRowsCol}</th>
                  <th className="w-28 min-w-[112px] px-2 py-3 text-right">{qb.oldBagsCol}</th>
                  <th className="w-28 min-w-[112px] px-2 py-3 text-right">{qb.newBagsCol}</th>
                  <th className="w-24 min-w-[90px] px-2 py-3 text-right">{liveLabels.isRowCol}</th>
                  <th className="w-28 px-2 py-3 text-right">{liveLabels.balanceCol}</th>
                  <th className="w-28 px-2 py-3 text-right">{qb.weightCol}</th>
                  <th className="w-32 px-2 py-3 text-right">{qb.amountCol}</th>
                  <th className="w-24 px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const st = rowStates[idx];
                  const isInvalid = !st.empty && !st.valid;
                  const avatarParty = row.party_kisan_id
                    ? kisanMap.get(row.party_kisan_id)
                    : row.kisan_id
                      ? kisanMap.get(row.kisan_id)
                      : undefined;

                  return (
                    <tr
                      key={row.rowKey}
                      className={
                        isInvalid
                          ? 'bg-red-50/90'
                          : st.valid
                            ? 'bg-emerald-50/30'
                            : 'hover:bg-slate-50/60'
                      }
                    >
                      <td className="px-2 py-1.5 text-center">
                        <div className="flex flex-col items-center justify-center">
                          <span
                            className={`font-mono-num text-xs font-bold ${
                              isInvalid
                                ? 'text-red-700'
                                : st.valid
                                  ? 'text-[#166534]'
                                  : 'text-slate-400'
                            }`}
                          >
                            {idx + 1}
                          </span>
                          {isInvalid && st.errorMsg && (
                            <span
                              title={st.errorMsg}
                              className="mt-0.5 text-[10px] font-bold leading-tight text-red-700"
                            >
                              !
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 0: Kisan / Linked Party Type-Ahead + Auto-Slip / Split Note */}
                      <td className="px-1.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          {(row.party_kisan_id || row.kisan_id) && avatarParty && (
                            <KisanAvatar
                              name={avatarParty.name}
                              photoUrl={
                                photoMap.get(row.party_kisan_id || '') ||
                                photoMap.get(row.kisan_id)
                              }
                              size="xs"
                              lang={lang}
                            />
                          )}
                          <input
                            type="text"
                            data-qb-row={idx}
                            data-qb-col={0}
                            data-qb-kisan-input="true"
                            enterKeyHint="next"
                            value={row.kisan_query}
                            placeholder={qb.searchKisanPlaceholder}
                            onFocus={(e) => openDropdownForRow(idx, e.currentTarget)}
                            onClick={(e) => openDropdownForRow(idx, e.currentTarget)}
                            onBlur={(e) => {
                              if (!dropdownRef.current?.contains(e.relatedTarget as Node | null)) {
                                setDropdownRowIdx((prev) => (prev === idx ? null : prev));
                              }
                            }}
                            onChange={(e) => {
                              const val = e.target.value;
                              updateRowField(idx, {
                                kisan_query: val,
                                kisan_id: '',
                                party_kisan_id: '',
                                old_bags: '',
                                new_bags: '',
                                weight_qtl: '',
                              });
                              openDropdownForRow(idx, e.currentTarget);
                            }}
                            onKeyDown={(e) => handleCellKeyDown(e, idx, 0)}
                            className={`min-h-[40px] min-w-0 flex-1 rounded-lg border px-2.5 text-sm focus:outline-none focus:ring-2 ${
                              isInvalid && !row.kisan_id
                                ? 'border-red-400 bg-white text-red-900 focus:border-red-600 focus:ring-red-200'
                                : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-[#166534]/20'
                            }`}
                          />
                        </div>
                        {st.allocations.length > 1 && !st.exceedsBags && (
                          <div className="mt-1 rounded border border-amber-200 bg-amber-50/90 px-1.5 py-0.5 text-[11px] font-semibold text-amber-900">
                            {liveLabels.splitPrefix(st.allocations.length)}:{' '}
                            <span className="font-mono-num">
                              {st.allocations
                                .map((c) => `${c.slip.slip_no} (${c.totalBags})`)
                                .join(' + ')}
                            </span>
                          </div>
                        )}
                        {st.allocations.length === 1 && !isInvalid && (
                          <div className="mt-0.5 px-1 text-[10px] font-medium text-slate-500">
                            {liveLabels.autoSlipPrefix}:{' '}
                            <span className="font-mono-num">
                              {st.allocations[0].slip.slip_no} (
                              {formatDateIN(st.allocations[0].slip.date)})
                            </span>
                          </div>
                        )}
                        {isInvalid && st.errorMsg && (
                          <div className="mt-0.5 px-1 text-[11px] font-semibold text-red-700">
                            {st.errorMsg}
                          </div>
                        )}
                      </td>

                      {/* Col 1: Agency / Buyer */}
                      <td className="px-1.5 py-1.5">
                        <select
                          data-qb-row={idx}
                          data-qb-col={1}
                          value={row.buyer_id}
                          onChange={(e) =>
                            updateRowField(idx, {buyer_id: e.target.value})
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 1)}
                          className={`min-h-[40px] w-full rounded-lg border px-2 text-xs font-semibold focus:outline-none ${
                            isInvalid && !row.buyer_id
                              ? 'border-red-400 bg-white text-red-800'
                              : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534]'
                          }`}
                        >
                          <option value="">{qb.selectBuyerPlaceholder}</option>
                          {selectableBuyers.map((b) => (
                            <option key={b.id} value={b.id}>
                              {b.name}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Live Kisan Open Slips: Pichli Rows + Available */}
                      <td className="px-1.5 py-1.5">
                        <div
                          className={`font-mono-num flex min-h-[40px] flex-col items-end justify-center rounded-lg border px-2 py-0.5 text-right ${
                            st.hasSlip && st.availableBags <= 0
                              ? 'border-red-300 bg-red-100/70 text-red-800'
                              : 'border-slate-200 bg-slate-50 text-slate-700'
                          }`}
                        >
                          <span className="text-xs font-bold">
                            {st.hasSlip ? st.pichliRowsBags : '—'}
                          </span>
                          {st.hasSlip && (
                            <span
                              className={`text-[10px] font-semibold leading-tight ${
                                st.availableBags <= 0 ? 'text-red-700' : 'text-[#166534]'
                              }`}
                            >
                              {liveLabels.availTag}: {st.availableBags}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 2: Old Bags */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          enterKeyHint="next"
                          data-qb-row={idx}
                          data-qb-col={2}
                          value={row.old_bags}
                          placeholder="0"
                          onChange={(e) =>
                            updateRowField(
                              idx,
                              {old_bags: e.target.value},
                              {isBagsEdit: true}
                            )
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 2)}
                          className={`font-mono-num min-h-[42px] min-w-[98px] w-full rounded-lg border px-2.5 text-right text-sm font-semibold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:ring-2 ${
                            isInvalid && (st.exceedsBags || st.totalBags <= 0)
                              ? 'border-red-400 bg-white text-red-800 focus:border-red-600 focus:ring-red-200'
                              : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-[#166534]/20'
                          }`}
                        />
                      </td>

                      {/* Col 3: New Bags */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          enterKeyHint="next"
                          data-qb-row={idx}
                          data-qb-col={3}
                          value={row.new_bags}
                          placeholder="0"
                          onChange={(e) =>
                            updateRowField(
                              idx,
                              {new_bags: e.target.value},
                              {isBagsEdit: true}
                            )
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 3)}
                          className={`font-mono-num min-h-[42px] min-w-[98px] w-full rounded-lg border px-2.5 text-right text-sm font-semibold [appearance:textfield] [&::-webkit-outer-spin-button]:appearance-none [&::-webkit-inner-spin-button]:appearance-none focus:outline-none focus:ring-2 ${
                            isInvalid && (st.exceedsBags || st.totalBags <= 0)
                              ? 'border-red-400 bg-white text-red-800 focus:border-red-600 focus:ring-red-200'
                              : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-[#166534]/20'
                          }`}
                        />
                      </td>

                      {/* Read-only Is Row Total Bags */}
                      <td className="px-1.5 py-1.5">
                        <div
                          className={`font-mono-num flex min-h-[40px] items-center justify-end rounded-lg border px-2 text-xs font-bold ${
                            st.exceedsBags
                              ? 'border-red-400 bg-red-100/70 text-red-800'
                              : 'border-slate-200 bg-slate-50 text-[#166534]'
                          }`}
                          title={formatBagsLabel(st.totalBags, lang)}
                        >
                          {st.hasSlip || st.totalBags > 0 ? st.totalBags : '—'}
                        </div>
                      </td>

                      {/* Live Kisan Open Slips Balance After This Row */}
                      <td className="px-1.5 py-1.5">
                        {!st.hasSlip ? (
                          <div className="font-mono-num flex min-h-[40px] items-center justify-end rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs text-slate-400">
                            —
                          </div>
                        ) : st.balanceAfterRow < 0 || (st.availableBags <= 0 && st.exceedsBags) ? (
                          <div className="font-mono-num flex min-h-[40px] items-center justify-end rounded-lg border border-red-400 bg-red-100 px-2 text-xs font-bold text-red-800">
                            {st.balanceAfterRow}
                          </div>
                        ) : st.balanceAfterRow === 0 ? (
                          <div className="font-mono-num flex min-h-[40px] flex-col items-end justify-center rounded-lg border border-emerald-400 bg-emerald-100 px-2 py-0.5 text-right text-[#166534]">
                            <span className="text-xs font-bold leading-tight">0</span>
                            <span className="text-[10px] font-bold leading-tight">
                              {liveLabels.clearedTag}
                            </span>
                          </div>
                        ) : (
                          <div className="font-mono-num flex min-h-[40px] items-center justify-end rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-900">
                            {st.balanceAfterRow}
                          </div>
                        )}
                      </td>

                      {/* Col 4: Weight Qtl (auto read-only from crop bag kg) */}
                      <td className="px-1.5 py-1.5">
                        <div className="relative">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            enterKeyHint="next"
                            readOnly={st.isAutoWeight}
                            tabIndex={st.isAutoWeight ? -1 : 0}
                            data-qb-row={idx}
                            data-qb-col={4}
                            value={
                              st.isAutoWeight
                                ? st.totalBags > 0
                                  ? st.effectiveWeight.toFixed(2)
                                  : ''
                                : row.weight_qtl
                            }
                            placeholder="0.00"
                            title={
                              st.isAutoWeight && st.bagWeightKg
                                ? `${st.totalBags} × ${st.bagWeightKg} kg / 100`
                                : undefined
                            }
                            onChange={(e) => {
                              if (!st.isAutoWeight) {
                                updateRowField(idx, {weight_qtl: e.target.value});
                              }
                            }}
                            onKeyDown={(e) => handleCellKeyDown(e, idx, 4)}
                            className={`font-mono-num min-h-[40px] w-full rounded-lg border px-2 text-right text-sm font-semibold focus:outline-none ${
                              st.isAutoWeight
                                ? 'border-emerald-200 bg-emerald-50/60 text-[#166534]'
                                : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                            }`}
                          />
                          {st.isAutoWeight && st.hasSlip && st.bagWeightKg && (
                            <span className="mt-0.5 block text-right text-[10px] font-semibold text-[#166534]">
                              {st.bagWeightKg}kg · {qb.autoTag}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Read-only Amount = qtl x topRate */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          value={st.amount > 0 ? formatINR(st.amount) : '—'}
                          className="font-mono-num min-h-[40px] w-full rounded-lg border border-emerald-200 bg-emerald-50/50 px-2 text-right text-sm font-bold text-[#166534]"
                        />
                      </td>

                      {/* Move Up / Down / Delete row */}
                      <td className="px-1 py-1.5 text-center">
                        <div className="inline-flex items-center justify-center gap-0.5">
                          <button
                            type="button"
                            tabIndex={-1}
                            disabled={idx === 0}
                            onClick={() => handleMoveRow(idx, -1)}
                            title={liveLabels.moveUp}
                            className="inline-flex h-8 w-6 items-center justify-center rounded text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            ↑
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            disabled={idx === rows.length - 1}
                            onClick={() => handleMoveRow(idx, 1)}
                            title={liveLabels.moveDown}
                            className="inline-flex h-8 w-6 items-center justify-center rounded text-xs font-bold text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:opacity-30"
                          >
                            ↓
                          </button>
                          <button
                            type="button"
                            tabIndex={-1}
                            onClick={() => handleRemoveRow(idx)}
                            title={t.kisan.deleteLabel}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Bottom Add Row Strip */}
          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5">
            <button
              type="button"
              onClick={handleAddRow}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Plus className="h-3.5 w-3.5 text-[#166534]" />
              <span>{qb.addRow}</span>
            </button>
          </div>
        </section>

        {/* Live Totals Footer Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div>
                <div className="text-xs font-medium text-slate-500">{qb.totalRowsLabel}</div>
                <div className="font-mono-num text-xl font-bold text-slate-900">
                  {summary.validRows}
                  {summary.invalidRows > 0 && (
                    <span className="ml-2 text-xs font-bold text-red-700">
                      ({summary.invalidRows} {qb.invalidRowsWarn})
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{qb.totalBagsCol}</div>
                <div className="font-mono-num text-xl font-bold text-slate-900">
                  {formatBagsLabel(summary.totalBags, lang)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-500">
                  {at.oldShort}: {summary.totalOldBags} · {at.newShort}: {summary.totalNewBags}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{qb.weightCol}</div>
                <div className="font-mono-num text-xl font-bold text-[#166534]">
                  {summary.totalWeight.toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{qb.totalAmountLabel}</div>
                <div className="font-mono-num text-xl font-bold text-[#166534]">
                  {formatINR(summary.totalAmount)}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">
                  {liveLabels.batchSlipsBalanceLabel}
                </div>
                <div
                  className={`font-mono-num text-xl font-bold ${
                    summary.batchSlipCount === 0
                      ? 'text-slate-400'
                      : summary.totalBatchSlipsBalance < 0
                        ? 'text-red-700'
                        : summary.totalBatchSlipsBalance === 0
                          ? 'text-[#166534]'
                          : 'text-slate-900'
                  }`}
                >
                  {summary.batchSlipCount === 0
                    ? '—'
                    : summary.totalBatchSlipsBalance === 0
                      ? `0 · ${liveLabels.clearedTag}`
                      : formatBagsLabel(summary.totalBatchSlipsBalance, lang)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-500">
                  {summary.batchSlipCount} {liveLabels.slipsCountUnit}
                </div>
              </div>

              {/* Crop-wise breakdown */}
              <div className="flex flex-wrap items-center gap-2">
                {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => {
                  const stat = summary.byCrop[c];
                  if (stat.rows === 0) return null;
                  return (
                    <div
                      key={c}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    >
                      <span className="font-bold text-slate-800">{t.crops[c]}: </span>
                      <span className="font-mono-num text-slate-600">
                        {formatBagsLabel(stat.bags, lang)} · {stat.weight.toFixed(2)}{' '}
                        {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} · {formatINR(stat.amount)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleSaveAll}
              disabled={savingAll || loading}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60 whitespace-nowrap"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingAll
                  ? qb.savingAll
                  : editingContext
                    ? `${lang === 'pa' ? 'ਅੱਪਡੇਟ ਸੰਭਾਲੋ' : 'Update Saved'} (${summary.validRows})`
                    : `${qb.saveAll} (${summary.validRows})`}
              </span>
            </button>
          </div>
        </section>

        {/* Saved List Grouped by Date then Agency */}
        {savedDateGroups.length > 0 && (
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 space-y-4">
            <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between border-b border-slate-200 pb-3.5">
              <div>
                <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
                  <FileText className="h-5 w-5 text-[#166534]" />
                  <span>
                    {lang === 'pa'
                      ? 'ਸੰਭਾਲੀਆਂ ਬੋਲੀਆਂ (ਮਿਤੀ ਅਤੇ ਏਜੰਸੀ ਅਨੁਸਾਰ)'
                      : 'Saved Bolis (By Date & Agency)'}
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {lang === 'pa'
                    ? 'ਪੂਰੀ ਸੂਚੀ ਦੇਖਣ ਲਈ ਮਿਤੀ ਤੇ ਕਲਿੱਕ ਕਰੋ। ਦਿਨ ਜਾਂ ਏਜੰਸੀ ਅਨੁਸਾਰ PDF, ਪ੍ਰਿੰਟ, WhatsApp, ਸੰਪਾਦਨ ਜਾਂ ਮਿਟਾਓ।'
                    : 'Click a date to expand full list below. Export Daily Boli Report, Edit all, or Delete all per day or agency.'}
                </p>
              </div>

              {/* Compact Letterhead Inputs for Mandi Name & Market Committee Licence No. */}
              <div className="flex flex-wrap items-end gap-2.5">
                <div className="w-44 sm:w-48">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {lang === 'pa' ? 'ਮੰਡੀ ਦਾ ਨਾਮ (ਲੈਟਰਹੈੱਡ)' : 'Mandi Name (Letterhead)'}
                  </label>
                  <input
                    type="text"
                    value={letterheadMeta.mandiName}
                    placeholder={activeFirm.address || (lang === 'pa' ? 'ਅਨਾਜ ਮੰਡੀ...' : 'Grain Market...')}
                    onChange={(e) => updateLetterheadField({mandiName: e.target.value})}
                    className="min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
                <div className="w-44 sm:w-48">
                  <label className="mb-1 block text-[11px] font-semibold text-slate-600">
                    {lang === 'pa'
                      ? 'ਮਾਰਕੀਟ ਕਮੇਟੀ ਲਾਇਸੈਂਸ ਨੰ.'
                      : 'Market Committee Lic. No.'}
                  </label>
                  <input
                    type="text"
                    value={letterheadMeta.mcLicenseNo}
                    placeholder={activeFirm.license_no || 'MC Lic. No.'}
                    onChange={(e) => updateLetterheadField({mcLicenseNo: e.target.value})}
                    className="font-mono-num min-h-[38px] w-full rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-4">
              {savedDateGroups.map((dayGrp) => {
                const isExpanded = expandedDates.has(dayGrp.date);
                const dayBusyPrefix = `${dayGrp.date}_all_`;

                return (
                  <div
                    key={dayGrp.date}
                    className="overflow-hidden rounded-xl border border-slate-200 bg-white"
                  >
                    {/* Clickable Day Header Row */}
                    <div
                      role="button"
                      tabIndex={0}
                      onClick={() => toggleDateExpanded(dayGrp.date)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          toggleDateExpanded(dayGrp.date);
                        }
                      }}
                      className="flex cursor-pointer flex-col gap-3 bg-slate-50/90 px-4 py-3 transition-colors hover:bg-emerald-50/40 xl:flex-row xl:items-center xl:justify-between"
                    >
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700">
                          {isExpanded ? (
                            <ChevronDown className="h-4 w-4 text-[#166534]" />
                          ) : (
                            <ChevronRight className="h-4 w-4" />
                          )}
                        </span>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-num text-sm font-bold text-slate-900">
                              {formatDateIN(dayGrp.date)}
                            </span>
                            <span className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                              {dayGrp.agencies.length}{' '}
                              {lang === 'pa' ? 'ਏਜੰਸੀਆਂ' : dayGrp.agencies.length === 1 ? 'agency' : 'agencies'}
                            </span>
                            <span className="rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-[#166534]">
                              {dayGrp.entries} {lang === 'pa' ? 'ਐਂਟਰੀਆਂ' : 'entries'}
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:ml-2">
                          <span>
                            <span className="text-slate-500">{qb.totalBagsCol}: </span>
                            <strong className="font-mono-num text-slate-900">
                              {formatBagsLabel(dayGrp.totalBags, lang)}
                            </strong>
                          </span>
                          <span>
                            <span className="text-slate-500">{qb.weightCol}: </span>
                            <strong className="font-mono-num text-slate-900">
                              {dayGrp.totalQtl.toFixed(2)}
                            </strong>
                          </span>
                          <span>
                            <span className="text-slate-500">{qb.totalAmountLabel}: </span>
                            <strong className="font-mono-num text-[#166534]">
                              {formatINR(dayGrp.totalAmount)}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Day-level Actions */}
                      <div
                        className="flex flex-wrap items-center gap-1.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={busyReportKey !== null}
                          onClick={() => handleReportAction('pdf', dayGrp.date, dayGrp.items)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-50"
                        >
                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                          <span>
                            {busyReportKey === `${dayBusyPrefix}pdf`
                              ? t.pdfShare.generatingPdf
                              : qb.pdfSlip}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReportAction('print', dayGrp.date, dayGrp.items)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                        >
                          <Printer className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{qb.printSlip}</span>
                        </button>
                        <button
                          type="button"
                          disabled={busyReportKey !== null}
                          onClick={() => handleReportAction('share', dayGrp.date, dayGrp.items)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-[#166534] px-2.5 text-xs font-semibold text-white hover:bg-[#14532d] disabled:opacity-50"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>
                            {busyReportKey === `${dayBusyPrefix}share`
                              ? t.pdfShare.generatingPdf
                              : qb.whatsappSlip}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEditAllGroup(dayGrp.date, dayGrp.items)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{lang === 'pa' ? 'ਸਭ ਸੋਧੋ' : 'Edit all'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRequestDeleteGroup(dayGrp.date, dayGrp.items)}
                          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{lang === 'pa' ? 'ਸਭ ਮਿਟਾਓ' : 'Delete all'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Agency-wise Summary Rows (Grouped by Date then Agency) */}
                    <div className="overflow-x-auto border-t border-slate-200">
                      <table className="w-full min-w-[780px] border-collapse text-left text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-white text-[11px] font-bold text-slate-500">
                            <th className="px-3 py-2">{qb.dateLabel}</th>
                            <th className="px-3 py-2">{qb.buyerCol}</th>
                            <th className="px-3 py-2 text-right">
                              {lang === 'pa' ? 'ਐਂਟਰੀਆਂ' : 'Entries'}
                            </th>
                            <th className="px-3 py-2 text-right">{qb.totalBagsCol}</th>
                            <th className="px-3 py-2 text-right">{qb.weightCol}</th>
                            <th className="px-3 py-2 text-right">{qb.amountCol}</th>
                            <th className="px-3 py-2 text-right">
                              {lang === 'pa' ? 'ਕਾਰਵਾਈ' : 'Actions'}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {dayGrp.agencies.map((ag) => {
                            const agBusyPrefix = `${dayGrp.date}_${ag.buyerId}_`;
                            return (
                              <tr key={ag.buyerId} className="hover:bg-slate-50/70">
                                <td
                                  onClick={() => toggleDateExpanded(dayGrp.date)}
                                  className="font-mono-num cursor-pointer px-3 py-2 font-semibold text-slate-700 hover:text-[#166534]"
                                >
                                  {formatDateIN(dayGrp.date)}
                                </td>
                                <td className="px-3 py-2 font-bold text-slate-900">
                                  {ag.buyerName}
                                </td>
                                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-800">
                                  {ag.entries}
                                </td>
                                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                                  {ag.totalBags}{' '}
                                  <span className="text-[10px] font-normal text-slate-500">
                                    ({at.oldShort}:{ag.oldBags} · {at.newShort}:{ag.newBags})
                                  </span>
                                </td>
                                <td className="font-mono-num px-3 py-2 text-right font-semibold text-slate-900">
                                  {ag.totalQtl.toFixed(2)}
                                </td>
                                <td className="font-mono-num px-3 py-2 text-right font-bold text-[#166534]">
                                  {formatINR(ag.totalAmount)}
                                </td>
                                <td className="px-3 py-2 text-right">
                                  <div className="inline-flex flex-wrap items-center justify-end gap-1">
                                    <button
                                      type="button"
                                      disabled={busyReportKey !== null}
                                      onClick={() =>
                                        handleReportAction(
                                          'pdf',
                                          dayGrp.date,
                                          ag.items,
                                          ag.buyerId
                                        )
                                      }
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                    >
                                      <Download className="h-3 w-3 text-[#166534]" />
                                      <span>
                                        {busyReportKey === `${agBusyPrefix}pdf`
                                          ? '...'
                                          : qb.pdfSlip}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleReportAction(
                                          'print',
                                          dayGrp.date,
                                          ag.items,
                                          ag.buyerId
                                        )
                                      }
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded border border-slate-300 bg-white px-2 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                                    >
                                      <Printer className="h-3 w-3 text-[#166534]" />
                                      <span>{qb.printSlip}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busyReportKey !== null}
                                      onClick={() =>
                                        handleReportAction(
                                          'share',
                                          dayGrp.date,
                                          ag.items,
                                          ag.buyerId
                                        )
                                      }
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded bg-[#166534] px-2 text-[11px] font-semibold text-white hover:bg-[#14532d] disabled:opacity-50"
                                    >
                                      <MessageCircle className="h-3 w-3" />
                                      <span>
                                        {busyReportKey === `${agBusyPrefix}share`
                                          ? '...'
                                          : 'WA'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleEditAllGroup(dayGrp.date, ag.items, ag.buyerId)
                                      }
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                                    >
                                      <Edit3 className="h-3 w-3" />
                                      <span>{lang === 'pa' ? 'ਸੋਧੋ' : 'Edit all'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleRequestDeleteGroup(
                                          dayGrp.date,
                                          ag.items,
                                          ag.buyerId
                                        )
                                      }
                                      className="inline-flex min-h-[30px] items-center gap-1 rounded border border-red-200 bg-red-50 px-2 text-[11px] font-semibold text-red-700 hover:bg-red-100"
                                    >
                                      <Trash2 className="h-3 w-3" />
                                      <span>{lang === 'pa' ? 'ਮਿਟਾਓ' : 'Delete all'}</span>
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Expanded Full List for That Day */}
                    {isExpanded && (
                      <div className="border-t border-emerald-200 bg-emerald-50/20 p-3 sm:p-4">
                        <div className="mb-2 flex items-center justify-between">
                          <span className="text-xs font-bold text-[#166534]">
                            {lang === 'pa'
                              ? `${formatDateIN(dayGrp.date)} ਦੀ ਪੂਰੀ ਬੋਲੀ ਸੂਚੀ (${dayGrp.entries})`
                              : `Full Boli List — ${formatDateIN(dayGrp.date)} (${dayGrp.entries})`}
                          </span>
                          <button
                            type="button"
                            onClick={() => triggerPrintSlips(dayGrp.items)}
                            className="inline-flex min-h-[30px] items-center gap-1 rounded border border-slate-300 bg-white px-2.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            <Printer className="h-3 w-3 text-[#166534]" />
                            <span>{qb.printAllSlips}</span>
                          </button>
                        </div>

                        <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                          <table className="w-full min-w-[920px] border-collapse text-left text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold text-slate-600">
                                <th className="px-2.5 py-2 text-center">#</th>
                                <th className="px-2.5 py-2">{bt.jformNo}</th>
                                <th className="px-2.5 py-2">{qb.kisanCol}</th>
                                <th className="px-2.5 py-2">{bt.party}</th>
                                <th className="px-2.5 py-2">{qb.buyerCol}</th>
                                <th className="px-2.5 py-2">{bt.crop}</th>
                                <th className="px-2.5 py-2 text-right">{qb.oldBagsCol}</th>
                                <th className="px-2.5 py-2 text-right">{qb.newBagsCol}</th>
                                <th className="px-2.5 py-2 text-right">{qb.totalBagsCol}</th>
                                <th className="px-2.5 py-2 text-right">{qb.weightCol}</th>
                                <th className="px-2.5 py-2 text-right">{bt.ratePerQtl}</th>
                                <th className="px-2.5 py-2 text-right">{qb.amountCol}</th>
                                <th className="px-2.5 py-2 text-right">
                                  {lang === 'pa' ? 'ਪਰਚੀ' : 'Slip'}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {dayGrp.items.map((item, idx) => {
                                const {mainKisan, partyKisan} = resolvePartyAndMain(
                                  kisanMap,
                                  item.boli.kisan_id,
                                  item.boli.party_kisan_id
                                );
                                const buyer = buyerMap.get(item.boli.buyer_id);
                                const split = getBoliBagsSplit(item.boli);
                                const linked = Boolean(partyKisan && isLinkedParty(partyKisan));
                                const relLabel = getRelationLabel(
                                  linked ? partyKisan?.relation || 'other' : 'self',
                                  lang
                                );
                                const partyDisp = partyKisan
                                  ? `${partyKisan.name} (${relLabel})`
                                  : mainKisan
                                    ? `${mainKisan.name} (${relLabel})`
                                    : '—';

                                return (
                                  <tr key={item.boli.id} className="hover:bg-slate-50/70">
                                    <td className="font-mono-num px-2.5 py-2 text-center text-slate-500">
                                      {idx + 1}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 font-bold text-[#166534]">
                                      {item.jform.jform_no}
                                    </td>
                                    <td className="px-2.5 py-2 font-semibold text-slate-900">
                                      {mainKisan ? `${mainKisan.code} · ${mainKisan.name}` : '—'}
                                    </td>
                                    <td className="px-2.5 py-2 text-slate-700">{partyDisp}</td>
                                    <td className="px-2.5 py-2 font-semibold text-slate-800">
                                      {buyer?.name || '—'}
                                    </td>
                                    <td className="px-2.5 py-2 text-slate-700">
                                      {t.crops[item.boli.crop_code]}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right">
                                      {split.oldBags}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right">
                                      {split.newBags}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right font-bold">
                                      {split.totalBags}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right">
                                      {Number(item.boli.weight_qtl).toFixed(2)}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right">
                                      {formatINR(item.boli.rate_per_qtl)}
                                    </td>
                                    <td className="font-mono-num px-2.5 py-2 text-right font-bold text-[#166534]">
                                      {formatINR(item.boli.total_amount)}
                                    </td>
                                    <td className="px-2.5 py-2 text-right">
                                      <div className="inline-flex items-center gap-1">
                                        <button
                                          type="button"
                                          onClick={() => triggerPrintSlips([item])}
                                          title={qb.printSlip}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                                        >
                                          <Printer className="h-3.5 w-3.5 text-[#166534]" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busySlipId !== null}
                                          onClick={() =>
                                            handleSlipPdfOrShare(item, 'download')
                                          }
                                          title={qb.pdfSlip}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                                        >
                                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                                        </button>
                                        <button
                                          type="button"
                                          disabled={busySlipId !== null}
                                          onClick={() => handleSlipPdfOrShare(item, 'share')}
                                          title={qb.whatsappSlip}
                                          className="inline-flex h-7 w-7 items-center justify-center rounded bg-[#166534] text-white hover:bg-[#14532d] disabled:opacity-50"
                                        >
                                          <MessageCircle className="h-3.5 w-3.5" />
                                        </button>
                                      </div>
                                    </td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Delete All Confirmation Modal */}
      {deleteConfirm && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <h3 className="text-lg font-bold text-slate-900">
              {lang === 'pa' ? 'ਬੋਲੀਆਂ ਮਿਟਾਉਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰੋ' : 'Confirm Delete Bolis'}
            </h3>
            <p className="mt-2 text-sm text-slate-600">
              {lang === 'pa'
                ? `ਕੀ ਤੁਸੀਂ ${formatDateIN(deleteConfirm.date)}${deleteConfirm.buyerName ? ` (${deleteConfirm.buyerName})` : ''} ਦੀਆਂ ਸਾਰੀਆਂ ${deleteConfirm.items.length} ਬੋਲੀਆਂ ਅਤੇ ਜੇ-ਫਾਰਮ ਸਾਫਟ-ਡਿਲੀਟ ਕਰਨਾ ਚਾਹੁੰਦੇ ਹੋ? ਆਮਦ ਅਤੇ ਕਿਸਾਨ ਬਕਾਏ ਆਪਣੇ ਆਪ ਦੁਬਾਰਾ ਗਿਣੇ ਜਾਣਗੇ।`
                : `Soft-delete all ${deleteConfirm.items.length} Boli & J-Form entries for ${formatDateIN(deleteConfirm.date)}${deleteConfirm.buyerName ? ` (${deleteConfirm.buyerName})` : ''}? Slip & Kisan balances will recalculate automatically.`}
            </p>
            <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
              <div className="flex justify-between">
                <span>{qb.totalBagsCol}:</span>
                <strong className="font-mono-num">
                  {formatBagsLabel(deleteConfirm.totalBags, lang)}
                </strong>
              </div>
              <div className="mt-1 flex justify-between">
                <span>{qb.weightCol}:</span>
                <strong className="font-mono-num">{deleteConfirm.totalQtl.toFixed(2)} Qtl</strong>
              </div>
              <div className="mt-1 flex justify-between">
                <span>{qb.totalAmountLabel}:</span>
                <strong className="font-mono-num text-[#166534]">
                  {formatINR(deleteConfirm.totalAmount)}
                </strong>
              </div>
            </div>
            <div className="mt-5 flex justify-end gap-2.5">
              <button
                type="button"
                disabled={deletingBatch}
                onClick={() => setDeleteConfirm(null)}
                className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={deletingBatch}
                onClick={handleConfirmDeleteGroup}
                className="min-h-[42px] rounded-xl bg-red-600 px-4 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60"
              >
                {deletingBatch
                  ? lang === 'pa'
                    ? 'ਮਿਟਾਇਆ ਜਾ ਰਿਹਾ...'
                    : 'Deleting...'
                  : lang === 'pa'
                    ? 'ਹਾਂ, ਸਭ ਮਿਟਾਓ'
                    : 'Yes, Delete All'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Kisan Type-Ahead Dropdown */}
      {dropdownRowIdx !== null && dropdownRect && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            left: dropdownRect.left,
            width: Math.max(300, dropdownRect.width),
            ...(dropdownRect.openUp
              ? {bottom: window.innerHeight - dropdownRect.top}
              : {top: dropdownRect.top}),
          }}
          className="no-print z-50 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filteredDropdownKisans.length === 0 ? (
              <div className="px-3 py-3 text-center text-xs text-slate-500">
                {qb.noMatchText}
              </div>
            ) : (
              filteredDropdownKisans.map((k, optIdx) => {
                const mainId = resolveMainKisanId(k.id, kisanMap);
                const mainK = kisanMap.get(mainId);
                const linkedFlag = isLinkedParty(k);
                const kSlips = pendingSlipsByKisan.get(mainId) || [];
                const slipCount = kSlips.length;
                const openTotalBags = kSlips.reduce((s, p) => s + p.balanceBags, 0);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectKisanForRow(dropdownRowIdx, k, true);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                      optIdx === dropdownHighlight
                        ? 'bg-emerald-50 text-[#166534]'
                        : 'hover:bg-slate-50 text-slate-800'
                    }`}
                  >
                    <KisanAvatar
                      name={k.name}
                      photoUrl={photoMap.get(k.id) || photoMap.get(mainId)}
                      size="xs"
                      enlargeOnTap={false}
                      lang={lang}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-slate-900">
                        {!linkedFlag && k.code && (
                          <span className="font-mono-num mr-1.5 font-bold text-[#166534]">
                            {k.code}
                          </span>
                        )}
                        {linkedFlag ? formatPartyLabel(k, mainK, lang) : k.name}
                      </div>
                      <div className="truncate text-[11px] text-slate-500">
                        {[
                          k.village || mainK?.village,
                          k.mobile || mainK?.mobile,
                          slipCount > 0
                            ? `${slipCount} ${qb.pendingSlipsCount} · ${formatBagsLabel(openTotalBags, lang)}`
                            : qb.noSlipsHint,
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* A4 Print Sheet (Daily Boli Report Letterhead OR Individual Slips) */}
      <div className="print-sheet hidden text-slate-900 print:block">
        {printReport ? (
          <div className="py-1 text-[11px] text-slate-900">
            <div className="border-b-2 border-[#166534] pb-3 mb-3">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-start gap-3 min-w-0 flex-1">
                  {activeFirm.logo_url ? (
                    <img
                      src={activeFirm.logo_url}
                      alt={activeFirm.name}
                      className="h-14 w-14 shrink-0 rounded-lg border border-slate-300 object-contain"
                    />
                  ) : null}
                  <div className="min-w-0">
                    <div className="text-xl font-extrabold text-[#166534] leading-tight">
                      {activeFirm.name}
                    </div>
                    {activeFirm.address ? (
                      <div className="mt-0.5 text-[11px] text-slate-700">
                        {activeFirm.address}
                      </div>
                    ) : null}
                    <div className="mt-0.5 text-[10px] text-slate-600">
                      {[
                        activeFirm.mobile
                          ? `${lang === 'pa' ? 'ਮੋਬਾਈਲ' : 'Mobile'}: ${activeFirm.mobile}`
                          : '',
                        activeFirm.license_no
                          ? `${lang === 'pa' ? 'ਫਰਮ ਲਾਇਸੈਂਸ ਨੰ.' : 'Licence No.'}: ${activeFirm.license_no}`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </div>
                    <div className="mt-0.5 text-[10px] text-slate-800">
                      <strong>{lang === 'pa' ? 'ਮੰਡੀ' : 'Mandi'}:</strong>{' '}
                      {(printReport.mandiName || '').trim() || activeFirm.address || '—'}
                      {' · '}
                      <strong>
                        {lang === 'pa'
                          ? 'ਮਾਰਕੀਟ ਕਮੇਟੀ ਲਾਇਸੈਂਸ ਨੰ.'
                          : 'Market Committee Lic. No.'}
                        :
                      </strong>{' '}
                      {(printReport.mcLicenseNo || '').trim() || activeFirm.license_no || '—'}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="text-sm font-extrabold text-slate-900">
                    {lang === 'pa'
                      ? 'ਰੋਜ਼ਾਨਾ ਬੋਲੀ ਰਿਪੋਰਟ (Daily Boli Report)'
                      : 'Daily Boli Report'}
                  </div>
                  <div className="font-mono-num mt-0.5 text-xs font-bold text-[#166534]">
                    {lang === 'pa' ? 'ਮਿਤੀ' : 'Date'}: {formatDateIN(printReport.date)}
                  </div>
                  {printReport.cropLabel ? (
                    <div className="mt-0.5 text-[10px] font-semibold text-slate-600">
                      {t.cropSelector.headingCropPrefix}: {printReport.cropLabel}
                    </div>
                  ) : null}
                </div>
              </div>

              <div className="mt-2.5 rounded border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-bold text-slate-900">
                {lang === 'pa'
                  ? `ਸੇਵਾ ਵਿਖੇ: ${printReport.toTarget} / ਮਾਰਕੀਟ ਕਮੇਟੀ`
                  : `To: ${printReport.toTarget} / Market Committee`}
              </div>
            </div>

            <table className="w-full border-collapse border border-slate-400 text-[10px]">
              <thead>
                <tr className="bg-slate-200 font-bold text-slate-900">
                  <th className="border border-slate-400 px-1.5 py-1.5 text-center w-8">
                    {lang === 'pa' ? 'ਲੜੀ' : 'Sr'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-left w-16">
                    {lang === 'pa' ? 'ਜੇ-ਫਾਰਮ ਨੰ.' : 'J-Form No'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-left">
                    {lang === 'pa' ? 'ਕਿਸਾਨ' : 'Kisan'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-left">
                    {lang === 'pa' ? 'ਪਾਰਟੀ (ਰਿਸ਼ਤਾ)' : 'Party (Relation)'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-11">
                    {lang === 'pa' ? 'ਪੁਰਾਣੀਆਂ' : 'Old'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-11">
                    {lang === 'pa' ? 'ਨਵੀਆਂ' : 'New'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-14">
                    {lang === 'pa' ? 'ਕੁੱਲ ਬੋਰੀਆਂ' : 'Total Bags'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-14">
                    {lang === 'pa' ? 'ਕੁਇੰਟਲ' : 'Qtl'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-16">
                    {lang === 'pa' ? 'ਰੇਟ' : 'Rate'}
                  </th>
                  <th className="border border-slate-400 px-1.5 py-1.5 text-right w-20">
                    {lang === 'pa' ? 'ਰਕਮ' : 'Amount'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {(() => {
                  let sr = 0;
                  return printReport.groups.map((grp) => (
                    <React.Fragment key={grp.buyerId}>
                      <tr className="bg-slate-100 font-bold text-slate-900">
                        <td colSpan={10} className="border border-slate-300 px-2 py-1 text-[10.5px]">
                          {lang === 'pa' ? 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ' : 'Agency / Buyer'}: {grp.buyerName} (
                          {grp.entries.length})
                        </td>
                      </tr>
                      {grp.entries.map((row, rowIdx) => {
                        sr += 1;
                        return (
                          <tr key={`${grp.buyerId}_${rowIdx}`}>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-center">
                              {sr}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 font-bold text-[#166534]">
                              {row.jformNo}
                            </td>
                            <td className="border border-slate-300 px-1.5 py-1 font-semibold">
                              {row.kisanDisplay}
                            </td>
                            <td className="border border-slate-300 px-1.5 py-1">
                              {row.partyRelationDisplay}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                              {row.oldBags}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                              {row.newBags}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right font-bold">
                              {row.totalBags}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                              {row.weightQtl.toFixed(2)}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                              {formatINR(row.ratePerQtl)}
                            </td>
                            <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right font-bold">
                              {formatINR(row.amount)}
                            </td>
                          </tr>
                        );
                      })}
                      <tr className="bg-slate-50 font-bold">
                        <td
                          colSpan={4}
                          className="border border-slate-300 px-2 py-1 text-right text-slate-700"
                        >
                          {lang === 'pa'
                            ? `ਉਪ-ਕੁੱਲ — ${grp.buyerName}`
                            : `Subtotal — ${grp.buyerName}`}{' '}
                          ({grp.entries.length})
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {grp.oldBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {grp.newBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right text-[#166534]">
                          {grp.totalBags}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right">
                          {grp.weightQtl.toFixed(2)}
                        </td>
                        <td className="border border-slate-300 px-1.5 py-1 text-right">—</td>
                        <td className="font-mono-num border border-slate-300 px-1.5 py-1 text-right text-[#166534]">
                          {formatINR(grp.amount)}
                        </td>
                      </tr>
                    </React.Fragment>
                  ));
                })()}
              </tbody>
              <tfoot>
                <tr className="bg-emerald-100 font-extrabold text-[10.5px]">
                  <td
                    colSpan={4}
                    className="border border-slate-400 px-2 py-1.5 text-right text-[#166534]"
                  >
                    {lang === 'pa' ? 'ਕੁੱਲ ਜੋੜ (Totals)' : 'Totals'} (
                    {printReport.totals.entries})
                  </td>
                  <td className="font-mono-num border border-slate-400 px-1.5 py-1.5 text-right">
                    {printReport.totals.oldBags}
                  </td>
                  <td className="font-mono-num border border-slate-400 px-1.5 py-1.5 text-right">
                    {printReport.totals.newBags}
                  </td>
                  <td className="font-mono-num border border-slate-400 px-1.5 py-1.5 text-right text-[#166534]">
                    {printReport.totals.totalBags}
                  </td>
                  <td className="font-mono-num border border-slate-400 px-1.5 py-1.5 text-right text-[#166534]">
                    {printReport.totals.weightQtl.toFixed(2)}
                  </td>
                  <td className="border border-slate-400 px-1.5 py-1.5 text-right">—</td>
                  <td className="font-mono-num border border-slate-400 px-1.5 py-1.5 text-right text-[#166534]">
                    {formatINR(printReport.totals.amount)}
                  </td>
                </tr>
              </tfoot>
            </table>

            <div className="mt-10 flex justify-between px-4 text-xs font-bold text-slate-700 break-inside-avoid">
              <div className="w-52 border-t border-slate-500 pt-1.5 text-center">
                <div>{lang === 'pa' ? 'ਫਰਮ ਦੇ ਦਸਤਖਤ' : 'Signature for Firm'}</div>
                <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                  {activeFirm.name}
                </div>
              </div>
              <div className="w-52 border-t border-slate-500 pt-1.5 text-center">
                <div>{lang === 'pa' ? 'ਪ੍ਰਾਪਤਕਰਤਾ ਦੇ ਦਸਤਖਤ' : "Receiver's Signature"}</div>
                <div className="mt-0.5 text-[10px] font-medium text-slate-500">
                  {printReport.toTarget}
                </div>
              </div>
            </div>

            <div className="mt-5 flex justify-between border-t border-slate-300 pt-2 text-[10px] text-slate-500">
              <span>
                {activeFirm.name}
                {activeFirm.mobile ? ` · ${activeFirm.mobile}` : ''}
              </span>
              <span>
                {t.pdfShare.generatedOn}: {formatDateIN(new Date())}
              </span>
            </div>
          </div>
        ) : (
          printSlips.map((item, idx) => {
            const {mainKisan, partyKisan} = resolvePartyAndMain(
              kisanMap,
              item.boli.kisan_id,
              item.boli.party_kisan_id
            );
            const buyer = buyerMap.get(item.boli.buyer_id);
            const oldB = item.boli.old_bags ?? 0;
            const newB = item.boli.new_bags ?? item.boli.bags;
            const firmMeta = [
              activeFirm.address,
              activeFirm.mobile ? `M: ${activeFirm.mobile}` : '',
              activeFirm.license_no ? `Lic: ${activeFirm.license_no}` : '',
            ]
              .filter(Boolean)
              .join(' · ');
            const photoUrl = settings?.show_kisan_photo_on_slips
              ? photoMap.get(partyKisan?.id || '') || photoMap.get(mainKisan?.id || '')
              : undefined;

            return (
              <div
                key={item.boli.id}
                style={
                  idx < printSlips.length - 1
                    ? {breakAfter: 'page', pageBreakAfter: 'always'}
                    : undefined
                }
                className="py-2 text-xs text-slate-900"
              >
                <div className="flex items-start justify-between border-b-2 border-[#166534] pb-3">
                  <div className="flex items-center gap-3">
                    {activeFirm.logo_url ? (
                      <img
                        src={activeFirm.logo_url}
                        alt={activeFirm.name}
                        className="h-12 w-12 rounded-lg border border-slate-300 object-contain"
                      />
                    ) : null}
                    <div>
                      <div className="text-lg font-bold text-[#166534]">{activeFirm.name}</div>
                      {firmMeta ? (
                        <div className="mt-0.5 text-[11px] text-slate-600">{firmMeta}</div>
                      ) : null}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-bold text-slate-900">
                      {t.pdfShare.boliSlipTitle}
                    </div>
                    <div className="font-mono-num mt-0.5 font-bold text-[#166534]">
                      {bt.jformNo}: {item.jform.jform_no}
                    </div>
                    <div className="font-mono-num mt-0.5 text-slate-600">
                      {bt.date}: {formatDateIN(item.boli.date)}
                    </div>
                    <div className="mt-0.5 font-bold text-[#166534]">
                      {t.cropSelector.headingCropPrefix}: {t.crops[item.boli.crop_code]}
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5">
                  {photoUrl && (
                    <img
                      src={photoUrl}
                      alt={partyKisan?.name || mainKisan?.name || ''}
                      className="h-12 w-12 shrink-0 rounded-full border border-slate-300 object-cover"
                    />
                  )}
                  <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
                    <div>
                      <span className="text-slate-500">{bt.party}: </span>
                      <strong>{formatPartyLabel(partyKisan, mainKisan, lang)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.kisan.name}: </span>
                      <strong>
                        {mainKisan ? `${mainKisan.code} · ${mainKisan.name}` : '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.kisan.village}: </span>
                      <strong>{partyKisan?.village || mainKisan?.village || '—'}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.kisan.mobile}: </span>
                      <strong className="font-mono-num">
                        {partyKisan?.mobile || mainKisan?.mobile || '—'}
                      </strong>
                    </div>
                    <div>
                      <span className="text-slate-500">{t.kisan.aadhaarLabelShort}: </span>
                      <strong className="font-mono-num">
                        {formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no) || '—'}
                      </strong>
                    </div>
                  </div>
                </div>

                <table className="mt-3.5 w-full border-collapse border border-slate-300 text-xs">
                  <tbody>
                    <tr>
                      <td className="w-2/5 border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.aamadSlip}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                        {item.slipNo}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.buyer}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-bold">
                        {buyer?.name || '—'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.crop}
                      </td>
                      <td className="border border-slate-300 px-3 py-2 font-semibold">
                        {t.crops[item.boli.crop_code]}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {qb.totalBagsCol}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                        {formatBagsLabel(item.boli.bags, lang)} ({at.oldShort}: {oldB} ·{' '}
                        {at.newShort}: {newB})
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.weightQtl}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                        {Number(item.boli.weight_qtl).toFixed(2)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.ratePerQtl}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                        {formatINR(item.boli.rate_per_qtl)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.totalAmount}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2 font-bold">
                        {formatINR(item.boli.total_amount)}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                        {bt.commission}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2">
                        - {formatINR(item.boli.commission_amount)}
                      </td>
                    </tr>
                    <tr className="bg-emerald-50">
                      <td className="border border-slate-300 px-3 py-2.5 font-bold text-[#166534]">
                        {bt.netForKisan}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-3 py-2.5 text-sm font-bold text-[#166534]">
                        {formatINR(item.boli.net_for_kisan)}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="mt-8 flex justify-between px-4 text-[11px] font-semibold text-slate-700">
                  <div className="w-44 border-t border-slate-400 pt-1.5 text-center">
                    {t.hisaab.arhtiyaSign}
                  </div>
                  <div className="w-44 border-t border-slate-400 pt-1.5 text-center">
                    {t.hisaab.kisanSign}
                  </div>
                </div>

                <div className="mt-5 flex justify-between border-t border-slate-300 pt-2 text-[10px] text-slate-500">
                  <span>
                    {activeFirm.name}
                    {activeFirm.mobile ? ` · ${activeFirm.mobile}` : ''}
                  </span>
                  <span>
                    {t.pdfShare.generatedOn}: {formatDateIN(new Date())}
                  </span>
                </div>
              </div>
            );
          })
        )}
      </div>
    </>
  );
};
