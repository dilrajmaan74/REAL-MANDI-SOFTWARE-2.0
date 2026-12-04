import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Download, Edit3, Lock, MessageCircle, Plus, Scale, Search, Trash2, X} from 'lucide-react';
import {removeLabourWorkForAamad, syncLabourWorkForAamad} from '../lib/aamadLabour';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {
  canDeleteAamadSlip,
  computeSlipBalance,
  getSlipAamadBags,
  type SlipBalanceResult,
} from '../lib/balance';
import {
  computeWeightQtlFromBags,
  formatBagsLabel,
  getCropBagWeightKg,
} from '../lib/bagUtils';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  getLinkedPartiesForMain,
  getMainKisans,
  getRelationLabel,
} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildAamadSlipHtml} from '../lib/slipHtml';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import {KisanTypeAheadSelect, type KisanTypeAheadOption} from './KisanTypeAheadSelect';
import type {
  Aamad,
  AamadStatus,
  Boli,
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  Kisan,
  Lang,
} from '../types/mandi';

interface AamadViewProps {
  lang: Lang;
  activeFirm: Firm;
  cropSettings: FirmCropSetting[];
  settings?: FirmSettings | null;
}

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getNextSlipNo(allRows: Aamad[]): string {
  let maxNum = 0;
  for (const r of allRows) {
    const match = /^A(\d+)$/i.exec(r.slip_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `A${String(maxNum + 1).padStart(4, '0')}`;
}

export const AamadView: React.FC<AamadViewProps> = ({
  lang,
  activeFirm,
  cropSettings,
  settings,
}) => {
  const t = TEXT[lang];
  const at = t.aamad;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const handleAamadSlipPdf = async (row: Aamad, mode: 'download' | 'share') => {
    const k = kisanMap.get(row.kisan_id);
    const photoUrl = settings?.show_kisan_photo_on_slips ? photoMap.get(row.kisan_id) : undefined;
    const html = buildAamadSlipHtml(lang, activeFirm, row, k, photoUrl);
    const filename = `aamad_${row.slip_no}_${row.date}.pdf`;
    const blob = await makePdf(html, filename, {
      firm: activeFirm,
      dateLabel: formatDateIN(row.date),
    });
    if (mode === 'download') {
      downloadPdfBlob(blob, filename);
    } else {
      const {totalBags: rowTotalBags} = getSlipAamadBags(row);
      const msg = buildDocMessage(settings, 'aamad', {
        kisan: k?.name || '—',
        aadhaar: formatMaskedAadhaar(k?.aadhaar_no),
        firm: activeFirm.name,
        amount: `${Number(row.weight_qtl).toFixed(2)} ${lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} (${formatBagsLabel(rowTotalBags, lang)})`,
        date: formatDateIN(row.date),
        due: '—',
        slipno: row.slip_no,
      });
      await sharePdf(blob, filename, msg, k?.mobile);
    }
  };

  const availableCrops = useMemo<CropCode[]>(() => {
    const active = cropSettings.filter((c) => c.is_active).map((c) => c.crop_code);
    return active.length > 0 ? active : ['kanak', 'jhona', 'makki'];
  }, [cropSettings]);

  const [entries, setEntries] = useState<Aamad[]>([]);
  const [allKisans, setAllKisans] = useState<Kisan[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());
  const [boliRows, setBoliRows] = useState<Boli[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cropFilter, setCropFilter] = useState<CropCode | 'all'>('all');
  const [kisanFilter, setKisanFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<AamadStatus | 'all'>('all');

  // Form Modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Aamad | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pageError, setPageError] = useState<string | null>(null);

  const [slipNo, setSlipNo] = useState('A0001');
  const [date, setDate] = useState(todayISO);
  const [kisanId, setKisanId] = useState('');
  const [kisanSearch, setKisanSearch] = useState('');
  const [cropCode, setCropCode] = useState<CropCode>('kanak');
  const [oldBags, setOldBags] = useState('');
  const [newBags, setNewBags] = useState('');
  const [weightQtl, setWeightQtl] = useState('');
  const [moisturePct, setMoisturePct] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [qualityNote, setQualityNote] = useState('');
  const [status, setStatus] = useState<AamadStatus>('pending');

  const parsedOldBags = Math.max(0, Math.round(Number(oldBags) || 0));
  const parsedNewBags = Math.max(0, Math.round(Number(newBags) || 0));
  const computedTotalBags = Number(parsedOldBags) + Number(parsedNewBags);
  const activeBagWeightKg = getCropBagWeightKg(cropSettings, cropCode);
  const isAutoWeight = activeBagWeightKg !== null && activeBagWeightKg > 0;
  const computedWeightQtl = isAutoWeight
    ? computeWeightQtlFromBags(computedTotalBags, activeBagWeightKg)
    : Math.max(0, Number(weightQtl) || 0);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [aamadRows, kisanRows, boliList, photos] = await Promise.all([
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.getPhotoMap(activeFirm.id),
      ]);
      setEntries(
        [...aamadRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.slip_no.localeCompare(a.slip_no)
        )
      );
      setAllKisans(kisanRows);
      setBoliRows(boliList);
      setPhotoMap(photos);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kisans = useMemo(() => getMainKisans(allKisans), [allKisans]);
  const kisanMap = useMemo(() => new Map(allKisans.map((k) => [k.id, k])), [allKisans]);

  const activeKisans = useMemo(() => kisans.filter((k) => k.is_active), [kisans]);

  const slipBalanceMap = useMemo(() => {
    const map = new Map<string, SlipBalanceResult>();
    for (const a of entries) {
      map.set(a.id, computeSlipBalance(a, boliRows, cropSettings));
    }
    return map;
  }, [entries, boliRows, cropSettings]);

  const kisanTypeAheadOptions = useMemo<KisanTypeAheadOption[]>(() => {
    const pool = activeKisans.length > 0 ? activeKisans : kisans;
    return pool.map((k) => ({
      id: k.id,
      name: k.name,
      code: k.code,
      village: k.village,
      mobile: k.mobile,
      label: `${k.code} · ${k.name}`,
      sublabel: [k.village, k.mobile].filter(Boolean).join(' · ') || undefined,
    }));
  }, [activeKisans, kisans]);

  const effectiveCropFilter = isSingleCrop ? crop : cropFilter;

  // Today's totals & crop-wise breakdown
  const todayStats = useMemo(() => {
    const todayRows = entries.filter(
      (e) => e.date === todayISO && (!isSingleCrop || e.crop_code === crop)
    );
    const byCrop: Record<
      CropCode,
      {oldBags: number; newBags: number; bags: number; weight: number}
    > = {
      kanak: {oldBags: 0, newBags: 0, bags: 0, weight: 0},
      jhona: {oldBags: 0, newBags: 0, bags: 0, weight: 0},
      makki: {oldBags: 0, newBags: 0, bags: 0, weight: 0},
    };
    let totalOldBags = 0;
    let totalNewBags = 0;
    let totalBags = 0;
    let totalWeight = 0;
    for (const r of todayRows) {
      const {oldBags: ob, newBags: nb, totalBags: tb} = getSlipAamadBags(r);
      const w = Number(r.weight_qtl) || 0;
      totalOldBags += ob;
      totalNewBags += nb;
      totalBags += tb;
      totalWeight += w;
      if (byCrop[r.crop_code]) {
        byCrop[r.crop_code].oldBags += ob;
        byCrop[r.crop_code].newBags += nb;
        byCrop[r.crop_code].bags += tb;
        byCrop[r.crop_code].weight += w;
      }
    }
    return {totalOldBags, totalNewBags, totalBags, totalWeight, byCrop};
  }, [entries, todayISO, crop, isSingleCrop]);

  const filteredEntries = useMemo(() => {
    return entries.filter((r) => {
      if (fromDate && r.date < fromDate) return false;
      if (toDate && r.date > toDate) return false;
      if (effectiveCropFilter !== 'all' && r.crop_code !== effectiveCropFilter) return false;
      if (kisanFilter !== 'all' && r.kisan_id !== kisanFilter) return false;
      const computedStatus = slipBalanceMap.get(r.id)?.status ?? r.status;
      if (statusFilter !== 'all' && computedStatus !== statusFilter) return false;
      return true;
    });
  }, [entries, fromDate, toDate, effectiveCropFilter, kisanFilter, statusFilter, slipBalanceMap]);

  const hasActiveFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    (!isSingleCrop && cropFilter !== 'all') ||
    kisanFilter !== 'all' ||
    statusFilter !== 'all';

  const openAddForm = async () => {
    setError(null);
    setEditing(null);
    const allIncludingDeleted = await db.list<Aamad>('aamad', activeFirm.id, {
      includeDeleted: true,
    });
    setSlipNo(getNextSlipNo(allIncludingDeleted));
    setDate(todayISO);
    setKisanSearch('');
    setKisanId(activeKisans[0]?.id || kisans[0]?.id || '');
    setCropCode(singleCrop ?? (availableCrops[0] || 'kanak'));
    setOldBags('');
    setNewBags('');
    setWeightQtl('');
    setMoisturePct('');
    setVehicleNo('');
    setQualityNote('');
    setStatus('pending');
    setFormOpen(true);
  };

  const openEditForm = (row: Aamad) => {
    const {oldBags: ob, newBags: nb} = getSlipAamadBags(row);
    const computedStatus = slipBalanceMap.get(row.id)?.status ?? row.status;
    setError(null);
    setEditing(row);
    setSlipNo(row.slip_no);
    setDate(row.date);
    setKisanSearch('');
    setKisanId(row.kisan_id);
    setCropCode(row.crop_code);
    setOldBags(String(ob));
    setNewBags(String(nb));
    setWeightQtl(String(row.weight_qtl));
    setMoisturePct(String(row.moisture_pct));
    setVehicleNo(row.vehicle_no);
    setQualityNote(row.quality_note);
    setStatus(computedStatus);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kisanId) {
      setError(at.noKisansWarning);
      return;
    }
    if (computedTotalBags <= 0 && computedWeightQtl <= 0) {
      setError(
        lang === 'pa'
          ? 'ਬੋਰੀਆਂ ਜਾਂ ਵਜ਼ਨ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।'
          : 'Enter bags or weight greater than 0.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
      const hasLabour = Boolean(
        editing &&
          (editing.labour_group_id ||
            editing.labour_group ||
            (Number(editing.labour_rate) || 0) > 0 ||
            (Number(editing.labour_amount) || 0) > 0)
      );
      const nextLabourRate = hasLabour ? round2(Number(editing!.labour_rate) || 0) : undefined;
      const nextLabourAmount = hasLabour
        ? round2(computedTotalBags * (nextLabourRate || 0))
        : undefined;
      const hasRate = editing?.rate_per_qtl !== undefined;
      const nextAmount = hasRate
        ? round2(computedWeightQtl * (Number(editing!.rate_per_qtl) || 0))
        : undefined;

      const freshBolis = await db.list<Boli>('boli', activeFirm.id);
      const candidateSlip = {
        ...(editing || {}),
        id: editing?.id || '',
        firm_id: activeFirm.id,
        slip_no: slipNo.trim() || 'A0001',
        date: date || todayISO,
        kisan_id: kisanId,
        crop_code: cropCode,
        old_bags: parsedOldBags,
        new_bags: parsedNewBags,
        bags: computedTotalBags,
        weight_qtl: computedWeightQtl,
        moisture_pct: Math.max(0, Number(moisturePct) || 0),
        vehicle_no: vehicleNo.trim().toUpperCase(),
        quality_note: qualityNote.trim(),
        status,
        created_at: editing?.created_at || '',
        updated_at: editing?.updated_at || '',
        is_deleted: false,
      } as Aamad;
      const computedStatus = editing
        ? computeSlipBalance(candidateSlip, freshBolis, cropSettings).status
        : 'pending';

      const savedAamad = await db.save<Aamad>('aamad', {
        id: editing?.id,
        firm_id: activeFirm.id,
        slip_no: slipNo.trim() || 'A0001',
        date: date || todayISO,
        kisan_id: kisanId,
        crop_code: cropCode,
        old_bags: parsedOldBags,
        new_bags: parsedNewBags,
        bags: computedTotalBags,
        weight_qtl: computedWeightQtl,
        ...(hasRate ? {rate_per_qtl: editing!.rate_per_qtl, amount: nextAmount} : {}),
        ...(hasLabour
          ? {
              labour_group_id: editing!.labour_group_id,
              labour_group: editing!.labour_group,
              labour_rate: nextLabourRate,
              labour_amount: nextLabourAmount,
            }
          : {}),
        moisture_pct: Math.max(0, Number(moisturePct) || 0),
        vehicle_no: vehicleNo.trim().toUpperCase(),
        quality_note: qualityNote.trim(),
        status: computedStatus,
      });
      if (hasLabour) {
        await syncLabourWorkForAamad(activeFirm.id, savedAamad);
      }
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save aamad');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (row: Aamad) => {
    setPageError(null);
    const freshBolis = await db.list<Boli>('boli', activeFirm.id);
    const check = canDeleteAamadSlip(row.id, freshBolis);
    if (!check.allowed) {
      setPageError(`${row.slip_no}: ${at.deleteBlockedHasBoli} (${check.activeBoliCount})`);
      return;
    }
    await removeLabourWorkForAamad(activeFirm.id, row.id);
    await db.remove('aamad', row.id);
    await loadData();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{at.title}</h1>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-slate-500">
            <span>
              {activeFirm.name} · {formatDateIN(todayISO)}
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

        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>{at.add}</span>
        </button>
      </div>

      {pageError && (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800">
          <span>{pageError}</span>
          <button
            type="button"
            onClick={() => setPageError(null)}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-red-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Top Summary: Today's Totals + Crop-wise Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{at.todayBags}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatBagsLabel(todayStats.totalBags, lang)}
          </div>
          <div className="font-mono-num mt-0.5 text-xs text-slate-600">
            {at.oldShort}: {todayStats.totalOldBags} · {at.newShort}: {todayStats.totalNewBags}
          </div>
        </div>

        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{at.todayWeight}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {todayStats.totalWeight.toFixed(2)}
          </div>
        </div>

        {(['kanak', 'jhona', 'makki'] as CropCode[])
          .filter((code) => !isSingleCrop || code === crop)
          .map((code) => (
            <div key={code} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="text-xs font-semibold text-slate-600">{t.crops[code]}</div>
              <div className="font-mono-num mt-2 text-lg font-bold text-slate-900">
                {todayStats.byCrop[code].weight.toFixed(2)}{' '}
                <span className="text-xs font-medium text-slate-500">
                  {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                </span>
              </div>
              <div className="font-mono-num mt-0.5 text-xs text-slate-500">
                {formatBagsLabel(todayStats.byCrop[code].bags, lang)}
              </div>
            </div>
          ))}
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{at.fromDate}</label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{at.toDate}</label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{at.crop}</label>
            <select
              disabled={isSingleCrop}
              value={effectiveCropFilter}
              onChange={(e) => setCropFilter(e.target.value as CropCode | 'all')}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="all">{at.allCrops}</option>
              {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                <option key={c} value={c}>
                  {t.crops[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{at.kisan}</label>
            <select
              value={kisanFilter}
              onChange={(e) => setKisanFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
            >
              <option value="all">{at.allKisans}</option>
              {kisans.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.code} · {k.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{at.status}</label>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as AamadStatus | 'all')}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
              >
                <option value="all">{at.allStatus}</option>
                <option value="pending">{at.pending}</option>
                <option value="partly_sold">{t.boli.partlySold}</option>
                <option value="sold">{at.sold}</option>
                <option value="over_sold">{at.overSold}</option>
              </select>
              {hasActiveFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                    setCropFilter('all');
                    setKisanFilter('all');
                    setStatusFilter('all');
                  }}
                  title={at.clearFilters}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {!loading && filteredEntries.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
            <Scale className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">{at.emptyTitle}</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">{at.emptyDesc}</p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d]"
          >
            <Plus className="h-4 w-4" />
            <span>{at.add}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {filteredEntries.map((row) => {
              const k = kisanMap.get(row.kisan_id);
              const linkedParties = getLinkedPartiesForMain(allKisans, row.kisan_id);
              const weighedQtl = Number(row.weight_qtl) || 0;
              const slipBal = slipBalanceMap.get(row.id) || computeSlipBalance(row, boliRows, cropSettings);
              const soldQtl = slipBal.soldQtl;
              const ghataWadha = Math.round((weighedQtl - soldQtl) * 100) / 100;
              const {
                aamadOldBags: rowOldBags,
                aamadNewBags: rowNewBags,
                aamadBags: rowTotalBags,
                status: computedStatus,
                balanceBags: rowBalanceBags,
              } = slipBal;
              return (
                <div key={row.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <KisanAvatar
                        name={k?.name || '—'}
                        photoUrl={k ? photoMap.get(k.id) : undefined}
                        subtitle={k ? `${k.code}${k.village ? ` · ${k.village}` : ''}` : undefined}
                        size="md"
                        lang={lang}
                      />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-num font-bold text-[#166534]">
                            {row.slip_no}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{formatDateIN(row.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              computedStatus === 'over_sold'
                                ? 'rounded bg-red-100 px-1.5 py-0.5 font-bold text-red-700'
                                : computedStatus === 'sold'
                                  ? 'text-[#166534]'
                                  : 'text-amber-700'
                            }`}
                          >
                            {computedStatus === 'over_sold'
                              ? at.overSold
                              : computedStatus === 'sold'
                                ? at.sold
                                : computedStatus === 'partly_sold'
                                  ? t.boli.partlySold
                                  : at.pending}
                          </span>
                        </div>

                        <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                          {k ? k.name : '—'}
                        </h3>
                        <div className="text-xs text-slate-600">
                          {k ? `${k.code}${k.village ? ` · ${k.village}` : ''}` : '—'}
                          {formatMaskedAadhaar(k?.aadhaar_no) ? (
                            <span className="font-mono-num">
                              {' '}
                              · {formatMaskedAadhaar(k?.aadhaar_no)}
                            </span>
                          ) : null}
                        </div>
                        {linkedParties.length > 0 && (
                          <div className="mt-1 text-[11px] text-slate-600">
                            <span className="font-semibold">{at.linkedParties}:</span>{' '}
                            {linkedParties
                              .map((lp) => `${lp.name} (${getRelationLabel(lp.relation, lang)})`)
                              .join(', ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold text-slate-900">
                        {t.crops[row.crop_code]}
                      </div>
                      <div className="font-mono-num text-sm font-bold text-[#166534]">
                        {weighedQtl.toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                      </div>
                      <div className="font-mono-num text-xs font-semibold text-slate-700">
                        {formatBagsLabel(rowTotalBags, lang)}
                      </div>
                      <div className="font-mono-num text-[11px] text-slate-500">
                        {at.oldShort}: {rowOldBags} · {at.newShort}: {rowNewBags} · {t.boli.remaining}:{' '}
                        <span className={rowBalanceBags < 0 ? 'font-bold text-red-700' : ''}>
                          {rowBalanceBags}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-xs">
                    <div>
                      <span className="text-slate-500">{at.soldQtyTotal}: </span>
                      <span className="font-mono-num font-semibold text-slate-800">
                        {soldQtl.toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{at.ghataWadha}: </span>
                      <span
                        className={`font-mono-num font-bold ${
                          ghataWadha > 0.005
                            ? 'text-[#166534]'
                            : ghataWadha < -0.005
                              ? 'text-red-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {ghataWadha > 0.005
                          ? `+${ghataWadha.toFixed(2)} (${at.excessLabel})`
                          : ghataWadha < -0.005
                            ? `${ghataWadha.toFixed(2)} (${at.shortageLabel})`
                            : '0.00'}
                      </span>
                    </div>
                  </div>

                  {(row.moisture_pct > 0 || row.vehicle_no || row.quality_note) && (
                    <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                      {row.moisture_pct > 0 && (
                        <span className="font-mono-num">
                          {at.moisturePct}: {row.moisture_pct}%
                        </span>
                      )}
                      {row.vehicle_no && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{row.vehicle_no}</span>
                        </>
                      )}
                      {row.quality_note && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{row.quality_note}</span>
                        </>
                      )}
                    </div>
                  )}

                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleAamadSlipPdf(row, 'share')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-3 text-xs font-semibold text-white hover:bg-[#14532d]"
                    >
                      <MessageCircle className="h-4 w-4" />
                      <span>{t.pdfShare.shareWhatsApp}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAamadSlipPdf(row, 'download')}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-4 w-4 text-[#166534]" />
                      <span>{t.pdfShare.downloadPdf}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditForm(row)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Edit3 className="h-4 w-4 text-[#166534]" />
                      <span>{at.edit}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSoftDelete(row)}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>{t.kisan.deleteLabel}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 pl-5 pr-3">{at.slipNo}</th>
                    <th className="py-3.5 px-3">{at.date}</th>
                    <th className="py-3.5 px-3">{at.kisan}</th>
                    <th className="py-3.5 px-3">{at.crop}</th>
                    <th className="py-3.5 px-3 text-right">{at.oldBags}</th>
                    <th className="py-3.5 px-3 text-right">{at.newBags}</th>
                    <th className="py-3.5 px-3 text-right">{at.totalBags}</th>
                    <th className="py-3.5 px-3 text-right">{at.weightQtl}</th>
                    <th className="py-3.5 px-3 text-right">{at.soldQtyTotal}</th>
                    <th className="py-3.5 px-3 text-right">{at.ghataWadha}</th>
                    <th className="py-3.5 px-3">{at.vehicleNo}</th>
                    <th className="py-3.5 px-3">{at.status}</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((row) => {
                    const k = kisanMap.get(row.kisan_id);
                    const linkedParties = getLinkedPartiesForMain(allKisans, row.kisan_id);
                    const weighedQtl = Number(row.weight_qtl) || 0;
                    const slipBal = slipBalanceMap.get(row.id) || computeSlipBalance(row, boliRows, cropSettings);
                    const soldQtl = slipBal.soldQtl;
                    const ghataWadha = Math.round((weighedQtl - soldQtl) * 100) / 100;
                    const {
                      aamadOldBags: rowOldBags,
                      aamadNewBags: rowNewBags,
                      aamadBags: rowTotalBags,
                      status: computedStatus,
                      balanceBags: rowBalanceBags,
                    } = slipBal;
                    return (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="font-mono-num py-3.5 pl-5 pr-3 font-bold text-[#166534]">
                          {row.slip_no}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-slate-700">
                          {formatDateIN(row.date)}
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="flex items-start gap-2.5">
                            <KisanAvatar
                              name={k?.name || '—'}
                              photoUrl={k ? photoMap.get(k.id) : undefined}
                              subtitle={
                                k ? `${k.code}${k.village ? ` · ${k.village}` : ''}` : undefined
                              }
                              size="sm"
                              lang={lang}
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900">{k?.name || '—'}</div>
                              <div className="text-xs text-slate-500">
                                <span className="font-mono-num">{k?.code || '—'}</span>
                                {k?.village ? ` · ${k.village}` : ''}
                                {formatMaskedAadhaar(k?.aadhaar_no) ? (
                                  <span className="font-mono-num">
                                    {' '}
                                    · {formatMaskedAadhaar(k?.aadhaar_no)}
                                  </span>
                                ) : null}
                              </div>
                              {linkedParties.length > 0 && (
                                <div className="mt-0.5 max-w-[240px] text-[11px] text-slate-500">
                                  {at.linkedParties}:{' '}
                                  {linkedParties
                                    .map((lp) => `${lp.name} (${getRelationLabel(lp.relation, lang)})`)
                                    .join(', ')}
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-medium text-slate-800">
                          {t.crops[row.crop_code]}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-600">
                          {rowOldBags}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-600">
                          {rowNewBags}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                          <div>{formatBagsLabel(rowTotalBags, lang)}</div>
                          <div className={`text-[11px] ${rowBalanceBags < 0 ? 'font-bold text-red-700' : 'text-slate-500'}`}>
                            {t.boli.remaining}: {rowBalanceBags}
                          </div>
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                          {weighedQtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                          {soldQtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-bold">
                          <span
                            className={
                              ghataWadha > 0.005
                                ? 'text-[#166534]'
                                : ghataWadha < -0.005
                                  ? 'text-red-700'
                                  : 'text-slate-500'
                            }
                          >
                            {ghataWadha > 0.005
                              ? `+${ghataWadha.toFixed(2)}`
                              : ghataWadha < -0.005
                                ? ghataWadha.toFixed(2)
                                : '0.00'}
                          </span>
                        </td>
                        <td className="py-3.5 px-3">
                          <div className="font-mono-num text-slate-700">{row.vehicle_no || '—'}</div>
                          {row.moisture_pct > 0 && (
                            <div className="font-mono-num text-xs text-slate-500">
                              {Number(row.moisture_pct).toFixed(1)}%
                            </div>
                          )}
                          {row.quality_note && (
                            <div className="max-w-[160px] truncate text-xs text-slate-500">
                              {row.quality_note}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`text-xs font-semibold ${
                              computedStatus === 'over_sold'
                                ? 'inline-block rounded bg-red-100 px-2 py-0.5 font-bold text-red-700'
                                : computedStatus === 'sold'
                                  ? 'text-[#166534]'
                                  : 'text-amber-700'
                            }`}
                          >
                            {computedStatus === 'over_sold'
                              ? at.overSold
                              : computedStatus === 'sold'
                                ? at.sold
                                : computedStatus === 'partly_sold'
                                  ? t.boli.partlySold
                                  : at.pending}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 pr-5 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleAamadSlipPdf(row, 'share')}
                              title={t.pdfShare.shareWhatsApp}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                            >
                              <MessageCircle className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleAamadSlipPdf(row, 'download')}
                              title={t.pdfShare.downloadPdf}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-[#166534] hover:bg-slate-50"
                            >
                              <Download className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(row)}
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              {t.kisan.edit.split(' ')[0]}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSoftDelete(row)}
                              aria-label={t.kisan.deleteLabel}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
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
          </div>
        </>
      )}

      {/* Add / Edit Aamad Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editing ? at.edit : at.add}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeFirm.name} · <span className="font-mono-num font-bold">{slipNo}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.slipNo}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={slipNo}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-bold text-[#166534]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              {/* Searchable Kisan Selector */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {at.kisan} *
                </label>
                {kisans.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {at.noKisansWarning}
                  </div>
                ) : (
                  <KisanTypeAheadSelect
                    lang={lang}
                    options={kisanTypeAheadOptions}
                    value={kisanId}
                    onChange={setKisanId}
                    photoMap={photoMap}
                    placeholder={at.searchKisan}
                  />
                )}
              </div>

              {/* Crop Selection from Firm Settings */}
              <div>
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <label className="text-sm font-medium text-slate-700">{at.crop} *</label>
                  {!editing && isSingleCrop && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534]">
                      <Lock className="h-3 w-3" />
                      <span>{t.cropSelector.lockedHint}</span>
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {availableCrops.map((c) => {
                    const lockedByHeader = !editing && isSingleCrop;
                    return (
                      <button
                        key={c}
                        type="button"
                        disabled={lockedByHeader && cropCode !== c}
                        onClick={() => {
                          if (!lockedByHeader) {
                            const nextWeightKg = getCropBagWeightKg(cropSettings, c);
                            if (nextWeightKg === null && isAutoWeight) {
                              setWeightQtl(
                                computedWeightQtl > 0 ? computedWeightQtl.toFixed(2) : ''
                              );
                            }
                            setCropCode(c);
                          }
                        }}
                        className={`min-h-[48px] rounded-xl border px-3 py-2 text-sm font-semibold transition-colors ${
                          cropCode === c
                            ? 'border-[#166534] bg-[#166534] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-45'
                        }`}
                      >
                        {t.crops[c]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Old Bags + New Bags (Jute) + Total Bags */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.oldBags}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={oldBags}
                    onChange={(e) => setOldBags(e.target.value)}
                    placeholder="0"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.newBags}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={newBags}
                    onChange={(e) => setNewBags(e.target.value)}
                    placeholder="0"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.totalBags}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={formatBagsLabel(computedTotalBags, lang)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-bold text-[#166534]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.weightQtl}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    readOnly={isAutoWeight}
                    value={isAutoWeight ? computedWeightQtl.toFixed(2) : weightQtl}
                    onChange={(e) => {
                      if (!isAutoWeight) setWeightQtl(e.target.value);
                    }}
                    placeholder="0.00"
                    className={`font-mono-num min-h-[48px] w-full rounded-xl border px-4 text-base focus:outline-none ${
                      isAutoWeight
                        ? 'border-emerald-200 bg-emerald-50/60 font-bold text-[#166534]'
                        : 'border-slate-300 bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                    }`}
                  />
                  <p className="mt-1 text-xs text-slate-500">
                    {isAutoWeight
                      ? at.autoWeightHint
                          .replace('{total}', String(computedTotalBags))
                          .replace('{kg}', String(activeBagWeightKg))
                      : at.manualWeightHint}
                  </p>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.moisturePct}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.1"
                    value={moisturePct}
                    onChange={(e) => setMoisturePct(e.target.value)}
                    placeholder="12.0"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.vehicleNo}
                  </label>
                  <input
                    type="text"
                    value={vehicleNo}
                    onChange={(e) => setVehicleNo(e.target.value.toUpperCase())}
                    placeholder="PB10AB1234"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base uppercase text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {at.status}
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(['pending', 'sold'] as AamadStatus[]).map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatus(st)}
                        className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                          status === st
                            ? 'border-[#166534] bg-[#166534] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {st === 'pending' ? at.pending : at.sold}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {at.qualityNote}
                </label>
                <input
                  type="text"
                  value={qualityNote}
                  onChange={(e) => setQualityNote(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਸਾਫ਼ ਦਾਣਾ / ਸੁੱਕਾ' : 'Clean grain / dry'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || kisans.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
