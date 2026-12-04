import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Building2,
  Download,
  Edit3,
  FileText,
  Gavel,
  MessageCircle,
  Plus,
  Power,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {
  computeNextAamadStatus,
  computeSlipBalance,
  getBoliBagsSplit,
  validateBoliAgainstSlip,
} from '../lib/balance';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  formatPartyLabel,
  getMainKisans,
  getPartiesForMain,
  isLinkedParty,
  resolveMainKisanId,
  resolvePartyAndMain,
} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildBoliSlipHtml, buildJFormSlipHtml} from '../lib/slipHtml';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import type {
  Aamad,
  AamadStatus,
  Boli,
  Buyer,
  BuyerType,
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  JForm,
  Kisan,
  Lang,
  Lifting,
} from '../types/mandi';

interface BoliViewProps {
  lang: Lang;
  activeFirm: Firm;
  cropSettings: FirmCropSetting[];
  initialTab?: 'boli' | 'jform';
  settings?: FirmSettings | null;
}

type BoliTab = 'boli' | 'jform' | 'buyers';

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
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

interface DraftPurchaseRow {
  rowKey: string;
  party_kisan_id: string;
  buyer_id: string;
  rate_per_qtl: string;
  weight_qtl: string;
  bags: string;
}

export const BoliView: React.FC<BoliViewProps> = ({
  lang,
  activeFirm,
  cropSettings,
  initialTab = 'boli',
  settings,
}) => {
  const t = TEXT[lang];
  const bt = t.boli;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const effectiveCropFilter = isSingleCrop ? crop : 'all';
  const todayISO = getTodayISO();

  const [activeTab, setActiveTab] = useState<BoliTab>(initialTab);
  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const [loading, setLoading] = useState(true);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jforms, setJforms] = useState<JForm[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());

  // Filters for Boli & J-Form lists
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cropFilter, setCropFilter] = useState<CropCode | 'all'>(effectiveCropFilter);
  const [buyerFilter, setBuyerFilter] = useState('all');
  const [kisanFilter, setKisanFilter] = useState('all');

  const resolvedCropFilter = isSingleCrop ? crop : cropFilter;

  // Buyer Modal
  const [buyerModalOpen, setBuyerModalOpen] = useState(false);
  const [editingBuyer, setEditingBuyer] = useState<Buyer | null>(null);
  const [buyerName, setBuyerName] = useState('');
  const [buyerType, setBuyerType] = useState<BuyerType>('private_buyer');
  const [buyerMobile, setBuyerMobile] = useState('');
  const [buyerActive, setBuyerActive] = useState(true);
  const [savingBuyer, setSavingBuyer] = useState(false);
  const [buyerError, setBuyerError] = useState<string | null>(null);
  const [buyerTabError, setBuyerTabError] = useState<string | null>(null);
  const [buyerTypeFilter, setBuyerTypeFilter] = useState<'all' | BuyerType>('all');
  const [usedBuyerIds, setUsedBuyerIds] = useState<Set<string>>(() => new Set());

  // Boli Modal (multi-row purchase on Add, single-row on Edit)
  const [boliModalOpen, setBoliModalOpen] = useState(false);
  const [editingBoli, setEditingBoli] = useState<Boli | null>(null);
  const [boliDate, setBoliDate] = useState(todayISO);
  const [slipSearch, setSlipSearch] = useState('');
  const [boliAamadId, setBoliAamadId] = useState('');
  const [purchaseRows, setPurchaseRows] = useState<DraftPurchaseRow[]>([]);
  const [confirmExcessQtl, setConfirmExcessQtl] = useState(false);
  const [savingBoli, setSavingBoli] = useState(false);
  const [boliError, setBoliError] = useState<string | null>(null);

  // J-Form Edit Modal
  const [jformModalOpen, setJformModalOpen] = useState(false);
  const [editingJform, setEditingJform] = useState<JForm | null>(null);
  const [jfNo, setJfNo] = useState('');
  const [jfDate, setJfDate] = useState(todayISO);
  const [jfKisanId, setJfKisanId] = useState('');
  const [jfPartyId, setJfPartyId] = useState('');
  const [jfCrop, setJfCrop] = useState<CropCode>('kanak');
  const [jfBags, setJfBags] = useState('');
  const [jfWeight, setJfWeight] = useState('');
  const [jfRate, setJfRate] = useState('');
  const [jfAmount, setJfAmount] = useState('');
  const [jfRemarks, setJfRemarks] = useState('');
  const [savingJform, setSavingJform] = useState(false);
  const [jformError, setJformError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        buyerRows,
        boliRows,
        jformRows,
        aamadRows,
        kisanRows,
        pMap,
        allSeasonBolis,
        allSeasonLiftings,
      ] = await Promise.all([
        db.list<Buyer>('buyers', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
        db.getPhotoMap(activeFirm.id),
        db.list<Boli>('boli', activeFirm.id, {seasonYear: 'ALL'}),
        db.list<Lifting>('lifting', activeFirm.id, {seasonYear: 'ALL'}),
      ]);
      const usedSet = new Set<string>();
      for (const b of allSeasonBolis) {
        if (b.buyer_id) usedSet.add(b.buyer_id);
      }
      for (const l of allSeasonLiftings) {
        if (l.buyer_id) usedSet.add(l.buyer_id);
      }
      setUsedBuyerIds(usedSet);
      setBuyers(buyerRows);
      setBoliList(
        [...boliRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setJforms(
        [...jformRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.jform_no.localeCompare(a.jform_no)
        )
      );
      setAamadList(
        [...aamadRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.slip_no.localeCompare(a.slip_no)
        )
      );
      setKisans(kisanRows);
      setPhotoMap(pMap);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);
  const activeBuyers = useMemo(() => buyers.filter((b) => b.is_active), [buyers]);
  const mainKisans = useMemo(() => getMainKisans(kisans), [kisans]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const aamadMap = useMemo(() => new Map(aamadList.map((a) => [a.id, a])), [aamadList]);
  const jformByBoliMap = useMemo(
    () => new Map(jforms.map((jf) => [jf.boli_id, jf])),
    [jforms]
  );
  const boliByIdMap = useMemo(() => new Map(boliList.map((b) => [b.id, b])), [boliList]);

  const commissionByCrop = useMemo(() => {
    const map = new Map<CropCode, number>();
    for (const c of cropSettings) {
      map.set(c.crop_code, Number(c.commission_per_quintal) || 0);
    }
    return map;
  }, [cropSettings]);

  // Helper: remaining qtl & bags for each Aamad slip via src/lib/balance.ts
  const getSlipRemaining = useCallback(
    (slip: Aamad, excludeBoliId?: string) => {
      const bal = computeSlipBalance(slip, boliList, cropSettings, {
        excludeBoliIds: excludeBoliId ? new Set([excludeBoliId]) : undefined,
      });
      const remQtl =
        bal.balanceQtl !== null
          ? Math.max(0, bal.balanceQtl)
          : Math.max(0, round2((Number(slip.weight_qtl) || 0) - bal.soldQtl));
      return {
        remQtl,
        remBags: bal.remBags,
        balanceBags: bal.balanceBags,
        aamadBags: bal.aamadBags,
        soldBags: bal.soldBags,
        status: bal.status,
      };
    },
    [boliList, cropSettings]
  );

  // Recompute Aamad status via src/lib/balance.ts (pending / partly_sold / sold / over_sold)
  const syncAamadStatuses = useCallback(
    async (affectedAamadIds: string[]) => {
      const uniqueIds = Array.from(new Set(affectedAamadIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;

      const [latestBoli, latestAamad] = await Promise.all([
        db.list<Boli>('boli', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);

      for (const aid of uniqueIds) {
        const slip = latestAamad.find((a) => a.id === aid);
        if (!slip || slip.is_deleted) continue;

        const nextStatus: AamadStatus = computeNextAamadStatus(slip, latestBoli, cropSettings);

        if (slip.status !== nextStatus) {
          await db.save<Aamad>('aamad', {
            id: slip.id,
            firm_id: activeFirm.id,
            status: nextStatus,
          });
        }
      }
    },
    [activeFirm.id, cropSettings]
  );

  // Today's totals cards (Today's Qtl, Amount, Commission)
  const todayStats = useMemo(() => {
    let qtl = 0;
    let amount = 0;
    let commission = 0;
    for (const b of boliList) {
      if (b.date === todayISO && (!isSingleCrop || b.crop_code === crop)) {
        qtl += Number(b.weight_qtl) || 0;
        amount += Number(b.total_amount) || 0;
        commission += Number(b.commission_amount) || 0;
      }
    }
    return {
      qtl: round2(qtl),
      amount: round2(amount),
      commission: round2(commission),
    };
  }, [boliList, todayISO, crop, isSingleCrop]);

  // Filtered Boli list
  const filteredBoli = useMemo(() => {
    return boliList.filter((b) => {
      if (fromDate && b.date < fromDate) return false;
      if (toDate && b.date > toDate) return false;
      if (resolvedCropFilter !== 'all' && b.crop_code !== resolvedCropFilter) return false;
      if (buyerFilter !== 'all' && b.buyer_id !== buyerFilter) return false;
      if (kisanFilter !== 'all') {
        const effMain = resolveMainKisanId(b.party_kisan_id || b.kisan_id, kisanMap);
        if (b.kisan_id !== kisanFilter && effMain !== kisanFilter) return false;
      }
      return true;
    });
  }, [boliList, fromDate, toDate, resolvedCropFilter, buyerFilter, kisanFilter, kisanMap]);

  // Filtered J-Forms list
  const filteredJforms = useMemo(() => {
    return jforms.filter((jf) => {
      if (fromDate && jf.date < fromDate) return false;
      if (toDate && jf.date > toDate) return false;
      if (resolvedCropFilter !== 'all' && jf.crop_code !== resolvedCropFilter) return false;
      if (kisanFilter !== 'all') {
        const effMain = resolveMainKisanId(jf.party_kisan_id || jf.kisan_id, kisanMap);
        if (jf.kisan_id !== kisanFilter && effMain !== kisanFilter) return false;
      }
      return true;
    });
  }, [jforms, fromDate, toDate, resolvedCropFilter, kisanFilter, kisanMap]);

  const hasFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    (!isSingleCrop && cropFilter !== 'all') ||
    buyerFilter !== 'all' ||
    kisanFilter !== 'all';

  // Matching Aamad slips for Boli form selector
  const selectableSlips = useMemo(() => {
    const q = slipSearch.trim().toLowerCase();
    return aamadList
      .filter((slip) => !slip.is_deleted)
      .map((slip) => {
        const rem = getSlipRemaining(slip, editingBoli?.id);
        return {slip, ...rem};
      })
      .filter(({slip, remQtl, balanceBags, aamadBags}) => {
        // Keep current slip in edit mode, otherwise filter by header crop & remaining bags/weight
        const isCurrentEdit = editingBoli?.aamad_id === slip.id;
        if (!isCurrentEdit && isSingleCrop && slip.crop_code !== crop) {
          return false;
        }
        const hasPendingBags = balanceBags > 0;
        const hasPendingManualWeight = aamadBags === 0 && remQtl > 0.001;
        if (!isCurrentEdit && !hasPendingBags && !hasPendingManualWeight) {
          return false;
        }
        if (!q) return true;
        const k = kisanMap.get(slip.kisan_id);
        return (
          slip.slip_no.toLowerCase().includes(q) ||
          t.crops[slip.crop_code].toLowerCase().includes(q) ||
          (k?.name.toLowerCase().includes(q) ?? false) ||
          (k?.code.toLowerCase().includes(q) ?? false) ||
          (k?.village.toLowerCase().includes(q) ?? false)
        );
      });
  }, [aamadList, crop, isSingleCrop, editingBoli, getSlipRemaining, kisanMap, slipSearch, t.crops]);

  // --- Buyer Modal Handlers ---
  const openAddBuyer = () => {
    setBuyerError(null);
    setEditingBuyer(null);
    setBuyerName('');
    setBuyerType('private_buyer');
    setBuyerMobile('');
    setBuyerActive(true);
    setBuyerModalOpen(true);
  };

  const openEditBuyer = (b: Buyer) => {
    setBuyerError(null);
    setEditingBuyer(b);
    setBuyerName(b.name);
    setBuyerType(b.type);
    setBuyerMobile(b.mobile);
    setBuyerActive(b.is_active);
    setBuyerModalOpen(true);
  };

  const handleSaveBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyerName.trim()) {
      setBuyerError(
        lang === 'pa' ? 'ਖਰੀਦਦਾਰ ਜਾਂ ਏਜੰਸੀ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Buyer or agency name is required.'
      );
      return;
    }
    setSavingBuyer(true);
    setBuyerError(null);
    try {
      await db.save<Buyer>('buyers', {
        id: editingBuyer?.id,
        firm_id: activeFirm.id,
        name: buyerName.trim(),
        type: buyerType,
        mobile: buyerMobile.trim(),
        is_active: buyerActive,
      });
      setBuyerModalOpen(false);
      await loadData();
    } catch (err) {
      setBuyerError(err instanceof Error ? err.message : 'Failed to save buyer');
    } finally {
      setSavingBuyer(false);
    }
  };

  const handleToggleBuyerActive = async (b: Buyer) => {
    await db.save<Buyer>('buyers', {
      id: b.id,
      firm_id: activeFirm.id,
      is_active: !b.is_active,
    });
    await loadData();
  };

  const handleDeleteBuyer = async (b: Buyer) => {
    setBuyerTabError(null);
    if (usedBuyerIds.has(b.id)) {
      setBuyerTabError(bt.buyerInUseError);
      return;
    }
    try {
      await db.remove('buyers', b.id);
      await loadData();
    } catch {
      setBuyerTabError(bt.buyerInUseError);
    }
  };

  // --- Boli Modal Handlers ---
  const openAddBoli = () => {
    setBoliError(null);
    setEditingBoli(null);
    setBoliDate(todayISO);
    setSlipSearch('');
    setConfirmExcessQtl(false);

    const firstSlipEntry = aamadList
      .filter((slip) => !slip.is_deleted && (!isSingleCrop || slip.crop_code === crop))
      .map((slip) => ({slip, ...getSlipRemaining(slip)}))
      .find(
        (item) =>
          item.balanceBags > 0 || (item.aamadBags === 0 && item.remQtl > 0.001)
      );

    const defaultBuyerId = activeBuyers[0]?.id || buyers[0]?.id || '';
    setBoliAamadId(firstSlipEntry?.slip.id || '');
    setPurchaseRows([
      {
        rowKey: `row-${Date.now()}-0`,
        party_kisan_id: firstSlipEntry?.slip.kisan_id || '',
        buyer_id: defaultBuyerId,
        rate_per_qtl: '',
        weight_qtl: firstSlipEntry ? String(firstSlipEntry.remQtl) : '',
        bags: firstSlipEntry ? String(firstSlipEntry.remBags) : '',
      },
    ]);
    setBoliModalOpen(true);
  };

  const openEditBoli = (row: Boli) => {
    setBoliError(null);
    setEditingBoli(row);
    setBoliDate(row.date);
    setSlipSearch('');
    setConfirmExcessQtl(false);
    setBoliAamadId(row.aamad_id);
    const existingBags = getBoliBagsSplit(row).totalBags;
    setPurchaseRows([
      {
        rowKey: row.id,
        party_kisan_id: row.party_kisan_id || row.kisan_id,
        buyer_id: row.buyer_id,
        rate_per_qtl: String(row.rate_per_qtl),
        weight_qtl: String(row.weight_qtl),
        bags: String(existingBags),
      },
    ]);
    setBoliModalOpen(true);
  };

  const handleBoliSlipChange = (nextSlipId: string) => {
    setBoliAamadId(nextSlipId);
    setConfirmExcessQtl(false);
    const slip = aamadMap.get(nextSlipId);
    if (slip) {
      const rem = getSlipRemaining(slip, editingBoli?.id);
      const allowedIds = new Set(getPartiesForMain(kisans, slip.kisan_id).map((p) => p.id));
      setPurchaseRows((prev) =>
        prev.map((r, idx) => ({
          ...r,
          party_kisan_id: allowedIds.has(r.party_kisan_id) ? r.party_kisan_id : slip.kisan_id,
          weight_qtl: idx === 0 && !editingBoli ? String(rem.remQtl) : r.weight_qtl,
          bags: idx === 0 && !editingBoli ? String(rem.remBags) : r.bags,
        }))
      );
    }
  };

  const selectedSlip = boliAamadId ? aamadMap.get(boliAamadId) : undefined;
  const selectedSlipKisan = selectedSlip ? kisanMap.get(selectedSlip.kisan_id) : undefined;
  const allowedParties = useMemo(
    () => (selectedSlip ? getPartiesForMain(kisans, selectedSlip.kisan_id) : []),
    [kisans, selectedSlip]
  );
  const selectedSlipRemaining = selectedSlip
    ? getSlipRemaining(selectedSlip, editingBoli?.id)
    : {remQtl: 0, remBags: 0, balanceBags: 0, aamadBags: 0, soldBags: 0, status: 'pending' as AamadStatus};

  const alreadySoldOtherQtl = useMemo(() => {
    if (!selectedSlip) return 0;
    return round2(
      boliList
        .filter((b) => b.aamad_id === selectedSlip.id && b.id !== editingBoli?.id)
        .reduce((sum, b) => sum + (Number(b.weight_qtl) || 0), 0)
    );
  }, [boliList, selectedSlip, editingBoli?.id]);

  const addPurchaseRow = () => {
    if (!selectedSlip) return;
    const prevLast = purchaseRows[purchaseRows.length - 1];
    const currentDraftQtl = purchaseRows.reduce((s, r) => s + Math.max(0, Number(r.weight_qtl) || 0), 0);
    const remainingForNext = Math.max(0, round2(selectedSlipRemaining.remQtl - currentDraftQtl));
    const defaultParty =
      allowedParties.find((p) => p.id !== prevLast?.party_kisan_id)?.id ||
      selectedSlip.kisan_id;
    setConfirmExcessQtl(false);
    setPurchaseRows((prev) => [
      ...prev,
      {
        rowKey: `row-${Date.now()}-${prev.length}`,
        party_kisan_id: defaultParty,
        buyer_id: prevLast?.buyer_id || activeBuyers[0]?.id || buyers[0]?.id || '',
        rate_per_qtl: prevLast?.rate_per_qtl || '',
        weight_qtl: remainingForNext > 0 ? String(remainingForNext) : '',
        bags: '',
      },
    ]);
  };

  const updatePurchaseRow = (rowKey: string, patch: Partial<DraftPurchaseRow>) => {
    if (patch.weight_qtl !== undefined) {
      setConfirmExcessQtl(false);
    }
    setPurchaseRows((prev) =>
      prev.map((r) => (r.rowKey === rowKey ? {...r, ...patch} : r))
    );
  };

  const removePurchaseRow = (rowKey: string) => {
    setConfirmExcessQtl(false);
    setPurchaseRows((prev) => (prev.length <= 1 ? prev : prev.filter((r) => r.rowKey !== rowKey)));
  };

  // Live Boli calculations across all draft purchase rows (No market fee or RDF)
  const boliCalc = useMemo(() => {
    const cropCode = selectedSlip?.crop_code || editingBoli?.crop_code || 'kanak';
    const commRate = commissionByCrop.get(cropCode) ?? 0;
    let draftQtl = 0;
    let draftBags = 0;
    let totalAmount = 0;
    let commissionAmount = 0;
    for (const r of purchaseRows) {
      const rate = Math.max(0, Number(r.rate_per_qtl) || 0);
      const weight = Math.max(0, Number(r.weight_qtl) || 0);
      const bags = Math.max(0, Math.round(Number(r.bags) || 0));
      draftQtl += weight;
      draftBags += bags;
      totalAmount += round2(rate * weight);
      commissionAmount += round2(commRate * weight);
    }
    draftQtl = round2(draftQtl);
    totalAmount = round2(totalAmount);
    commissionAmount = round2(commissionAmount);
    const netForKisan = round2(totalAmount - commissionAmount);
    const weighedQtl = Number(selectedSlip?.weight_qtl) || 0;
    const totalPurchasedQtl = round2(alreadySoldOtherQtl + draftQtl);
    const isExcessQtl = weighedQtl > 0 && totalPurchasedQtl > weighedQtl + 0.001;
    return {
      commRate,
      draftQtl,
      draftBags,
      totalAmount,
      commissionAmount,
      netForKisan,
      weighedQtl,
      totalPurchasedQtl,
      isExcessQtl,
    };
  }, [purchaseRows, selectedSlip, editingBoli, commissionByCrop, alreadySoldOtherQtl]);

  const handleSaveBoli = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSlip) {
      setBoliError(bt.needSlipWarning);
      return;
    }
    if (purchaseRows.length === 0) {
      setBoliError(bt.needBuyerWarning);
      return;
    }

    const allowedIdSet = new Set(allowedParties.map((p) => p.id));
    for (const r of purchaseRows) {
      if (!r.buyer_id) {
        setBoliError(bt.needBuyerWarning);
        return;
      }
      if (!r.party_kisan_id || !allowedIdSet.has(r.party_kisan_id)) {
        setBoliError(
          lang === 'pa'
            ? 'ਕਿਰਪਾ ਕਰਕੇ ਇਸ ਕਿਸਾਨ ਜਾਂ ਉਸਦੀ ਜੁੜੀ ਪਾਰਟੀ ਦੀ ਚੋਣ ਕਰੋ।'
            : 'Please select the main kisan or one of his linked parties.'
        );
        return;
      }
      const rate = Math.max(0, Number(r.rate_per_qtl) || 0);
      const weight = Math.max(0, Number(r.weight_qtl) || 0);
      if (rate <= 0 || weight <= 0) {
        setBoliError(
          lang === 'pa'
            ? 'ਹਰ ਕਤਾਰ ਵਿੱਚ ਰੇਟ ਅਤੇ ਵਜ਼ਨ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।'
            : 'Enter rate and weight greater than 0 in every row.'
        );
        return;
      }
    }

    const effectiveBoliDate = boliDate || todayISO;
    const totalCandidateBags = purchaseRows.reduce(
      (sum, r) => sum + Math.max(0, Math.round(Number(r.bags) || 0)),
      0
    );
    const excludeIds = editingBoli ? new Set([editingBoli.id]) : undefined;
    const bagDateCheck = validateBoliAgainstSlip({
      slip: selectedSlip,
      boliDate: effectiveBoliDate,
      candidateBags: totalCandidateBags,
      existingBolis: boliList,
      excludeBoliIds: excludeIds,
    });
    if (!bagDateCheck.valid) {
      if (bagDateCheck.code === 'date_before_aamad') {
        setBoliError(
          `${bt.boliDateBeforeAamadErr} (${formatDateIN(selectedSlip.date)})`
        );
      } else {
        setBoliError(
          `${bt.exceedsAamadBagsErr} (${bagDateCheck.alreadySoldBags + totalCandidateBags} / ${bagDateCheck.aamadBags})`
        );
      }
      return;
    }

    if (boliCalc.isExcessQtl && !confirmExcessQtl) {
      setBoliError(bt.excessQtlWarningTitle);
      return;
    }

    setSavingBoli(true);
    setBoliError(null);
    try {
      const [freshBolis, freshAamads] = await Promise.all([
        db.list<Boli>('boli', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);
      const freshSlip = freshAamads.find((a) => a.id === selectedSlip.id && !a.is_deleted);
      if (!freshSlip) {
        setBoliError(bt.needSlipWarning);
        setSavingBoli(false);
        return;
      }
      const freshValidation = validateBoliAgainstSlip({
        slip: freshSlip,
        boliDate: effectiveBoliDate,
        candidateBags: totalCandidateBags,
        existingBolis: freshBolis,
        excludeBoliIds: excludeIds,
      });
      if (!freshValidation.valid) {
        setBoliError(
          freshValidation.code === 'date_before_aamad'
            ? `${bt.boliDateBeforeAamadErr} (${formatDateIN(freshSlip.date)})`
            : `${bt.exceedsAamadBagsErr} (${freshValidation.alreadySoldBags + totalCandidateBags} / ${freshValidation.aamadBags})`
        );
        setSavingBoli(false);
        await loadData();
        return;
      }

      const previousAamadId = editingBoli?.aamad_id;
      const commRate = commissionByCrop.get(freshSlip.crop_code) ?? 0;

      if (editingBoli) {
        const row = purchaseRows[0];
        const parsedRate = Math.max(0, Number(row.rate_per_qtl) || 0);
        const parsedWeight = Math.max(0, Number(row.weight_qtl) || 0);
        const parsedBags = Math.max(0, Math.round(Number(row.bags) || 0));
        const totalAmount = round2(parsedRate * parsedWeight);
        const commissionAmount = round2(commRate * parsedWeight);
        const netForKisan = round2(totalAmount - commissionAmount);

        const prevSplit = getBoliBagsSplit(editingBoli);
        const keepExistingSplit =
          parsedBags === prevSplit.totalBags &&
          (editingBoli.old_bags !== undefined || editingBoli.new_bags !== undefined);
        const nextOldBags = keepExistingSplit ? prevSplit.oldBags : 0;
        const nextNewBags = keepExistingSplit ? prevSplit.newBags : parsedBags;

        const savedBoli = await db.save<Boli>('boli', {
          id: editingBoli.id,
          firm_id: activeFirm.id,
          date: effectiveBoliDate,
          aamad_id: freshSlip.id,
          kisan_id: freshSlip.kisan_id,
          party_kisan_id: row.party_kisan_id,
          crop_code: freshSlip.crop_code,
          buyer_id: row.buyer_id,
          rate_per_qtl: parsedRate,
          weight_qtl: parsedWeight,
          bags: parsedBags,
          old_bags: nextOldBags,
          new_bags: nextNewBags,
          total_amount: totalAmount,
          commission_rate: commRate,
          commission_amount: commissionAmount,
          net_for_kisan: netForKisan,
        });

        const existingJform = jforms.find((jf) => jf.boli_id === savedBoli.id);
        if (existingJform) {
          await db.save<JForm>('jforms', {
            id: existingJform.id,
            firm_id: activeFirm.id,
            date: savedBoli.date,
            kisan_id: savedBoli.kisan_id,
            party_kisan_id: savedBoli.party_kisan_id,
            crop_code: savedBoli.crop_code,
            bags: savedBoli.bags,
            old_bags: nextOldBags,
            new_bags: nextNewBags,
            weight_qtl: savedBoli.weight_qtl,
            rate_per_qtl: savedBoli.rate_per_qtl,
            amount: savedBoli.total_amount,
          });
        } else {
          const allJformsIncludingDeleted = await db.list<JForm>('jforms', activeFirm.id, {
            includeDeleted: true,
          });
          const nextNum = getMaxJFormNumber(allJformsIncludingDeleted) + 1;
          await db.save<JForm>('jforms', {
            firm_id: activeFirm.id,
            jform_no: `J${String(nextNum).padStart(4, '0')}`,
            boli_id: savedBoli.id,
            date: savedBoli.date,
            kisan_id: savedBoli.kisan_id,
            party_kisan_id: savedBoli.party_kisan_id,
            crop_code: savedBoli.crop_code,
            bags: savedBoli.bags,
            old_bags: nextOldBags,
            new_bags: nextNewBags,
            weight_qtl: savedBoli.weight_qtl,
            rate_per_qtl: savedBoli.rate_per_qtl,
            amount: savedBoli.total_amount,
            remarks: '',
          });
        }
      } else {
        const allJformsIncludingDeleted = await db.list<JForm>('jforms', activeFirm.id, {
          includeDeleted: true,
        });
        let nextNum = getMaxJFormNumber(allJformsIncludingDeleted) + 1;

        for (const row of purchaseRows) {
          const parsedRate = Math.max(0, Number(row.rate_per_qtl) || 0);
          const parsedWeight = Math.max(0, Number(row.weight_qtl) || 0);
          const parsedBags = Math.max(0, Math.round(Number(row.bags) || 0));
          const totalAmount = round2(parsedRate * parsedWeight);
          const commissionAmount = round2(commRate * parsedWeight);
          const netForKisan = round2(totalAmount - commissionAmount);

          const savedBoli = await db.save<Boli>('boli', {
            firm_id: activeFirm.id,
            date: effectiveBoliDate,
            aamad_id: freshSlip.id,
            kisan_id: freshSlip.kisan_id,
            party_kisan_id: row.party_kisan_id,
            crop_code: freshSlip.crop_code,
            buyer_id: row.buyer_id,
            rate_per_qtl: parsedRate,
            weight_qtl: parsedWeight,
            bags: parsedBags,
            old_bags: 0,
            new_bags: parsedBags,
            total_amount: totalAmount,
            commission_rate: commRate,
            commission_amount: commissionAmount,
            net_for_kisan: netForKisan,
          });

          await db.save<JForm>('jforms', {
            firm_id: activeFirm.id,
            jform_no: `J${String(nextNum).padStart(4, '0')}`,
            boli_id: savedBoli.id,
            date: savedBoli.date,
            kisan_id: savedBoli.kisan_id,
            party_kisan_id: savedBoli.party_kisan_id,
            crop_code: savedBoli.crop_code,
            bags: savedBoli.bags,
            old_bags: 0,
            new_bags: parsedBags,
            weight_qtl: savedBoli.weight_qtl,
            rate_per_qtl: savedBoli.rate_per_qtl,
            amount: savedBoli.total_amount,
            remarks: '',
          });
          nextNum += 1;
        }
      }

      await syncAamadStatuses([previousAamadId || '', freshSlip.id]);
      setBoliModalOpen(false);
      await loadData();
    } catch (err) {
      setBoliError(err instanceof Error ? err.message : 'Failed to save boli');
    } finally {
      setSavingBoli(false);
    }
  };

  const handleDeleteBoli = async (row: Boli) => {
    await db.remove('boli', row.id);
    const linkedJform = jforms.find((jf) => jf.boli_id === row.id);
    if (linkedJform) {
      await db.remove('jforms', linkedJform.id);
    }
    await syncAamadStatuses([row.aamad_id]);
    await loadData();
  };

  // --- J-Form Edit Modal Handlers ---
  const openEditJform = (jf: JForm) => {
    setJformError(null);
    setEditingJform(jf);
    setJfNo(jf.jform_no);
    setJfDate(jf.date);
    const linkedBoli = boliByIdMap.get(jf.boli_id);
    const {mainKisan, partyKisan} = resolvePartyAndMain(
      kisanMap,
      jf.kisan_id,
      jf.party_kisan_id || linkedBoli?.party_kisan_id
    );
    const resolvedMainId = mainKisan?.id || jf.kisan_id;
    setJfKisanId(resolvedMainId);
    setJfPartyId(partyKisan?.id || resolvedMainId);
    setJfCrop(jf.crop_code);
    setJfBags(String(jf.bags));
    setJfWeight(String(jf.weight_qtl));
    setJfRate(String(jf.rate_per_qtl));
    setJfAmount(String(jf.amount));
    setJfRemarks(jf.remarks || '');
    setJformModalOpen(true);
  };

  const handleJfWeightChange = (val: string) => {
    setJfWeight(val);
    const w = Math.max(0, Number(val) || 0);
    const r = Math.max(0, Number(jfRate) || 0);
    setJfAmount(String(round2(w * r)));
  };

  const handleJfRateChange = (val: string) => {
    setJfRate(val);
    const w = Math.max(0, Number(jfWeight) || 0);
    const r = Math.max(0, Number(val) || 0);
    setJfAmount(String(round2(w * r)));
  };

  const handleSaveJform = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJform) return;
    if (!jfNo.trim()) {
      setJformError(
        lang === 'pa' ? 'ਜੇ-ਫਾਰਮ ਨੰਬਰ ਲਾਜ਼ਮੀ ਹੈ।' : 'J-Form number is required.'
      );
      return;
    }

    setSavingJform(true);
    setJformError(null);
    try {
      await db.save<JForm>('jforms', {
        id: editingJform.id,
        firm_id: activeFirm.id,
        jform_no: jfNo.trim().toUpperCase(),
        date: jfDate || todayISO,
        kisan_id: jfKisanId,
        party_kisan_id: jfPartyId || jfKisanId,
        crop_code: jfCrop,
        bags: Math.max(0, Math.round(Number(jfBags) || 0)),
        weight_qtl: Math.max(0, Number(jfWeight) || 0),
        rate_per_qtl: Math.max(0, Number(jfRate) || 0),
        amount: Math.max(0, round2(Number(jfAmount) || 0)),
        remarks: jfRemarks.trim(),
      });
      setJformModalOpen(false);
      await loadData();
    } catch (err) {
      setJformError(err instanceof Error ? err.message : 'Failed to save J-Form');
    } finally {
      setSavingJform(false);
    }
  };

  const handleDeleteJform = async (jf: JForm) => {
    await db.remove('jforms', jf.id);
    await loadData();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{bt.title}</h1>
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

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={openAddBoli}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            <span>{bt.addBoli}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setActiveTab('buyers');
              openAddBuyer();
            }}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#166534] bg-white px-4 py-2.5 text-sm font-semibold text-[#166534] transition-colors hover:bg-emerald-50 whitespace-nowrap sm:flex-none"
          >
            <Building2 className="h-4 w-4" />
            <span>{bt.addBuyer}</span>
          </button>
        </div>
      </div>

      {/* Today's Totals Cards: Qtl, Amount, Commission */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{bt.todayQtl}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {todayStats.qtl.toFixed(2)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{bt.todayAmount}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(todayStats.amount)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{bt.todayCommission}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-[#166534]">
            {formatINR(todayStats.commission)}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
        {(
          [
            {key: 'boli', label: bt.tabBoli},
            {key: 'jform', label: bt.tabJform},
            {key: 'buyers', label: bt.tabBuyers},
          ] as Array<{key: BoliTab; label: string}>
        ).map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-sm font-semibold transition-colors ${
              activeTab === tab.key
                ? 'bg-white text-[#166534] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Filters (Date range, Crop, Buyer, Kisan) */}
      {activeTab !== 'buyers' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                {bt.fromDate}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{bt.toDate}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{bt.crop}</label>
              <select
                disabled={isSingleCrop}
                value={resolvedCropFilter}
                onChange={(e) => setCropFilter(e.target.value as CropCode | 'all')}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="all">{bt.allCrops}</option>
                {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                  <option key={c} value={c}>
                    {t.crops[c]}
                  </option>
                ))}
              </select>
            </div>

            {activeTab === 'boli' && (
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">{bt.buyer}</label>
                <select
                  value={buyerFilter}
                  onChange={(e) => setBuyerFilter(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                >
                  <option value="all">{bt.allBuyers}</option>
                  {buyers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className={activeTab === 'jform' ? 'lg:col-span-2' : ''}>
              <label className="mb-1 block text-xs font-medium text-slate-500">{bt.kisan}</label>
              <div className="flex gap-2">
                <select
                  value={kisanFilter}
                  onChange={(e) => setKisanFilter(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                >
                  <option value="all">{bt.allKisans}</option>
                  {mainKisans.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.name}
                    </option>
                  ))}
                </select>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate('');
                      setToDate('');
                      setCropFilter('all');
                      setBuyerFilter('all');
                      setKisanFilter('all');
                    }}
                    title={bt.clearFilters}
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: BOLI REGISTER */}
      {activeTab === 'boli' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredBoli.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <Gavel className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{bt.emptyBoli}</p>
              <button
                type="button"
                onClick={openAddBoli}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
              >
                <Plus className="h-4 w-4" />
                <span>{bt.addBoli}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Boli Cards */}
              <div className="space-y-3 md:hidden">
                {filteredBoli.map((row) => {
                  const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                    kisanMap,
                    row.kisan_id,
                    row.party_kisan_id
                  );
                  const b = buyerMap.get(row.buyer_id);
                  const slip = aamadMap.get(row.aamad_id);
                  const jf = jformByBoliMap.get(row.id);
                  const linkedFlag = isLinkedParty(partyKisan);
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <KisanAvatar
                            name={partyKisan?.name || k?.name || '—'}
                            photoUrl={photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')}
                            subtitle={k?.village}
                            size="sm"
                            lang={lang}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono-num">{formatDateIN(row.date)}</span>
                              {slip && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num font-semibold text-slate-700">
                                    {slip.slip_no}
                                  </span>
                                </>
                              )}
                              {jf && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num font-bold text-[#166534]">
                                    {jf.jform_no}
                                  </span>
                                </>
                              )}
                            </div>
                            <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                              {formatPartyLabel(partyKisan, k, lang)}
                            </h3>
                            <div className="text-xs text-slate-600">
                              {k ? `${k.code} · ${k.name}${k.village ? ` (${k.village})` : ''}` : '—'} ·{' '}
                              {t.crops[row.crop_code]}
                            </div>
                            <div className="mt-0.5 text-xs font-medium text-slate-700">
                              {bt.buyer}: {b?.name || '—'}
                              {linkedFlag && partyKisan?.mobile ? ` · M: ${partyKisan.mobile}` : ''}
                              {formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no) ? (
                                <span className="font-mono-num text-slate-500">
                                  {' '}
                                  · {formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no)}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-lg font-bold text-slate-900">
                            {formatINR(row.total_amount)}
                          </div>
                          <div className="font-mono-num text-xs text-slate-600">
                            {Number(row.weight_qtl).toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} @{' '}
                            {formatINR(row.rate_per_qtl)}
                          </div>
                          <div className="font-mono-num text-xs text-slate-500">
                            {getBoliBagsSplit(row).totalBags} {bt.bags}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs">
                        <div>
                          <span className="text-slate-500">{bt.commission}: </span>
                          <span className="font-mono-num font-semibold text-slate-800">
                            {formatINR(row.commission_amount)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-slate-500">{bt.netForKisan}: </span>
                          <span className="font-mono-num font-bold text-[#166534]">
                            {formatINR(row.net_for_kisan)}
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const html = buildBoliSlipHtml(
                              lang,
                              activeFirm,
                              row,
                              jf,
                              partyKisan,
                              b,
                              slip?.slip_no,
                              k,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                : undefined
                            );
                            const filename = `boli_${jf?.jform_no || slip?.slip_no || row.date}.pdf`;
                            const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(row.date)});
                            const msg = buildDocMessage(settings, 'boli', {
                              kisan: partyKisan?.name || k?.name || '—',
                              aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no),
                              firm: activeFirm.name,
                              amount: formatINR(row.net_for_kisan),
                              date: formatDateIN(row.date),
                              due: '—',
                              slipno: jf?.jform_no || slip?.slip_no || '—',
                            });
                            await sharePdf(blob, filename, msg, partyKisan?.mobile || k?.mobile);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] text-xs font-semibold text-white hover:bg-[#14532d]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{t.pdfShare.shareWhatsApp}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const html = buildBoliSlipHtml(
                              lang,
                              activeFirm,
                              row,
                              jf,
                              partyKisan,
                              b,
                              slip?.slip_no,
                              k,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                : undefined
                            );
                            const filename = `boli_${jf?.jform_no || slip?.slip_no || row.date}.pdf`;
                            const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(row.date)});
                            downloadPdfBlob(blob, filename);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{t.pdfShare.downloadPdf}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditBoli(row)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{bt.editBoli}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteBoli(row)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.kisan.deleteLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Boli Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[1060px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{bt.date}</th>
                      <th className="py-3 px-3">{bt.jformNo}</th>
                      <th className="py-3 px-3">{bt.aamadSlip}</th>
                      <th className="py-3 px-3">{bt.party}</th>
                      <th className="py-3 px-3">{bt.kisan}</th>
                      <th className="py-3 px-3">{bt.crop}</th>
                      <th className="py-3 px-3">{bt.buyer}</th>
                      <th className="py-3 px-3 text-right">{bt.bags}</th>
                      <th className="py-3 px-3 text-right">{bt.weightQtl}</th>
                      <th className="py-3 px-3 text-right">{bt.ratePerQtl}</th>
                      <th className="py-3 px-3 text-right">{bt.totalAmount}</th>
                      <th className="py-3 px-3 text-right">{bt.commission}</th>
                      <th className="py-3 px-3 text-right">{bt.netForKisan}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredBoli.map((row) => {
                      const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                        kisanMap,
                        row.kisan_id,
                        row.party_kisan_id
                      );
                      const b = buyerMap.get(row.buyer_id);
                      const slip = aamadMap.get(row.aamad_id);
                      const jf = jformByBoliMap.get(row.id);
                      const linkedFlag = isLinkedParty(partyKisan);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 font-bold text-[#166534]">
                            {jf?.jform_no || '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-700">
                            {slip?.slip_no || '—'}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={partyKisan?.name || k?.name || '—'}
                                photoUrl={photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')}
                                subtitle={k?.village}
                                size="xs"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className={`font-semibold ${linkedFlag ? 'text-amber-800' : 'text-slate-900'}`}>
                                  {formatPartyLabel(partyKisan, k, lang)}
                                </div>
                                {( (linkedFlag && partyKisan?.mobile) || formatMaskedAadhaar(partyKisan?.aadhaar_no) ) && (
                                  <div className="font-mono-num text-xs text-slate-500">
                                    {[
                                      linkedFlag ? partyKisan?.mobile : '',
                                      formatMaskedAadhaar(partyKisan?.aadhaar_no),
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={k?.name || '—'}
                                photoUrl={photoMap.get(k?.id || '')}
                                subtitle={k?.village}
                                size="xs"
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
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-800">
                            {t.crops[row.crop_code]}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="font-medium text-slate-900">{b?.name || '—'}</div>
                            {b && (
                              <div className="text-xs text-slate-500">
                                {b.type === 'govt_agency' ? bt.govtAgency : bt.privateBuyer}
                              </div>
                            )}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {getBoliBagsSplit(row).totalBags}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                            {Number(row.weight_qtl).toFixed(2)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {formatINR(row.rate_per_qtl)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                            {formatINR(row.total_amount)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {formatINR(row.commission_amount)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-[#166534]">
                            {formatINR(row.net_for_kisan)}
                          </td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const html = buildBoliSlipHtml(
                                    lang,
                                    activeFirm,
                                    row,
                                    jf,
                                    partyKisan,
                                    b,
                                    slip?.slip_no,
                                    k,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                      : undefined
                                  );
                                  const filename = `boli_${jf?.jform_no || slip?.slip_no || row.date}.pdf`;
                                  const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(row.date)});
                                  const msg = buildDocMessage(settings, 'boli', {
                                    kisan: partyKisan?.name || k?.name || '—',
                                    aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no),
                                    firm: activeFirm.name,
                                    amount: formatINR(row.net_for_kisan),
                                    date: formatDateIN(row.date),
                                    due: '—',
                                    slipno: jf?.jform_no || slip?.slip_no || '—',
                                  });
                                  await sharePdf(blob, filename, msg, partyKisan?.mobile || k?.mobile);
                                }}
                                title={t.pdfShare.shareWhatsApp}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const html = buildBoliSlipHtml(
                                    lang,
                                    activeFirm,
                                    row,
                                    jf,
                                    partyKisan,
                                    b,
                                    slip?.slip_no,
                                    k,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                      : undefined
                                  );
                                  const filename = `boli_${jf?.jform_no || slip?.slip_no || row.date}.pdf`;
                                  const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(row.date)});
                                  downloadPdfBlob(blob, filename);
                                }}
                                title={t.pdfShare.downloadPdf}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-[#166534] hover:bg-slate-50"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditBoli(row)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteBoli(row)}
                                aria-label={t.kisan.deleteLabel}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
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
            </>
          )}
        </section>
      )}

      {/* TAB 2: J-FORMS */}
      {activeTab === 'jform' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredJforms.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <FileText className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{bt.emptyJforms}</p>
            </div>
          ) : (
            <>
              {/* Mobile J-Form Cards */}
              <div className="space-y-3 md:hidden">
                {filteredJforms.map((jf) => {
                  const linkedBoli = boliByIdMap.get(jf.boli_id);
                  const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                    kisanMap,
                    jf.kisan_id,
                    jf.party_kisan_id || linkedBoli?.party_kisan_id
                  );
                  const linkedFlag = isLinkedParty(partyKisan);
                  return (
                    <div key={jf.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <KisanAvatar
                            name={partyKisan?.name || k?.name || '—'}
                            photoUrl={photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')}
                            subtitle={k?.village}
                            size="sm"
                            lang={lang}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono-num font-bold text-[#166534]">
                                {jf.jform_no}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{formatDateIN(jf.date)}</span>
                            </div>
                            <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                              {formatPartyLabel(partyKisan, k, lang)}
                            </h3>
                            <div className="text-xs text-slate-600">
                              {k ? `${k.code} · ${k.name}${k.village ? ` (${k.village})` : ''}` : '—'} ·{' '}
                              {t.crops[jf.crop_code]}
                            </div>
                            {(linkedFlag && (partyKisan?.bank_account || partyKisan?.mobile)) ||
                            formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no) ? (
                              <div className="font-mono-num mt-0.5 text-xs text-slate-500">
                                {[
                                  linkedFlag && partyKisan?.bank_account
                                    ? `A/C: ${partyKisan.bank_account}${partyKisan?.ifsc ? ` (${partyKisan.ifsc})` : ''}`
                                    : '',
                                  formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no),
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </div>
                            ) : null}
                            {jf.remarks && (
                              <div className="mt-1 text-xs text-slate-600">{jf.remarks}</div>
                            )}
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-lg font-bold text-slate-900">
                            {formatINR(jf.amount)}
                          </div>
                          <div className="font-mono-num text-xs text-slate-600">
                            {Number(jf.weight_qtl).toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} @{' '}
                            {formatINR(jf.rate_per_qtl)}
                          </div>
                          <div className="font-mono-num text-xs text-slate-500">
                            {jf.bags} {bt.bags}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const buyer = linkedBoli ? buyerMap.get(linkedBoli.buyer_id) : undefined;
                            const html = buildJFormSlipHtml(
                              lang,
                              activeFirm,
                              jf,
                              partyKisan,
                              buyer,
                              k,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                : undefined
                            );
                            const filename = `jform_${jf.jform_no}.pdf`;
                            const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(jf.date)});
                            const msg = buildDocMessage(settings, 'boli', {
                              kisan: partyKisan?.name || k?.name || '—',
                              aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no),
                              firm: activeFirm.name,
                              amount: formatINR(jf.amount),
                              date: formatDateIN(jf.date),
                              due: '—',
                              slipno: jf.jform_no,
                            });
                            await sharePdf(blob, filename, msg, partyKisan?.mobile || k?.mobile);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] text-xs font-semibold text-white hover:bg-[#14532d]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{t.pdfShare.shareWhatsApp}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const buyer = linkedBoli ? buyerMap.get(linkedBoli.buyer_id) : undefined;
                            const html = buildJFormSlipHtml(
                              lang,
                              activeFirm,
                              jf,
                              partyKisan,
                              buyer,
                              k,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                : undefined
                            );
                            const filename = `jform_${jf.jform_no}.pdf`;
                            const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(jf.date)});
                            downloadPdfBlob(blob, filename);
                          }}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{t.pdfShare.downloadPdf}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditJform(jf)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{bt.editJform}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteJform(jf)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.kisan.deleteLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop J-Forms Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{bt.jformNo}</th>
                      <th className="py-3 px-3">{bt.date}</th>
                      <th className="py-3 px-3">{bt.party}</th>
                      <th className="py-3 px-3">{bt.kisan}</th>
                      <th className="py-3 px-3">{bt.crop}</th>
                      <th className="py-3 px-3 text-right">{bt.bags}</th>
                      <th className="py-3 px-3 text-right">{bt.weightQtl}</th>
                      <th className="py-3 px-3 text-right">{bt.ratePerQtl}</th>
                      <th className="py-3 px-3 text-right">{bt.amount}</th>
                      <th className="py-3 px-3">{bt.remarks}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredJforms.map((jf) => {
                      const linkedBoli = boliByIdMap.get(jf.boli_id);
                      const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                        kisanMap,
                        jf.kisan_id,
                        jf.party_kisan_id || linkedBoli?.party_kisan_id
                      );
                      const linkedFlag = isLinkedParty(partyKisan);
                      return (
                        <tr key={jf.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 font-bold text-[#166534]">
                            {jf.jform_no}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-700">
                            {formatDateIN(jf.date)}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={partyKisan?.name || k?.name || '—'}
                                photoUrl={photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')}
                                subtitle={k?.village}
                                size="xs"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className={`font-semibold ${linkedFlag ? 'text-amber-800' : 'text-slate-900'}`}>
                                  {formatPartyLabel(partyKisan, k, lang)}
                                </div>
                                {linkedFlag && partyKisan?.bank_account && (
                                  <div className="font-mono-num text-xs text-slate-500">
                                    {partyKisan.bank_account}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={k?.name || '—'}
                                photoUrl={photoMap.get(k?.id || '')}
                                subtitle={k?.village}
                                size="xs"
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
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-800">
                            {t.crops[jf.crop_code]}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {jf.bags}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                            {Number(jf.weight_qtl).toFixed(2)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {formatINR(jf.rate_per_qtl)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-slate-900">
                            {formatINR(jf.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{jf.remarks || '—'}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const buyer = linkedBoli ? buyerMap.get(linkedBoli.buyer_id) : undefined;
                                  const html = buildJFormSlipHtml(
                                    lang,
                                    activeFirm,
                                    jf,
                                    partyKisan,
                                    buyer,
                                    k,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                      : undefined
                                  );
                                  const filename = `jform_${jf.jform_no}.pdf`;
                                  const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(jf.date)});
                                  const msg = buildDocMessage(settings, 'boli', {
                                    kisan: partyKisan?.name || k?.name || '—',
                                    aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no),
                                    firm: activeFirm.name,
                                    amount: formatINR(jf.amount),
                                    date: formatDateIN(jf.date),
                                    due: '—',
                                    slipno: jf.jform_no,
                                  });
                                  await sharePdf(blob, filename, msg, partyKisan?.mobile || k?.mobile);
                                }}
                                title={t.pdfShare.shareWhatsApp}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const buyer = linkedBoli ? buyerMap.get(linkedBoli.buyer_id) : undefined;
                                  const html = buildJFormSlipHtml(
                                    lang,
                                    activeFirm,
                                    jf,
                                    partyKisan,
                                    buyer,
                                    k,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(partyKisan?.id || '') || photoMap.get(k?.id || '')
                                      : undefined
                                  );
                                  const filename = `jform_${jf.jform_no}.pdf`;
                                  const blob = await makePdf(html, filename, {firm: activeFirm, dateLabel: formatDateIN(jf.date)});
                                  downloadPdfBlob(blob, filename);
                                }}
                                title={t.pdfShare.downloadPdf}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-[#166534] hover:bg-slate-50"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditJform(jf)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteJform(jf)}
                                aria-label={t.kisan.deleteLabel}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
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
            </>
          )}
        </section>
      )}

      {/* TAB 3: BUYER / AGENCY MASTER */}
      {activeTab === 'buyers' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-bold text-slate-900">{bt.tabBuyers}</h2>
              <div className="inline-flex rounded-xl border border-slate-200 bg-slate-100 p-1 text-xs font-semibold">
                {(
                  [
                    {key: 'all', label: bt.allBuyerTypes},
                    {key: 'govt_agency', label: bt.govtAgency},
                    {key: 'private_buyer', label: bt.privateBuyer},
                  ] as Array<{key: 'all' | BuyerType; label: string}>
                ).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setBuyerTypeFilter(opt.key)}
                    className={`min-h-[34px] rounded-lg px-3 transition-colors whitespace-nowrap ${
                      buyerTypeFilter === opt.key
                        ? 'bg-white text-[#166534] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setBuyerTabError(null);
                openAddBuyer();
              }}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>{bt.addBuyer}</span>
            </button>
          </div>

          {buyerTabError && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-semibold text-red-800 sm:text-sm">
              <span>{buyerTabError}</span>
              <button
                type="button"
                onClick={() => setBuyerTabError(null)}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-red-700 hover:bg-red-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {buyers.filter((b) => buyerTypeFilter === 'all' || b.type === buyerTypeFilter).length ===
          0 ? (
            <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              {bt.emptyBuyers}
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {buyers
                .filter((b) => buyerTypeFilter === 'all' || b.type === buyerTypeFilter)
                .map((b) => {
                  const isUsed = usedBuyerIds.has(b.id);
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-4 ${
                        b.is_active
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200 bg-slate-50 opacity-75'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-slate-900">{b.name}</h3>
                          <div className="mt-0.5 text-xs font-semibold text-[#166534]">
                            {b.type === 'govt_agency' ? bt.govtAgency : bt.privateBuyer}
                          </div>
                          <div className="font-mono-num mt-0.5 text-sm text-slate-600">
                            {b.mobile || '—'}
                          </div>
                          {isUsed && (
                            <div className="mt-1 text-[11px] font-medium text-slate-500">
                              {bt.buyerInUseBadge}
                            </div>
                          )}
                        </div>
                        <span
                          className={`text-xs font-semibold ${
                            b.is_active ? 'text-[#166534]' : 'text-slate-500'
                          }`}
                        >
                          {b.is_active ? t.active : t.inactive}
                        </span>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setBuyerTabError(null);
                            openEditBuyer(b);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{t.kisan.edit.split(' ')[0]}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleBuyerActive(b)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Power className="h-3.5 w-3.5" />
                          <span>{b.is_active ? t.kisan.deactivate : t.kisan.activate}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isUsed}
                          onClick={() => handleDeleteBuyer(b)}
                          title={isUsed ? bt.buyerInUseError : t.kisan.deleteLabel}
                          aria-label={t.kisan.deleteLabel}
                          className={`inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white ${
                            isUsed
                              ? 'cursor-not-allowed text-slate-300 opacity-50'
                              : 'text-red-700 hover:bg-red-50'
                          }`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </section>
      )}

      {/* MODAL: Add / Edit Buyer */}
      {buyerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingBuyer ? bt.editBuyer : bt.addBuyer}
              </h2>
              <button
                type="button"
                onClick={() => setBuyerModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {buyerError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {buyerError}
              </div>
            )}

            <form onSubmit={handleSaveBuyer} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.buyerName} *
                </label>
                <input
                  type="text"
                  required
                  value={buyerName}
                  onChange={(e) => setBuyerName(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: ਪਨਗ੍ਰੇਨ / ਮਾਰਕਫੈੱਡ' : 'e.g. PUNGRAIN / Markfed'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.buyerType}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['govt_agency', 'private_buyer'] as BuyerType[]).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setBuyerType(tp)}
                      className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        buyerType === tp
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {tp === 'govt_agency' ? bt.govtAgency : bt.privateBuyer}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.buyerMobile}
                </label>
                <input
                  type="tel"
                  value={buyerMobile}
                  onChange={(e) => setBuyerMobile(e.target.value)}
                  placeholder="9876543210"
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={buyerActive}
                  onChange={(e) => setBuyerActive(e.target.checked)}
                  className="h-5 w-5 rounded accent-[#166534]"
                />
                <span>{t.active}</span>
              </label>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setBuyerModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingBuyer}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingBuyer ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Boli Entry */}
      {boliModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingBoli ? bt.editBoli : bt.addBoli}
              </h2>
              <button
                type="button"
                onClick={() => setBoliModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {boliError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {boliError}
              </div>
            )}

            <form onSubmit={handleSaveBoli} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={boliDate}
                    onChange={(e) => setBoliDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                {/* Searchable Aamad Slip Selector */}
                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.aamadSlip} *
                  </label>
                  {selectableSlips.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                      {bt.needSlipWarning}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <div className="relative">
                        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                        <input
                          type="search"
                          value={slipSearch}
                          onChange={(e) => setSlipSearch(e.target.value)}
                          placeholder={bt.searchSlip}
                          className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                        />
                      </div>
                      <select
                        required
                        value={boliAamadId}
                        onChange={(e) => handleBoliSlipChange(e.target.value)}
                        className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                      >
                        {selectableSlips.map(({slip, remQtl}) => {
                          const k = kisanMap.get(slip.kisan_id);
                          return (
                            <option key={slip.id} value={slip.id}>
                              {slip.slip_no} · {k?.name || '—'} ({k?.code || '—'}) ·{' '}
                              {t.crops[slip.crop_code]} · {bt.remaining}: {remQtl.toFixed(2)}{' '}
                              {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                            </option>
                          );
                        })}
                      </select>
                    </div>
                  )}
                </div>
              </div>

              {selectedSlip && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
                  <div className="flex items-center gap-2.5">
                    <KisanAvatar
                      name={selectedSlipKisan?.name || '—'}
                      photoUrl={photoMap.get(selectedSlipKisan?.id || '')}
                      subtitle={selectedSlipKisan?.village}
                      size="md"
                      lang={lang}
                    />
                    <div>
                      <span className="font-bold text-slate-900">
                        {selectedSlipKisan?.name || '—'}
                      </span>
                      {selectedSlipKisan?.village ? ` (${selectedSlipKisan.village})` : ''} ·{' '}
                      <span className="font-semibold text-[#166534]">
                        {t.crops[selectedSlip.crop_code]}
                      </span>
                      {allowedParties.length > 1 && (
                        <span className="ml-2 font-medium text-amber-800">
                          · {t.kisan.linkedParties}: {allowedParties.length - 1}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="font-mono-num font-bold text-[#166534]">
                    {bt.weighedQtl}: {Number(selectedSlip.weight_qtl).toFixed(2)} · {bt.remaining}:{' '}
                    {selectedSlipRemaining.remQtl.toFixed(2)} {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'} (
                    {selectedSlipRemaining.remBags} {bt.bags})
                  </div>
                </div>
              )}

              {/* Purchase Rows (1 or many parties under this Main Kisan) */}
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-bold text-slate-900">
                    {bt.purchaseRows}
                  </label>
                  {!editingBoli && selectedSlip && (
                    <button
                      type="button"
                      onClick={addPurchaseRow}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#166534] bg-white px-3 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{bt.addPurchaseRow}</span>
                    </button>
                  )}
                </div>

                {buyers.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                    {bt.needBuyerWarning}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {purchaseRows.map((row, idx) => {
                      const rowWeight = Math.max(0, Number(row.weight_qtl) || 0);
                      const rowRate = Math.max(0, Number(row.rate_per_qtl) || 0);
                      const rowTotal = round2(rowWeight * rowRate);
                      const rowComm = round2(boliCalc.commRate * rowWeight);
                      const rowNet = round2(rowTotal - rowComm);
                      return (
                        <div
                          key={row.rowKey}
                          className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-slate-600">
                              #{idx + 1} · {bt.jformNo}
                            </span>
                            {!editingBoli && purchaseRows.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removePurchaseRow(row.rowKey)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>{bt.removeRow}</span>
                              </button>
                            )}
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {bt.party} *
                              </label>
                              <div className="flex items-center gap-2">
                                <KisanAvatar
                                  name={
                                    allowedParties.find((p) => p.id === row.party_kisan_id)?.name ||
                                    selectedSlipKisan?.name ||
                                    '—'
                                  }
                                  photoUrl={
                                    photoMap.get(row.party_kisan_id) ||
                                    photoMap.get(selectedSlipKisan?.id || '')
                                  }
                                  size="sm"
                                  lang={lang}
                                />
                                <select
                                  required
                                  value={row.party_kisan_id}
                                  onChange={(e) =>
                                    updatePurchaseRow(row.rowKey, {party_kisan_id: e.target.value})
                                  }
                                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                                >
                                  {allowedParties.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {formatPartyLabel(p, selectedSlipKisan, lang)}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>

                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {bt.buyer} *
                              </label>
                              <select
                                required
                                value={row.buyer_id}
                                onChange={(e) =>
                                  updatePurchaseRow(row.rowKey, {buyer_id: e.target.value})
                                }
                                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                              >
                                {(activeBuyers.length > 0 ? activeBuyers : buyers).map((b) => (
                                  <option key={b.id} value={b.id}>
                                    {b.name} ({b.type === 'govt_agency' ? bt.govtAgency : bt.privateBuyer})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {bt.ratePerQtl} *
                              </label>
                              <input
                                type="number"
                                required
                                min="0.01"
                                step="0.01"
                                value={row.rate_per_qtl}
                                onChange={(e) =>
                                  updatePurchaseRow(row.rowKey, {rate_per_qtl: e.target.value})
                                }
                                placeholder="2425.00"
                                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {bt.weightQtl} *
                              </label>
                              <input
                                type="number"
                                required
                                min="0.01"
                                step="0.01"
                                value={row.weight_qtl}
                                onChange={(e) =>
                                  updatePurchaseRow(row.rowKey, {weight_qtl: e.target.value})
                                }
                                placeholder="0.00"
                                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                              />
                            </div>

                            <div>
                              <label className="mb-1 block text-xs font-medium text-slate-700">
                                {bt.bags}
                              </label>
                              <input
                                type="number"
                                min="0"
                                step="1"
                                value={row.bags}
                                onChange={(e) =>
                                  updatePurchaseRow(row.rowKey, {bags: e.target.value})
                                }
                                placeholder="0"
                                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                              />
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 pt-1 border-t border-slate-200/70">
                            <span>
                              {bt.totalAmount}:{' '}
                              <strong className="font-mono-num text-slate-900">
                                {formatINR(rowTotal)}
                              </strong>
                            </span>
                            <span>
                              {bt.commission}:{' '}
                              <strong className="font-mono-num text-slate-900">
                                {formatINR(rowComm)}
                              </strong>
                            </span>
                            <span>
                              {bt.netForKisan}:{' '}
                              <strong className="font-mono-num text-[#166534]">
                                {formatINR(rowNet)}
                              </strong>
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Excess Quantity Warning + Explicit Confirmation */}
              {boliCalc.isExcessQtl && (
                <div className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900 space-y-2">
                  <div className="font-bold">{bt.excessQtlWarningTitle}</div>
                  <p className="text-xs text-red-800">{bt.excessQtlWarningDesc}</p>
                  <div className="font-mono-num text-xs font-semibold">
                    {bt.weighedQtl}: {boliCalc.weighedQtl.toFixed(2)} · {bt.totalPurchasedQtl}:{' '}
                    {boliCalc.totalPurchasedQtl.toFixed(2)} (+
                    {(boliCalc.totalPurchasedQtl - boliCalc.weighedQtl).toFixed(2)})
                  </div>
                  <label className="flex items-center gap-2.5 pt-1 text-xs font-bold text-red-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={confirmExcessQtl}
                      onChange={(e) => setConfirmExcessQtl(e.target.checked)}
                      className="h-4 w-4 accent-red-700"
                    />
                    <span>{bt.confirmExcessSave}</span>
                  </label>
                </div>
              )}

              {/* Auto Calculations Preview (Total, Commission, Net for Kisan) */}
              <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#166534]/30 bg-emerald-50/60 p-4 sm:grid-cols-4">
                <div>
                  <div className="text-xs font-medium text-slate-600">{bt.totalPurchasedQtl}</div>
                  <div className="font-mono-num mt-1 text-lg font-bold text-slate-900">
                    {boliCalc.totalPurchasedQtl.toFixed(2)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-600">{bt.totalAmount}</div>
                  <div className="font-mono-num mt-1 text-lg font-bold text-slate-900">
                    {formatINR(boliCalc.totalAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-medium text-slate-600">
                    {bt.commission} ({formatINR(boliCalc.commRate)}/qtl)
                  </div>
                  <div className="font-mono-num mt-1 text-lg font-bold text-slate-900">
                    {formatINR(boliCalc.commissionAmount)}
                  </div>
                </div>
                <div>
                  <div className="text-xs font-semibold text-[#166534]">{bt.netForKisan}</div>
                  <div className="font-mono-num mt-1 text-lg font-bold text-[#166534]">
                    {formatINR(boliCalc.netForKisan)}
                  </div>
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setBoliModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingBoli || !selectedSlip || buyers.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingBoli ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Edit J-Form */}
      {jformModalOpen && editingJform && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">{bt.editJform}</h2>
              <button
                type="button"
                onClick={() => setJformModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {jformError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {jformError}
              </div>
            )}

            <form onSubmit={handleSaveJform} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.jformNo} *
                  </label>
                  <input
                    type="text"
                    required
                    value={jfNo}
                    onChange={(e) => setJfNo(e.target.value.toUpperCase())}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold uppercase text-[#166534] focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={jfDate}
                    onChange={(e) => setJfDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.kisan} *
                  </label>
                  <select
                    required
                    value={jfKisanId}
                    onChange={(e) => {
                      const nextMain = e.target.value;
                      setJfKisanId(nextMain);
                      const validParties = getPartiesForMain(kisans, nextMain);
                      if (!validParties.some((p) => p.id === jfPartyId)) {
                        setJfPartyId(nextMain);
                      }
                    }}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  >
                    {mainKisans.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.code} · {k.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.party} *
                  </label>
                  <select
                    required
                    value={jfPartyId}
                    onChange={(e) => setJfPartyId(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  >
                    {getPartiesForMain(kisans, jfKisanId).map((p) => (
                      <option key={p.id} value={p.id}>
                        {formatPartyLabel(p, kisanMap.get(jfKisanId), lang)}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.crop} *
                  </label>
                  <select
                    disabled={isSingleCrop}
                    value={jfCrop}
                    onChange={(e) => setJfCrop(e.target.value as CropCode)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
                  >
                    {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                      <option key={c} value={c}>
                        {t.crops[c]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.bags}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={jfBags}
                    onChange={(e) => setJfBags(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.weightQtl}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={jfWeight}
                    onChange={(e) => handleJfWeightChange(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.ratePerQtl}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={jfRate}
                    onChange={(e) => handleJfRateChange(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.amount}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={jfAmount}
                    onChange={(e) => setJfAmount(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold text-[#166534] focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {bt.remarks}
                  </label>
                  <input
                    type="text"
                    value={jfRemarks}
                    onChange={(e) => setJfRemarks(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setJformModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingJform}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingJform ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
