import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
  X,
  Zap,
} from 'lucide-react';
import {createLabourWorkForAamad, getDefaultLabourGroup} from '../lib/aamadLabour';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {
  computeWeightQtlFromBags,
  formatBagsLabel,
  getAamadBags,
  getCropBagWeightKg,
} from '../lib/bagUtils';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {getMainKisans} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildAamadSlipHtml} from '../lib/slipHtml';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import type {
  Aamad,
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  Kisan,
  LabourGroup,
  Lang,
} from '../types/mandi';

interface QuickAamadViewProps {
  lang: Lang;
  activeFirm: Firm;
  cropSettings: FirmCropSetting[];
  settings?: FirmSettings | null;
}

interface GridRow {
  rowKey: string;
  kisan_id: string;
  kisan_query: string;
  crop_code: CropCode;
  old_bags: string;
  new_bags: string;
  weight_qtl: string;
  rate_per_qtl: string;
  rateTouched?: boolean;
  quality_note: string;
}

interface QuickAamadDraft {
  date: string;
  lastCrop: CropCode;
  rows: GridRow[];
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
  return `qr_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function createEmptyRow(defaultCrop: CropCode, defaultRate = ''): GridRow {
  return {
    rowKey: makeRowKey(),
    kisan_id: '',
    kisan_query: '',
    crop_code: defaultCrop,
    old_bags: '',
    new_bags: '',
    weight_qtl: '',
    rate_per_qtl: defaultRate,
    rateTouched: false,
    quality_note: '',
  };
}

function createEmptyRows(count: number, defaultCrop: CropCode, defaultRate = ''): GridRow[] {
  return Array.from({length: count}, () => createEmptyRow(defaultCrop, defaultRate));
}

function getNextSlipNumberValue(allRows: Aamad[]): number {
  let maxNum = 0;
  for (const r of allRows) {
    const match = /^A(\d+)$/i.exec(r.slip_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return maxNum + 1;
}

function getNextKisanCode(allKisans: Kisan[]): string {
  let maxNum = 0;
  for (const k of allKisans) {
    const match = /^K(\d+)$/i.exec(k.code || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `K${String(maxNum + 1).padStart(3, '0')}`;
}

function isRowEmpty(row: GridRow): boolean {
  return (
    !row.kisan_id &&
    !row.kisan_query.trim() &&
    !row.old_bags.trim() &&
    !row.new_bags.trim() &&
    !row.weight_qtl.trim() &&
    !(row.rateTouched && row.rate_per_qtl.trim()) &&
    !row.quality_note.trim()
  );
}

function getRowMetrics(
  row: GridRow,
  cropSettings: FirmCropSetting[],
  singleCrop: CropCode | null
) {
  const effectiveCrop = singleCrop ?? row.crop_code;
  const oldBags = Math.max(0, Math.round(Number(row.old_bags) || 0));
  const newBags = Math.max(0, Math.round(Number(row.new_bags) || 0));
  const totalBags = Number(oldBags) + Number(newBags);
  const bagWeightKg = getCropBagWeightKg(cropSettings, effectiveCrop);
  const isAutoWeight = bagWeightKg !== null && bagWeightKg > 0;
  const effectiveWeight = isAutoWeight
    ? computeWeightQtlFromBags(totalBags, bagWeightKg)
    : Math.max(0, Number(row.weight_qtl) || 0);
  const ratePerQtl = Math.max(0, Number(row.rate_per_qtl) || 0);
  const amount = round2(effectiveWeight * ratePerQtl);
  return {
    effectiveCrop,
    oldBags,
    newBags,
    totalBags,
    bagWeightKg,
    isAutoWeight,
    effectiveWeight,
    ratePerQtl,
    amount,
  };
}

function validateRow(
  row: GridRow,
  qt: {missingKisanErr: string; missingQtyErr: string},
  cropSettings: FirmCropSetting[],
  singleCrop: CropCode | null
): {empty: boolean; valid: boolean; errorMsg: string | null} {
  if (isRowEmpty(row)) {
    return {empty: true, valid: false, errorMsg: null};
  }
  if (!row.kisan_id) {
    return {empty: false, valid: false, errorMsg: qt.missingKisanErr};
  }
  const oldRaw = Number(row.old_bags) || 0;
  const newRaw = Number(row.new_bags) || 0;
  const rateRaw = Number(row.rate_per_qtl) || 0;
  const {totalBags, effectiveWeight, isAutoWeight} = getRowMetrics(
    row,
    cropSettings,
    singleCrop
  );
  const weightRaw = isAutoWeight ? effectiveWeight : Number(row.weight_qtl) || 0;
  if (
    oldRaw < 0 ||
    newRaw < 0 ||
    weightRaw < 0 ||
    rateRaw < 0 ||
    (totalBags <= 0 && effectiveWeight <= 0)
  ) {
    return {empty: false, valid: false, errorMsg: qt.missingQtyErr};
  }
  return {empty: false, valid: true, errorMsg: null};
}

export const QuickAamadView: React.FC<QuickAamadViewProps> = ({
  lang,
  activeFirm,
  cropSettings,
  settings,
}) => {
  const t = TEXT[lang];
  const at = t.aamad;
  const qt = t.quickAamad;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const availableCrops = useMemo<CropCode[]>(() => {
    const active = cropSettings.filter((c) => c.is_active).map((c) => c.crop_code);
    return active.length > 0 ? active : ['kanak', 'jhona', 'makki'];
  }, [cropSettings]);

  const seasonKey = settings?.season_year || '2026-27';
  const draftPrefKey = `quick_aamad_draft_${activeFirm.id}_${seasonKey}_${crop}`;
  const lastCropPrefKey = `quick_aamad_last_crop_${activeFirm.id}`;
  const lastRatesPrefKey = `quick_aamad_last_rates_${activeFirm.id}`;

  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [hydrated, setHydrated] = useState(false);

  const [entryDate, setEntryDate] = useState(todayISO);
  const [lastUsedCrop, setLastUsedCrop] = useState<CropCode>(
    singleCrop ?? (availableCrops[0] || 'kanak')
  );
  const [lastRatesByCrop, setLastRatesByCrop] = useState<Partial<Record<CropCode, number>>>({});
  const [rows, setRows] = useState<GridRow[]>(() =>
    createEmptyRows(10, singleCrop ?? (availableCrops[0] || 'kanak'))
  );
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);

  const [savingAll, setSavingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBatch, setSavedBatch] = useState<Aamad[]>([]);
  const [printSlips, setPrintSlips] = useState<Aamad[]>([]);
  const [busySlipId, setBusySlipId] = useState<string | null>(null);

  // Kisan Type-ahead floating dropdown state
  const [dropdownRowIdx, setDropdownRowIdx] = useState<number | null>(null);
  const [dropdownHighlight, setDropdownHighlight] = useState(0);
  const [dropdownRect, setDropdownRect] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  } | null>(null);

  // Tiny "+ New Kisan" popup state
  const [newKisanOpen, setNewKisanOpen] = useState(false);
  const [newKisanTargetRow, setNewKisanTargetRow] = useState<number | null>(null);
  const [nkName, setNkName] = useState('');
  const [nkVillage, setNkVillage] = useState('');
  const [nkMobile, setNkMobile] = useState('');
  const [nkSaving, setNkSaving] = useState(false);
  const [nkError, setNkError] = useState<string | null>(null);

  const gridContainerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const loadInitialData = useCallback(async () => {
    setLoading(true);
    try {
      const [kisanRows, photos, savedCrop, savedRates, recentAamad, savedDraft] =
        await Promise.all([
          db.list<Kisan>('kisan', activeFirm.id),
          db.getPhotoMap(activeFirm.id),
          db.getPref<CropCode | null>(lastCropPrefKey, null),
          db.getPref<Partial<Record<CropCode, number>>>(lastRatesPrefKey, {}),
          db.list<Aamad>('aamad', activeFirm.id),
          db.getPref<QuickAamadDraft | null>(draftPrefKey, null),
        ]);

      setKisans(getMainKisans(kisanRows));
      setPhotoMap(photos);

      const mergedRates: Partial<Record<CropCode, number>> = {...(savedRates || {})};
      const sortedAamad = [...recentAamad].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      );
      for (const a of sortedAamad) {
        if (!mergedRates[a.crop_code] && (Number(a.rate_per_qtl) || 0) > 0) {
          mergedRates[a.crop_code] = Number(a.rate_per_qtl);
        }
      }
      setLastRatesByCrop(mergedRates);

      const rateStrFor = (c: CropCode) => {
        const r = mergedRates[c];
        return r && r > 0 ? String(r) : '';
      };

      const fallbackCrop: CropCode =
        singleCrop ??
        (savedCrop && availableCrops.includes(savedCrop)
          ? savedCrop
          : availableCrops[0] || 'kanak');

      if (savedDraft && Array.isArray(savedDraft.rows) && savedDraft.rows.length > 0) {
        const draftCrop: CropCode =
          singleCrop ??
          (savedDraft.lastCrop && availableCrops.includes(savedDraft.lastCrop)
            ? savedDraft.lastCrop
            : fallbackCrop);
        setEntryDate(savedDraft.date || todayISO);
        setLastUsedCrop(draftCrop);
        setRows(
          savedDraft.rows.map((r) => {
            const legacy = r as GridRow & {bags?: string};
            const hasSplit = legacy.old_bags !== undefined || legacy.new_bags !== undefined;
            const resolvedCrop: CropCode =
              singleCrop ?? (availableCrops.includes(r.crop_code) ? r.crop_code : draftCrop);
            const hasSavedRate = r.rate_per_qtl !== undefined && r.rate_per_qtl !== '';
            return {
              ...createEmptyRow(draftCrop, rateStrFor(resolvedCrop)),
              rowKey: r.rowKey || makeRowKey(),
              kisan_id: r.kisan_id || '',
              kisan_query: r.kisan_query || '',
              old_bags: hasSplit ? (legacy.old_bags ?? '') : '',
              new_bags: hasSplit ? (legacy.new_bags ?? '') : (legacy.bags ?? ''),
              weight_qtl: r.weight_qtl || '',
              crop_code: resolvedCrop,
              rate_per_qtl: hasSavedRate ? r.rate_per_qtl : rateStrFor(resolvedCrop),
              rateTouched: Boolean(r.rateTouched),
              quality_note: r.quality_note || '',
            };
          })
        );
      } else {
        setEntryDate(todayISO);
        setLastUsedCrop(fallbackCrop);
        setRows(createEmptyRows(10, fallbackCrop, rateStrFor(fallbackCrop)));
      }
      setHydrated(true);
    } finally {
      setLoading(false);
    }
  }, [
    activeFirm.id,
    availableCrops,
    draftPrefKey,
    lastCropPrefKey,
    lastRatesPrefKey,
    singleCrop,
    todayISO,
  ]);

  useEffect(() => {
    loadInitialData();
  }, [loadInitialData]);

  // Auto-save draft locally to IndexedDB prefs
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(async () => {
      await db.setPref<QuickAamadDraft>(draftPrefKey, {
        date: entryDate,
        lastCrop: lastUsedCrop,
        rows,
      });
      setDraftSavedAt(new Date().toISOString());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [hydrated, draftPrefKey, entryDate, lastUsedCrop, rows]);

  // Close kisan dropdown on outside click or scroll outside dropdown
  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (dropdownRef.current?.contains(target)) return;
      if (target.closest('[data-qa-kisan-input="true"]')) return;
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

  const activeKisans = useMemo(() => {
    const act = kisans.filter((k) => k.is_active);
    return act.length > 0 ? act : kisans;
  }, [kisans]);

  const getLastRateStr = useCallback(
    (cropCode: CropCode, mapOverride?: Partial<Record<CropCode, number>>): string => {
      const src = mapOverride || lastRatesByCrop;
      const val = src[cropCode];
      return val && val > 0 ? String(val) : '';
    },
    [lastRatesByCrop]
  );

  const focusCell = (rowIdx: number, colIdx: number) => {
    let targetRow = rowIdx;
    let targetCol = colIdx;
    if (targetCol > 6) {
      targetRow += 1;
      targetCol = 0;
    }
    if (targetCol < 0) {
      targetRow = Math.max(0, targetRow - 1);
      targetCol = 6;
    }

    if (targetCol !== 0) {
      setDropdownRowIdx(null);
    }

    const defaultRowCrop = singleCrop ?? lastUsedCrop;
    if (targetRow >= rows.length) {
      setRows((prev) => [
        ...prev,
        createEmptyRow(defaultRowCrop, getLastRateStr(defaultRowCrop)),
      ]);
      window.setTimeout(() => {
        const el = gridContainerRef.current?.querySelector<HTMLElement>(
          `[data-qa-row="${targetRow}"][data-qa-col="${targetCol}"]`
        );
        el?.focus();
        if (el instanceof HTMLInputElement) el.select();
      }, 30);
      return;
    }

    while (targetCol <= 6) {
      const candidate = gridContainerRef.current?.querySelector<HTMLElement>(
        `[data-qa-row="${targetRow}"][data-qa-col="${targetCol}"]`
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

  const updateRowField = (
    rowIdx: number,
    patch: Partial<GridRow>,
    options?: {isCropEdit?: boolean; isRateEdit?: boolean}
  ) => {
    const editedCrop = options?.isCropEdit ? patch.crop_code : undefined;
    const editedRateNum =
      options?.isRateEdit && patch.rate_per_qtl !== undefined
        ? Math.max(0, Number(patch.rate_per_qtl) || 0)
        : null;

    setRows((prev) => {
      const next = [...prev];
      const current = next[rowIdx];
      if (!current) return prev;

      const updated: GridRow = {...current, ...patch};

      // When crop changes, update default rate unless user manually edited rate on this row
      if (options?.isCropEdit && patch.crop_code && !updated.rateTouched) {
        updated.rate_per_qtl = getLastRateStr(patch.crop_code);
      }

      // Keep weight_qtl synced when bag count or crop changes for fixed bag weight crops
      const rowMetrics = getRowMetrics(updated, cropSettings, singleCrop);
      if (rowMetrics.isAutoWeight) {
        updated.weight_qtl =
          rowMetrics.totalBags > 0 ? rowMetrics.effectiveWeight.toFixed(2) : '';
      }

      next[rowIdx] = updated;

      // Update untouched empty rows below if crop changed
      if (editedCrop && !isSingleCrop) {
        const nextCropRateStr = getLastRateStr(editedCrop);
        for (let j = rowIdx + 1; j < next.length; j++) {
          if (isRowEmpty(next[j])) {
            next[j] = {
              ...next[j],
              crop_code: editedCrop,
              ...(next[j].rateTouched ? {} : {rate_per_qtl: nextCropRateStr}),
            };
          }
        }
      }

      // Update untouched empty rows below of same crop when rate is edited
      if (editedRateNum !== null && editedRateNum > 0) {
        const rowEffCrop = singleCrop ?? updated.crop_code;
        const rateText = patch.rate_per_qtl ?? '';
        for (let j = rowIdx + 1; j < next.length; j++) {
          const belowCrop = singleCrop ?? next[j].crop_code;
          if (isRowEmpty(next[j]) && !next[j].rateTouched && belowCrop === rowEffCrop) {
            next[j] = {...next[j], rate_per_qtl: rateText};
          }
        }
      }

      return next;
    });

    if (editedCrop && !isSingleCrop) {
      setLastUsedCrop(editedCrop);
      void db.setPref(lastCropPrefKey, editedCrop);
    }

    if (editedRateNum !== null && editedRateNum > 0) {
      const targetRow = rows[rowIdx];
      const effCrop = singleCrop ?? (targetRow?.crop_code || lastUsedCrop);
      setLastRatesByCrop((prev) => {
        const nextRates = {...prev, [effCrop]: editedRateNum};
        void db.setPref(lastRatesPrefKey, nextRates);
        return nextRates;
      });
    }
  };

  const openDropdownForRow = (rowIdx: number, inputEl: HTMLInputElement) => {
    const rect = inputEl.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 240 && rect.top > 240;
    setDropdownRect({
      top: openUp ? rect.top - 4 : rect.bottom + 4,
      left: Math.max(8, Math.min(rect.left, window.innerWidth - Math.max(280, rect.width) - 8)),
      width: Math.max(260, rect.width),
      openUp,
    });
    setDropdownRowIdx(rowIdx);
    setDropdownHighlight(0);
  };

  const selectKisanForRow = (rowIdx: number, k: Kisan, advanceFocus = true) => {
    updateRowField(rowIdx, {
      kisan_id: k.id,
      kisan_query: `${k.code} · ${k.name}${k.village ? ` (${k.village})` : ''}`,
    });
    setDropdownRowIdx(null);
    if (advanceFocus) {
      window.setTimeout(() => focusCell(rowIdx, 1), 15);
    }
  };

  const filteredDropdownKisans = useMemo(() => {
    if (dropdownRowIdx === null) return [];
    const row = rows[dropdownRowIdx];
    if (!row) return [];
    const selectedK = row.kisan_id ? kisanMap.get(row.kisan_id) : undefined;
    const formattedSelected = selectedK
      ? `${selectedK.code} · ${selectedK.name}${selectedK.village ? ` (${selectedK.village})` : ''}`
      : '';
    const rawQ = row.kisan_query.trim();
    const q = rawQ === formattedSelected ? '' : rawQ.toLowerCase();
    if (!q) return activeKisans.slice(0, 40);
    return activeKisans
      .filter(
        (k) =>
          k.name.toLowerCase().includes(q) ||
          k.code.toLowerCase().includes(q) ||
          k.village.toLowerCase().includes(q) ||
          k.mobile.toLowerCase().includes(q)
      )
      .slice(0, 40);
  }, [dropdownRowIdx, rows, kisanMap, activeKisans]);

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
          focusCell(rowIdx, 1);
        }
        return;
      }
    }

    if (e.key === 'Enter') {
      e.preventDefault();
      focusCell(rowIdx, colIdx + 1);
    }
  };

  const openQuickNewKisan = (rowIdx: number) => {
    const typed = rows[rowIdx]?.kisan_query.trim() || '';
    const looksLikeFormatted = /^K\d+\s*·/i.test(typed);
    setNewKisanTargetRow(rowIdx);
    setNkName(looksLikeFormatted ? '' : typed);
    setNkVillage('');
    setNkMobile('');
    setNkError(null);
    setDropdownRowIdx(null);
    setNewKisanOpen(true);
  };

  const handleCreateQuickKisan = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = nkName.trim();
    if (!trimmedName) {
      setNkError(lang === 'pa' ? 'ਕਿਸਾਨ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Kisan name is required.');
      return;
    }
    setNkSaving(true);
    setNkError(null);
    try {
      const allIncludingDeleted = await db.list<Kisan>('kisan', activeFirm.id, {
        includeDeleted: true,
      });
      const autoCode = getNextKisanCode(allIncludingDeleted);
      const created = await db.save<Kisan>('kisan', {
        firm_id: activeFirm.id,
        kind: 'main',
        code: autoCode,
        name: trimmedName,
        father_name: '',
        village: nkVillage.trim(),
        mobile: nkMobile.trim(),
        aadhaar_no: '',
        bank_account: '',
        ifsc: '',
        interest_rate_monthly: Number(settings?.default_interest_rate_monthly ?? 1.5),
        credit_limit: 0,
        opening_balance: 0,
        is_active: true,
      });

      setKisans((prev) => [...prev, created]);
      setNewKisanOpen(false);
      if (newKisanTargetRow !== null) {
        selectKisanForRow(newKisanTargetRow, created, true);
      }
    } catch (err) {
      setNkError(err instanceof Error ? err.message : 'Failed to save kisan');
    } finally {
      setNkSaving(false);
    }
  };

  // Row validation & live summary totals
  const rowStates = useMemo(
    () => rows.map((r) => validateRow(r, qt, cropSettings, singleCrop)),
    [rows, qt, cropSettings, singleCrop]
  );

  const summary = useMemo(() => {
    let validRows = 0;
    let invalidRows = 0;
    let totalOldBags = 0;
    let totalNewBags = 0;
    let totalBags = 0;
    let totalWeight = 0;
    let totalAmount = 0;
    const byCrop: Record<
      CropCode,
      {
        rows: number;
        oldBags: number;
        newBags: number;
        bags: number;
        weight: number;
        amount: number;
      }
    > = {
      kanak: {rows: 0, oldBags: 0, newBags: 0, bags: 0, weight: 0, amount: 0},
      jhona: {rows: 0, oldBags: 0, newBags: 0, bags: 0, weight: 0, amount: 0},
      makki: {rows: 0, oldBags: 0, newBags: 0, bags: 0, weight: 0, amount: 0},
    };

    rows.forEach((r, idx) => {
      const st = rowStates[idx];
      if (st.empty) return;
      if (!st.valid) {
        invalidRows += 1;
        return;
      }
      validRows += 1;
      const {
        effectiveCrop,
        oldBags,
        newBags,
        totalBags: rowBags,
        effectiveWeight,
        amount,
      } = getRowMetrics(r, cropSettings, singleCrop);
      totalOldBags += oldBags;
      totalNewBags += newBags;
      totalBags += rowBags;
      totalWeight += effectiveWeight;
      totalAmount = round2(totalAmount + amount);
      if (byCrop[effectiveCrop]) {
        byCrop[effectiveCrop].rows += 1;
        byCrop[effectiveCrop].oldBags += oldBags;
        byCrop[effectiveCrop].newBags += newBags;
        byCrop[effectiveCrop].bags += rowBags;
        byCrop[effectiveCrop].weight += effectiveWeight;
        byCrop[effectiveCrop].amount = round2(byCrop[effectiveCrop].amount + amount);
      }
    });

    return {
      validRows,
      invalidRows,
      totalOldBags,
      totalNewBags,
      totalBags,
      totalWeight,
      totalAmount,
      byCrop,
    };
  }, [rows, rowStates, cropSettings, singleCrop]);

  const effectiveRowDefaultCrop: CropCode = singleCrop ?? lastUsedCrop;

  const handleAddRow = () => {
    setRows((prev) => [
      ...prev,
      createEmptyRow(effectiveRowDefaultCrop, getLastRateStr(effectiveRowDefaultCrop)),
    ]);
  };

  const handleRemoveRow = (idx: number) => {
    setRows((prev) => {
      if (prev.length <= 1) {
        return [
          createEmptyRow(effectiveRowDefaultCrop, getLastRateStr(effectiveRowDefaultCrop)),
        ];
      }
      return prev.filter((_, i) => i !== idx);
    });
    if (dropdownRowIdx === idx) setDropdownRowIdx(null);
  };

  const handleClearGrid = () => {
    setError(null);
    setRows(
      createEmptyRows(10, effectiveRowDefaultCrop, getLastRateStr(effectiveRowDefaultCrop))
    );
    setDropdownRowIdx(null);
  };

  const handleSaveAll = async () => {
    setError(null);

    if (summary.invalidRows > 0) {
      setError(qt.fixInvalidRowsErr);
      const firstBadIdx = rowStates.findIndex((s) => !s.empty && !s.valid);
      if (firstBadIdx >= 0) {
        focusCell(firstBadIdx, rows[firstBadIdx].kisan_id ? 2 : 0);
      }
      return;
    }

    if (summary.validRows === 0) {
      setError(qt.noValidRowsErr);
      return;
    }

    setSavingAll(true);
    try {
      const [allIncludingDeleted, labourGroups] = await Promise.all([
        db.list<Aamad>('aamad', activeFirm.id, {includeDeleted: true}),
        db.list<LabourGroup>('labour_groups', activeFirm.id),
      ]);
      let nextNum = getNextSlipNumberValue(allIncludingDeleted);
      const defaultGroup = getDefaultLabourGroup(labourGroups);
      const defaultLabourRate =
        defaultGroup && (Number(defaultGroup.rate_per_bag) || 0) > 0
          ? round2(Number(defaultGroup.rate_per_bag) || 0)
          : 0;

      const createdSlips: Aamad[] = [];
      let newestCrop = lastUsedCrop;
      const nextRatesMap: Partial<Record<CropCode, number>> = {...lastRatesByCrop};

      for (let i = 0; i < rows.length; i++) {
        const st = rowStates[i];
        if (!st.valid) continue;
        const r = rows[i];
        const {
          effectiveCrop,
          oldBags,
          newBags,
          totalBags: rowBags,
          effectiveWeight,
          ratePerQtl,
          amount,
        } = getRowMetrics(r, cropSettings, singleCrop);
        const slipNo = `A${String(nextNum).padStart(4, '0')}`;
        nextNum += 1;
        newestCrop = effectiveCrop;
        if (ratePerQtl > 0) {
          nextRatesMap[effectiveCrop] = ratePerQtl;
        }

        const hasHiddenLabour =
          Boolean(defaultGroup) && defaultLabourRate > 0 && rowBags > 0;
        const labourAmount = hasHiddenLabour ? round2(rowBags * defaultLabourRate) : 0;

        const saved = await db.save<Aamad>('aamad', {
          firm_id: activeFirm.id,
          slip_no: slipNo,
          date: entryDate || todayISO,
          kisan_id: r.kisan_id,
          crop_code: effectiveCrop,
          old_bags: oldBags,
          new_bags: newBags,
          bags: rowBags,
          weight_qtl: effectiveWeight,
          rate_per_qtl: ratePerQtl,
          amount,
          ...(hasHiddenLabour && defaultGroup
            ? {
                labour_group_id: defaultGroup.id,
                labour_group: defaultGroup.name,
                labour_rate: defaultLabourRate,
                labour_amount: labourAmount,
              }
            : {}),
          moisture_pct: 0,
          vehicle_no: '',
          quality_note: r.quality_note.trim(),
          status: 'pending',
        });

        if (hasHiddenLabour && defaultGroup && labourAmount > 0) {
          await createLabourWorkForAamad({
            firmId: activeFirm.id,
            aamad: saved,
            group: defaultGroup,
            labourRate: defaultLabourRate,
            labourAmount,
          });
        }
        createdSlips.push(saved);
      }

      const resetCrop: CropCode = singleCrop ?? newestCrop;
      setLastUsedCrop(resetCrop);
      setLastRatesByCrop(nextRatesMap);
      await db.setPref(lastRatesPrefKey, nextRatesMap);
      if (!isSingleCrop) {
        await db.setPref(lastCropPrefKey, resetCrop);
      }

      const cleared = createEmptyRows(
        10,
        resetCrop,
        getLastRateStr(resetCrop, nextRatesMap)
      );
      setRows(cleared);
      await db.setPref<QuickAamadDraft>(draftPrefKey, {
        date: entryDate || todayISO,
        lastCrop: resetCrop,
        rows: cleared,
      });
      setSavedBatch(createdSlips);
      setDropdownRowIdx(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Aamad batch');
    } finally {
      setSavingAll(false);
    }
  };

  const handleSlipPdfOrShare = async (slip: Aamad, mode: 'download' | 'share') => {
    setBusySlipId(`${slip.id}_${mode}`);
    try {
      const k = kisanMap.get(slip.kisan_id);
      const photoUrl = settings?.show_kisan_photo_on_slips
        ? photoMap.get(slip.kisan_id)
        : undefined;
      const html = buildAamadSlipHtml(lang, activeFirm, slip, k, photoUrl, {
        hideMoistureAndVehicle: true,
      });
      const filename = `aamad_${slip.slip_no}_${slip.date}.pdf`;
      const blob = await makePdf(html, filename, {
        firm: activeFirm,
        dateLabel: formatDateIN(slip.date),
      });
      if (mode === 'download') {
        downloadPdfBlob(blob, filename);
      } else {
        const {totalBags: tb} = getAamadBags(slip);
        const msg = buildDocMessage(settings, 'aamad', {
          kisan: k?.name || '—',
          aadhaar: formatMaskedAadhaar(k?.aadhaar_no),
          firm: activeFirm.name,
          amount: `${Number(slip.weight_qtl).toFixed(2)} ${lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} (${formatBagsLabel(tb, lang)})`,
          date: formatDateIN(slip.date),
          due: '—',
          slipno: slip.slip_no,
        });
        await sharePdf(blob, filename, msg, k?.mobile);
      }
    } finally {
      setBusySlipId(null);
    }
  };

  const triggerPrintSlips = (slipsToPrint: Aamad[]) => {
    setPrintSlips(slipsToPrint);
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
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{qt.title}</h1>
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
            <p className="mt-0.5 text-sm text-slate-500">{qt.subtitle}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {draftSavedAt && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-[#166534]">
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>{qt.draftSavedBadge}</span>
              </span>
            )}
            <button
              type="button"
              onClick={handleClearGrid}
              className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{qt.clearGrid}</span>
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
                  ? qt.savingAll
                  : `${qt.saveAll} (${summary.validRows})`}
              </span>
            </button>
          </div>
        </div>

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
                    {qt.savedBatchTitle} ({savedBatch.length})
                  </span>
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">{qt.savedBatchSubtitle}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => triggerPrintSlips(savedBatch)}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 text-xs font-semibold text-white hover:bg-[#14532d] sm:text-sm"
                >
                  <Printer className="h-4 w-4" />
                  <span>{qt.printAllSlips}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSavedBatch([])}
                  className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                  <span>{qt.dismissResults}</span>
                </button>
              </div>
            </div>

            <div className="mt-4 divide-y divide-emerald-200/70 rounded-xl border border-emerald-200 bg-white">
              {savedBatch.map((slip) => {
                const k = kisanMap.get(slip.kisan_id);
                const {oldBags: sbOld, newBags: sbNew, totalBags: sbTotal} = getAamadBags(slip);
                return (
                  <div
                    key={slip.id}
                    className="flex flex-col gap-2.5 p-3.5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <KisanAvatar
                        name={k?.name || '—'}
                        photoUrl={k ? photoMap.get(k.id) : undefined}
                        subtitle={k ? `${k.code}${k.village ? ` · ${k.village}` : ''}` : undefined}
                        size="sm"
                        lang={lang}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono-num rounded-md bg-emerald-50 px-2 py-0.5 text-xs font-bold text-[#166534]">
                            {slip.slip_no}
                          </span>
                          <span className="font-bold text-slate-900">{k?.name || '—'}</span>
                          <span className="font-mono-num text-xs text-slate-500">
                            {k?.code || ''}
                            {k?.village ? ` · ${k.village}` : ''}
                          </span>
                        </div>
                      <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-slate-600">
                        <span className="font-semibold text-slate-800">
                          {t.crops[slip.crop_code]}
                        </span>
                        <span className="font-mono-num font-semibold text-slate-800">
                          {formatBagsLabel(sbTotal, lang)}
                        </span>
                        <span className="font-mono-num text-slate-500">
                          ({at.oldShort}: {sbOld} · {at.newShort}: {sbNew})
                        </span>
                        <span className="font-mono-num font-bold text-[#166534]">
                          {Number(slip.weight_qtl).toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                        </span>
                      </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => triggerPrintSlips([slip])}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Printer className="h-3.5 w-3.5 text-[#166534]" />
                        <span>{qt.printSlip}</span>
                      </button>
                      <button
                        type="button"
                        disabled={busySlipId !== null}
                        onClick={() => handleSlipPdfOrShare(slip, 'download')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Download className="h-3.5 w-3.5 text-[#166534]" />
                        <span>
                          {busySlipId === `${slip.id}_download` ? t.pdfShare.generatingPdf : qt.pdfSlip}
                        </span>
                      </button>
                      <button
                        type="button"
                        disabled={busySlipId !== null}
                        onClick={() => handleSlipPdfOrShare(slip, 'share')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white hover:bg-[#14532d] disabled:opacity-50"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>
                          {busySlipId === `${slip.id}_share`
                            ? t.pdfShare.generatingPdf
                            : qt.whatsappSlip}
                        </span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Top Controls: Date + Add Row */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap items-end gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-600">
                  {qt.dateLabel}
                </label>
                <input
                  type="date"
                  value={entryDate}
                  onChange={(e) => setEntryDate(e.target.value)}
                  className="font-mono-num min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#166534] bg-emerald-50/70 px-4 text-sm font-semibold text-[#166534] hover:bg-emerald-100"
              >
                <Plus className="h-4 w-4" />
                <span>{qt.addRow}</span>
              </button>
            </div>

            <div className="text-xs text-slate-500">{qt.keyboardHint}</div>
          </div>
        </section>

        {/* Spreadsheet Grid */}
        <section
          ref={gridContainerRef}
          className="rounded-2xl border border-slate-200 bg-white overflow-hidden"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1080px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                  <th className="w-12 px-2.5 py-3 text-center">#</th>
                  <th className="min-w-[220px] px-2 py-3">{qt.kisanCol}</th>
                  <th className="w-32 px-2 py-3">
                    <span>{qt.cropCol}</span>
                    {isSingleCrop && <Lock className="ml-1 inline h-3 w-3 text-[#166534]" />}
                  </th>
                  <th className="w-24 px-2 py-3 text-right">{qt.oldBagsCol}</th>
                  <th className="w-24 px-2 py-3 text-right">{qt.newBagsCol}</th>
                  <th className="w-28 px-2 py-3 text-right">{qt.totalBagsCol}</th>
                  <th className="w-32 px-2 py-3 text-right">{qt.weightCol}</th>
                  <th className="w-28 px-2 py-3 text-right">{qt.rateCol}</th>
                  <th className="w-32 px-2 py-3 text-right">{qt.amountCol}</th>
                  <th className="min-w-[160px] px-2 py-3">{qt.qualityCol}</th>
                  <th className="w-10 px-2 py-3" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row, idx) => {
                  const st = rowStates[idx];
                  const isInvalid = !st.empty && !st.valid;
                  const metrics = getRowMetrics(row, cropSettings, singleCrop);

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
                              className="mt-0.5 text-[10px] font-bold text-red-700 leading-tight"
                            >
                              !
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 0: Kisan Type-Ahead */}
                      <td className="px-1.5 py-1.5">
                        <div className="flex items-center gap-1.5">
                          {row.kisan_id && kisanMap.get(row.kisan_id) && (
                            <KisanAvatar
                              name={kisanMap.get(row.kisan_id)!.name}
                              photoUrl={photoMap.get(row.kisan_id)}
                              size="xs"
                              lang={lang}
                            />
                          )}
                          <input
                            type="text"
                            data-qa-row={idx}
                            data-qa-col={0}
                            data-qa-kisan-input="true"
                            enterKeyHint="next"
                            value={row.kisan_query}
                            placeholder={qt.searchKisanPlaceholder}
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
                        {isInvalid && st.errorMsg && (
                          <div className="mt-0.5 px-1 text-[11px] font-semibold text-red-700">
                            {st.errorMsg}
                          </div>
                        )}
                      </td>

                      {/* Col 1: Crop */}
                      <td className="px-1.5 py-1.5">
                        <select
                          data-qa-row={idx}
                          data-qa-col={1}
                          disabled={isSingleCrop}
                          value={isSingleCrop ? crop : row.crop_code}
                          onChange={(e) => {
                            if (isSingleCrop) return;
                            updateRowField(
                              idx,
                              {crop_code: e.target.value as CropCode},
                              {isCropEdit: true}
                            );
                          }}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 1)}
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-700"
                        >
                          {availableCrops.map((c) => (
                            <option key={c} value={c}>
                              {t.crops[c]}
                            </option>
                          ))}
                        </select>
                      </td>

                      {/* Col 2: Old Bags */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          enterKeyHint="next"
                          data-qa-row={idx}
                          data-qa-col={2}
                          value={row.old_bags}
                          placeholder="0"
                          onChange={(e) => updateRowField(idx, {old_bags: e.target.value})}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 2)}
                          className={`font-mono-num min-h-[40px] w-full rounded-lg border px-2 text-right text-sm focus:outline-none focus:ring-2 ${
                            isInvalid &&
                            row.kisan_id &&
                            !(metrics.totalBags > 0 || metrics.effectiveWeight > 0)
                              ? 'border-red-400 bg-white focus:border-red-600 focus:ring-red-200'
                              : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-[#166534]/20'
                          }`}
                        />
                      </td>

                      {/* Col 3: New Bags (Jute) */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min="0"
                          step="1"
                          enterKeyHint="next"
                          data-qa-row={idx}
                          data-qa-col={3}
                          value={row.new_bags}
                          placeholder="0"
                          onChange={(e) => updateRowField(idx, {new_bags: e.target.value})}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 3)}
                          className={`font-mono-num min-h-[40px] w-full rounded-lg border px-2 text-right text-sm focus:outline-none focus:ring-2 ${
                            isInvalid &&
                            row.kisan_id &&
                            !(metrics.totalBags > 0 || metrics.effectiveWeight > 0)
                              ? 'border-red-400 bg-white focus:border-red-600 focus:ring-red-200'
                              : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-[#166534]/20'
                          }`}
                        />
                      </td>

                      {/* Read-only Total Bags */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          value={formatBagsLabel(metrics.totalBags, lang)}
                          className="font-mono-num min-h-[40px] w-full rounded-lg border border-slate-200 bg-slate-50 px-2 text-right text-xs font-bold text-[#166534]"
                        />
                      </td>

                      {/* Col 4: Weight Qtl */}
                      <td className="px-1.5 py-1.5">
                        <div className="relative">
                          <input
                            type="number"
                            inputMode="decimal"
                            min="0"
                            step="0.01"
                            enterKeyHint="next"
                            readOnly={metrics.isAutoWeight}
                            tabIndex={metrics.isAutoWeight ? -1 : 0}
                            data-qa-row={idx}
                            data-qa-col={4}
                            value={
                              metrics.isAutoWeight
                                ? metrics.totalBags > 0
                                  ? metrics.effectiveWeight.toFixed(2)
                                  : ''
                                : row.weight_qtl
                            }
                            placeholder="0.00"
                            title={
                              metrics.isAutoWeight
                                ? `${metrics.totalBags} × ${metrics.bagWeightKg} kg / 100`
                                : undefined
                            }
                            onChange={(e) => {
                              if (!metrics.isAutoWeight) {
                                updateRowField(idx, {weight_qtl: e.target.value});
                              }
                            }}
                            onKeyDown={(e) => handleCellKeyDown(e, idx, 4)}
                            className={`font-mono-num min-h-[40px] w-full rounded-lg border px-2 text-right text-sm font-semibold focus:outline-none ${
                              metrics.isAutoWeight
                                ? 'border-emerald-200 bg-emerald-50/60 text-[#166534]'
                                : isInvalid &&
                                    row.kisan_id &&
                                    !(metrics.totalBags > 0 || metrics.effectiveWeight > 0)
                                  ? 'border-red-400 bg-white focus:border-red-600 focus:ring-2 focus:ring-red-200'
                                  : 'border-slate-200 bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                            }`}
                          />
                          {metrics.isAutoWeight && (
                            <span className="mt-0.5 block text-right text-[10px] font-semibold text-[#166534]">
                              {metrics.bagWeightKg}kg · {qt.autoTag}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Col 5: Rate / Qtl */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          step="0.01"
                          enterKeyHint="next"
                          data-qa-row={idx}
                          data-qa-col={5}
                          value={row.rate_per_qtl}
                          placeholder="0"
                          onChange={(e) =>
                            updateRowField(
                              idx,
                              {rate_per_qtl: e.target.value, rateTouched: true},
                              {isRateEdit: true}
                            )
                          }
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 5)}
                          className="font-mono-num min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2 text-right text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                        />
                      </td>

                      {/* Read-only Amount */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          readOnly
                          tabIndex={-1}
                          value={metrics.amount > 0 ? formatINR(metrics.amount) : '—'}
                          className="font-mono-num min-h-[40px] w-full rounded-lg border border-emerald-200 bg-emerald-50/50 px-2 text-right text-sm font-bold text-[#166534]"
                        />
                      </td>

                      {/* Col 6: Quality Note */}
                      <td className="px-1.5 py-1.5">
                        <input
                          type="text"
                          enterKeyHint="next"
                          data-qa-row={idx}
                          data-qa-col={6}
                          value={row.quality_note}
                          placeholder="—"
                          onChange={(e) => updateRowField(idx, {quality_note: e.target.value})}
                          onKeyDown={(e) => handleCellKeyDown(e, idx, 6)}
                          className="min-h-[40px] w-full rounded-lg border border-slate-200 bg-white px-2.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                        />
                      </td>

                      {/* Delete row */}
                      <td className="px-1.5 py-1.5 text-center">
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => handleRemoveRow(idx)}
                          title={t.kisan.deleteLabel}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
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
              <span>{qt.addRow}</span>
            </button>
          </div>
        </section>

        {/* Live Totals Footer Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-4 sm:gap-6">
              <div>
                <div className="text-xs font-medium text-slate-500">{qt.totalRowsLabel}</div>
                <div className="font-mono-num text-xl font-bold text-slate-900">
                  {summary.validRows}
                  {summary.invalidRows > 0 && (
                    <span className="ml-2 text-xs font-bold text-red-700">
                      ({summary.invalidRows} {qt.invalidRowsWarn})
                    </span>
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{at.totalBags}</div>
                <div className="font-mono-num text-xl font-bold text-slate-900">
                  {formatBagsLabel(summary.totalBags, lang)}
                </div>
                <div className="font-mono-num text-[11px] text-slate-500">
                  {at.oldShort}: {summary.totalOldBags} · {at.newShort}: {summary.totalNewBags}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{at.weightQtl}</div>
                <div className="font-mono-num text-xl font-bold text-[#166534]">
                  {summary.totalWeight.toFixed(2)}
                </div>
              </div>

              <div>
                <div className="text-xs font-medium text-slate-500">{qt.totalAmountLabel}</div>
                <div className="font-mono-num text-xl font-bold text-slate-900">
                  {formatINR(summary.totalAmount)}
                </div>
              </div>

              {/* Crop-wise Totals */}
              <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                {availableCrops
                  .filter((c) => !isSingleCrop || c === crop)
                  .map((c) => {
                    const cs = summary.byCrop[c];
                    return (
                      <div
                        key={c}
                        className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                      >
                        <span className="font-bold text-slate-800">{t.crops[c]}:</span>{' '}
                        <span className="font-mono-num font-semibold text-slate-700">
                          {formatBagsLabel(cs.bags, lang)} · {cs.weight.toFixed(2)} Qtl
                          {cs.amount > 0 ? ` · ${formatINR(cs.amount)}` : ''}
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
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <Save className="h-4 w-4" />
              <span>
                {savingAll
                  ? qt.savingAll
                  : `${qt.saveAll} (${summary.validRows})`}
              </span>
            </button>
          </div>
        </section>
      </div>

      {/* Floating Kisan Type-Ahead Dropdown */}
      {dropdownRowIdx !== null && dropdownRect && (
        <div
          ref={dropdownRef}
          style={{
            position: 'fixed',
            left: `${dropdownRect.left}px`,
            width: `${dropdownRect.width}px`,
            ...(dropdownRect.openUp
              ? {bottom: `${window.innerHeight - dropdownRect.top}px`}
              : {top: `${dropdownRect.top}px`}),
          }}
          className="z-50 overflow-hidden rounded-xl border border-slate-300 bg-white shadow-2xl"
        >
          <div className="max-h-52 overflow-y-auto divide-y divide-slate-100">
            {filteredDropdownKisans.length === 0 ? (
              <div className="px-3 py-3 text-xs text-slate-500">{qt.noMatchText}</div>
            ) : (
              filteredDropdownKisans.map((k, kIdx) => {
                const isHl = kIdx === dropdownHighlight;
                return (
                  <button
                    key={k.id}
                    type="button"
                    onMouseDown={(e) => {
                      e.preventDefault();
                      selectKisanForRow(dropdownRowIdx, k, true);
                    }}
                    className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-xs transition-colors ${
                      isHl ? 'bg-emerald-50 text-[#166534]' : 'hover:bg-slate-50'
                    }`}
                  >
                    <KisanAvatar
                      name={k.name}
                      photoUrl={photoMap.get(k.id)}
                      size="xs"
                      enlargeOnTap={false}
                      lang={lang}
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-slate-900">
                        <span className="font-mono-num mr-1.5 font-bold text-[#166534]">
                          {k.code}
                        </span>
                        {k.name}
                      </div>
                      {(k.village || k.mobile) && (
                        <div className="truncate text-[11px] text-slate-500">
                          {[k.village, k.mobile].filter(Boolean).join(' · ')}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* "+ New Kisan" action inside dropdown */}
          <div className="border-t border-slate-200 bg-emerald-50/70 p-1.5">
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                openQuickNewKisan(dropdownRowIdx);
              }}
              className="flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#166534] px-3 text-xs font-bold text-white hover:bg-[#14532d]"
            >
              <UserPlus className="h-3.5 w-3.5" />
              <span>{qt.newKisanBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tiny "+ New Kisan" Popup Modal */}
      {newKisanOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-sm rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-2xl">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">{qt.newKisanTitle}</h2>
              <button
                type="button"
                onClick={() => setNewKisanOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {nkError && (
              <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                {nkError}
              </div>
            )}

            <form onSubmit={handleCreateQuickKisan} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.kisan.name} *
                </label>
                <input
                  type="text"
                  autoFocus
                  required
                  value={nkName}
                  onChange={(e) => setNkName(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.kisan.village}
                </label>
                <input
                  type="text"
                  value={nkVillage}
                  onChange={(e) => setNkVillage(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {t.kisan.mobile}
                </label>
                <input
                  type="tel"
                  inputMode="tel"
                  value={nkMobile}
                  onChange={(e) => setNkMobile(e.target.value)}
                  className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setNewKisanOpen(false)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={nkSaving}
                  className="min-h-[44px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {nkSaving ? t.saving : qt.newKisanSave}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 Print Sheet (Single Slip or All Slips, 1 A4 per Slip) */}
      <div className="print-sheet hidden text-slate-900 print:block">
        {printSlips.map((slip, idx) => {
          const k = kisanMap.get(slip.kisan_id);
          const statusLabel = slip.status === 'sold' ? at.sold : at.pending;
          const firmMeta = [
            activeFirm.address,
            activeFirm.mobile ? `M: ${activeFirm.mobile}` : '',
            activeFirm.license_no ? `Lic: ${activeFirm.license_no}` : '',
          ]
            .filter(Boolean)
            .join(' · ');

          return (
            <div
              key={slip.id}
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
                    {t.pdfShare.aamadSlipTitle}
                  </div>
                  <div className="font-mono-num mt-0.5 font-bold text-[#166534]">
                    {at.slipNo}: {slip.slip_no}
                  </div>
                  <div className="font-mono-num mt-0.5 text-slate-600">
                    {at.date}: {formatDateIN(slip.date)}
                  </div>
                  <div className="mt-0.5 font-bold text-[#166534]">
                    {t.cropSelector.headingCropPrefix}: {t.crops[slip.crop_code]}
                  </div>
                </div>
              </div>

              <div className="mt-3.5 flex items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5">
                {settings?.show_kisan_photo_on_slips && k && photoMap.get(k.id) && (
                  <img
                    src={photoMap.get(k.id)}
                    alt={k.name}
                    className="h-12 w-12 shrink-0 rounded-full border border-slate-300 object-cover"
                  />
                )}
                <div className="grid flex-1 grid-cols-2 gap-x-4 gap-y-1.5">
                  <div>
                    <span className="text-slate-500">{t.kisan.name}: </span>
                    <strong>{k ? `${k.code} · ${k.name}` : '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.kisan.fatherName}: </span>
                    <strong>{k?.father_name || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.kisan.village}: </span>
                    <strong>{k?.village || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.kisan.mobile}: </span>
                    <strong className="font-mono-num">{k?.mobile || '—'}</strong>
                  </div>
                  <div>
                    <span className="text-slate-500">{t.kisan.aadhaarLabelShort}: </span>
                    <strong className="font-mono-num">
                      {formatMaskedAadhaar(k?.aadhaar_no) || '—'}
                    </strong>
                  </div>
                </div>
              </div>

              <table className="mt-3.5 w-full border-collapse border border-slate-300 text-xs">
                <tbody>
                  <tr>
                    <td className="w-2/5 border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.crop}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-bold">
                      {t.crops[slip.crop_code]}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.oldBags}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                      {getAamadBags(slip).oldBags}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.newBags}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-3 py-2 font-semibold">
                      {getAamadBags(slip).newBags}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.totalBags}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-3 py-2 font-bold">
                      {formatBagsLabel(getAamadBags(slip).totalBags, lang)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.weightQtl}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-3 py-2 text-sm font-bold text-[#166534]">
                      {Number(slip.weight_qtl).toFixed(2)}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.qualityNote}
                    </td>
                    <td className="border border-slate-300 px-3 py-2">
                      {slip.quality_note || '—'}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-slate-300 bg-slate-50 px-3 py-2 font-semibold">
                      {at.status}
                    </td>
                    <td className="border border-slate-300 px-3 py-2 font-semibold">
                      {statusLabel}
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
        })}
      </div>
    </>
  );
};
