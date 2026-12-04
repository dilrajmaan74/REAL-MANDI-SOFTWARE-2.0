import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Banknote,
  Check,
  Edit3,
  HardHat,
  Plus,
  Power,
  Save,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import type {
  Aamad,
  CropCode,
  Firm,
  FirmCropSetting,
  Kisan,
  LabourGroup,
  LabourPayment,
  LabourPaymentMode,
  LabourRate,
  LabourUnit,
  LabourWork,
  LabourWorkType,
  Lang,
} from '../types/mandi';

interface LabourViewProps {
  lang: Lang;
  activeFirm: Firm;
  cropSettings: FirmCropSetting[];
}

type LabourTab = 'ledger' | 'work' | 'payment' | 'master';

const WORK_TYPES: LabourWorkType[] = ['bharai', 'tulai', 'safai', 'palledari'];
const ALL_CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function defaultUnitForWork(workType: LabourWorkType): LabourUnit {
  return workType === 'safai' ? 'qtl' : 'bag';
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function rateKey(workType: LabourWorkType, cropCode: CropCode): string {
  return `${workType}__${cropCode}`;
}

export const LabourView: React.FC<LabourViewProps> = ({lang, activeFirm, cropSettings}) => {
  const t = TEXT[lang];
  const lt = t.labour;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const availableCrops = useMemo<CropCode[]>(() => {
    const active = cropSettings.filter((c) => c.is_active).map((c) => c.crop_code);
    return active.length > 0 ? active : ALL_CROPS;
  }, [cropSettings]);

  const [activeTab, setActiveTab] = useState<LabourTab>('ledger');
  const [loading, setLoading] = useState(true);

  const [groups, setGroups] = useState<LabourGroup[]>([]);
  const [rates, setRates] = useState<LabourRate[]>([]);
  const [workEntries, setWorkEntries] = useState<LabourWork[]>([]);
  const [payments, setPayments] = useState<LabourPayment[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);

  // Filters for ledger / work / payment
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [groupFilter, setGroupFilter] = useState('all');

  // Editable rate grid state
  const [rateDraft, setRateDraft] = useState<Record<string, {unit: LabourUnit; rate: string}>>({});
  const [savingRates, setSavingRates] = useState(false);
  const [ratesSavedBanner, setRatesSavedBanner] = useState(false);

  // Group Modal
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [editingGroup, setEditingGroup] = useState<LabourGroup | null>(null);
  const [groupName, setGroupName] = useState('');
  const [groupMobile, setGroupMobile] = useState('');
  const [groupActive, setGroupActive] = useState(true);
  const [savingGroup, setSavingGroup] = useState(false);
  const [groupError, setGroupError] = useState<string | null>(null);

  // Work Entry Modal
  const [workModalOpen, setWorkModalOpen] = useState(false);
  const [editingWork, setEditingWork] = useState<LabourWork | null>(null);
  const [workDate, setWorkDate] = useState(todayISO);
  const [workGroupId, setWorkGroupId] = useState('');
  const [workType, setWorkType] = useState<LabourWorkType>('bharai');
  const [workCrop, setWorkCrop] = useState<CropCode>('kanak');
  const [workAamadId, setWorkAamadId] = useState('');
  const [workUnit, setWorkUnit] = useState<LabourUnit>('bag');
  const [workQty, setWorkQty] = useState('');
  const [workRate, setWorkRate] = useState('');
  const [savingWork, setSavingWork] = useState(false);
  const [workError, setWorkError] = useState<string | null>(null);

  // Payment Modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [editingPayment, setEditingPayment] = useState<LabourPayment | null>(null);
  const [payDate, setPayDate] = useState(todayISO);
  const [payGroupId, setPayGroupId] = useState('');
  const [payMode, setPayMode] = useState<LabourPaymentMode>('cash');
  const [payAmount, setPayAmount] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [savingPay, setSavingPay] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [groupRows, rateRows, workRows, paymentRows, aamadRows, kisanRows] =
        await Promise.all([
          db.list<LabourGroup>('labour_groups', activeFirm.id),
          db.list<LabourRate>('labour_rates', activeFirm.id),
          db.list<LabourWork>('labour_work', activeFirm.id),
          db.list<LabourPayment>('labour_payments', activeFirm.id),
          db.list<Aamad>('aamad', activeFirm.id),
          db.list<Kisan>('kisan', activeFirm.id),
        ]);

      setGroups(groupRows);
      setRates(rateRows);
      setWorkEntries(
        [...workRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setPayments(
        [...paymentRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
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

      const nextDraft: Record<string, {unit: LabourUnit; rate: string}> = {};
      for (const wt of WORK_TYPES) {
        for (const cr of ALL_CROPS) {
          const k = rateKey(wt, cr);
          const match = rateRows.find((r) => r.work_type === wt && r.crop_code === cr);
          nextDraft[k] = {
            unit: match?.unit || defaultUnitForWork(wt),
            rate: match ? String(match.rate) : '0',
          };
        }
      }
      setRateDraft(nextDraft);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const groupMap = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const activeGroups = useMemo(() => groups.filter((g) => g.is_active), [groups]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const aamadMap = useMemo(() => new Map(aamadList.map((a) => [a.id, a])), [aamadList]);

  const rateMap = useMemo(() => {
    const map = new Map<string, {unit: LabourUnit; rate: number}>();
    for (const wt of WORK_TYPES) {
      for (const cr of ALL_CROPS) {
        const match = rates.find((r) => r.work_type === wt && r.crop_code === cr);
        map.set(rateKey(wt, cr), {
          unit: match?.unit || defaultUnitForWork(wt),
          rate: Number(match?.rate) || 0,
        });
      }
    }
    return map;
  }, [rates]);

  const scopedWork = useMemo(() => {
    if (!isSingleCrop) return workEntries;
    return workEntries.filter((w) => w.crop_code === crop);
  }, [workEntries, isSingleCrop, crop]);

  // Today's labour cost across firm work entries for today (scoped by crop)
  const todayLabourCost = useMemo(() => {
    return scopedWork
      .filter((w) => w.date === todayISO)
      .reduce((sum, w) => sum + (Number(w.amount) || 0), 0);
  }, [scopedWork, todayISO]);

  // Filtered work & payments
  const filteredWork = useMemo(() => {
    return scopedWork.filter((w) => {
      if (fromDate && w.date < fromDate) return false;
      if (toDate && w.date > toDate) return false;
      if (groupFilter !== 'all' && w.group_id !== groupFilter) return false;
      return true;
    });
  }, [scopedWork, fromDate, toDate, groupFilter]);

  const filteredPayments = useMemo(() => {
    return payments.filter((p) => {
      if (fromDate && p.date < fromDate) return false;
      if (toDate && p.date > toDate) return false;
      if (groupFilter !== 'all' && p.group_id !== groupFilter) return false;
      return true;
    });
  }, [payments, fromDate, toDate, groupFilter]);

  const selectableAamadList = useMemo(() => {
    if (!isSingleCrop || editingWork) return aamadList;
    return aamadList.filter((a) => a.crop_code === crop);
  }, [aamadList, isSingleCrop, crop, editingWork]);

  // Per-group ledger using date-range & optional group filter
  const {ledgerRows, totals} = useMemo(() => {
    const workByGroup = new Map<string, number>();
    const paidByGroup = new Map<string, number>();

    for (const w of filteredWork) {
      workByGroup.set(w.group_id, (workByGroup.get(w.group_id) || 0) + (Number(w.amount) || 0));
    }
    for (const p of filteredPayments) {
      paidByGroup.set(p.group_id, (paidByGroup.get(p.group_id) || 0) + (Number(p.amount) || 0));
    }

    const visibleGroups =
      groupFilter === 'all' ? groups : groups.filter((g) => g.id === groupFilter);

    const rows = visibleGroups.map((g) => {
      const workTotal = round2(workByGroup.get(g.id) || 0);
      const paidTotal = round2(paidByGroup.get(g.id) || 0);
      return {
        group: g,
        workTotal,
        paidTotal,
        balance: round2(workTotal - paidTotal),
      };
    });

    const totalWork = round2(rows.reduce((s, r) => s + r.workTotal, 0));
    const totalPaid = round2(rows.reduce((s, r) => s + r.paidTotal, 0));

    return {
      ledgerRows: rows,
      totals: {
        work: totalWork,
        paid: totalPaid,
        balance: round2(totalWork - totalPaid),
      },
    };
  }, [groups, filteredWork, filteredPayments, groupFilter]);

  const hasFilters = Boolean(fromDate) || Boolean(toDate) || groupFilter !== 'all';

  // --- Rate Settings handlers ---
  const handleSaveRates = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingRates(true);
    setRatesSavedBanner(false);
    try {
      for (const wt of WORK_TYPES) {
        for (const cr of ALL_CROPS) {
          const item = rateDraft[rateKey(wt, cr)];
          await db.save<LabourRate>('labour_rates', {
            id: `lrate_${activeFirm.id}_${wt}_${cr}`,
            firm_id: activeFirm.id,
            work_type: wt,
            crop_code: cr,
            unit: item?.unit || defaultUnitForWork(wt),
            rate: Math.max(0, Number(item?.rate) || 0),
          });
        }
      }
      await loadData();
      setRatesSavedBanner(true);
      setTimeout(() => setRatesSavedBanner(false), 3000);
    } finally {
      setSavingRates(false);
    }
  };

  // --- Group handlers ---
  const openAddGroup = () => {
    setGroupError(null);
    setEditingGroup(null);
    setGroupName('');
    setGroupMobile('');
    setGroupActive(true);
    setGroupModalOpen(true);
  };

  const openEditGroup = (g: LabourGroup) => {
    setGroupError(null);
    setEditingGroup(g);
    setGroupName(g.name);
    setGroupMobile(g.mobile);
    setGroupActive(g.is_active);
    setGroupModalOpen(true);
  };

  const handleSaveGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      setGroupError(
        lang === 'pa' ? 'ਗਰੁੱਪ ਜਾਂ ਮਜ਼ਦੂਰ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Group or worker name is required.'
      );
      return;
    }
    setSavingGroup(true);
    setGroupError(null);
    try {
      await db.save<LabourGroup>('labour_groups', {
        id: editingGroup?.id,
        firm_id: activeFirm.id,
        name: groupName.trim(),
        mobile: groupMobile.trim(),
        is_active: groupActive,
      });
      setGroupModalOpen(false);
      await loadData();
    } catch (err) {
      setGroupError(err instanceof Error ? err.message : 'Failed to save group');
    } finally {
      setSavingGroup(false);
    }
  };

  const handleToggleGroupActive = async (g: LabourGroup) => {
    await db.save<LabourGroup>('labour_groups', {
      id: g.id,
      firm_id: activeFirm.id,
      is_active: !g.is_active,
    });
    await loadData();
  };

  const handleDeleteGroup = async (g: LabourGroup) => {
    await db.remove('labour_groups', g.id);
    await loadData();
  };

  // --- Work Entry handlers ---
  const openAddWork = (preselectGroupId?: string) => {
    setWorkError(null);
    setEditingWork(null);
    const defaultCrop = singleCrop ?? (availableCrops[0] || 'kanak');
    const defaultWT: LabourWorkType = 'bharai';
    const r = rateMap.get(rateKey(defaultWT, defaultCrop));
    setWorkDate(todayISO);
    setWorkGroupId(preselectGroupId || activeGroups[0]?.id || groups[0]?.id || '');
    setWorkType(defaultWT);
    setWorkCrop(defaultCrop);
    setWorkAamadId('');
    setWorkUnit(r?.unit || 'bag');
    setWorkQty('');
    setWorkRate(String(r?.rate ?? 0));
    setWorkModalOpen(true);
  };

  const openEditWork = (row: LabourWork) => {
    setWorkError(null);
    setEditingWork(row);
    setWorkDate(row.date);
    setWorkGroupId(row.group_id);
    setWorkType(row.work_type);
    setWorkCrop(row.crop_code);
    setWorkAamadId(row.aamad_id || '');
    setWorkUnit(row.unit);
    setWorkQty(String(row.quantity));
    setWorkRate(String(row.rate));
    setWorkModalOpen(true);
  };

  const applyRateForSelection = (nextWT: LabourWorkType, nextCrop: CropCode, slipId?: string) => {
    const r = rateMap.get(rateKey(nextWT, nextCrop));
    const nextUnit = r?.unit || defaultUnitForWork(nextWT);
    setWorkUnit(nextUnit);
    setWorkRate(String(r?.rate ?? 0));
    if (slipId) {
      const slip = aamadMap.get(slipId);
      if (slip) {
        setWorkQty(String(nextUnit === 'bag' ? slip.bags : slip.weight_qtl));
      }
    }
  };

  const handleWorkTypeChange = (nextWT: LabourWorkType) => {
    setWorkType(nextWT);
    applyRateForSelection(nextWT, workCrop, workAamadId || undefined);
  };

  const handleWorkCropChange = (nextCrop: CropCode) => {
    if (isSingleCrop && !editingWork) return;
    setWorkCrop(nextCrop);
    applyRateForSelection(workType, nextCrop, workAamadId || undefined);
  };

  const handleWorkSlipChange = (nextSlipId: string) => {
    setWorkAamadId(nextSlipId);
    if (!nextSlipId) return;
    const slip = aamadMap.get(nextSlipId);
    if (slip) {
      const resolvedCrop = !editingWork && singleCrop ? singleCrop : slip.crop_code;
      setWorkCrop(resolvedCrop);
      applyRateForSelection(workType, resolvedCrop, nextSlipId);
    }
  };

  const computedWorkAmount = useMemo(() => {
    const q = Math.max(0, Number(workQty) || 0);
    const r = Math.max(0, Number(workRate) || 0);
    return round2(q * r);
  }, [workQty, workRate]);

  const handleSaveWork = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workGroupId) {
      setWorkError(lt.needGroupWarning);
      return;
    }
    const qty = Math.max(0, Number(workQty) || 0);
    const rateVal = Math.max(0, Number(workRate) || 0);
    if (qty <= 0) {
      setWorkError(
        lang === 'pa' ? 'ਮਾਤਰਾ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter quantity greater than 0.'
      );
      return;
    }

    setSavingWork(true);
    setWorkError(null);
    try {
      await db.save<LabourWork>('labour_work', {
        id: editingWork?.id,
        firm_id: activeFirm.id,
        date: workDate || todayISO,
        group_id: workGroupId,
        work_type: workType,
        crop_code: workCrop,
        aamad_id: workAamadId,
        unit: workUnit,
        quantity: qty,
        rate: rateVal,
        amount: round2(qty * rateVal),
      });
      setWorkModalOpen(false);
      await loadData();
    } catch (err) {
      setWorkError(err instanceof Error ? err.message : 'Failed to save work entry');
    } finally {
      setSavingWork(false);
    }
  };

  const handleDeleteWork = async (row: LabourWork) => {
    await db.remove('labour_work', row.id);
    await loadData();
  };

  // --- Payment handlers ---
  const openAddPayment = (preselectGroupId?: string) => {
    setPayError(null);
    setEditingPayment(null);
    setPayDate(todayISO);
    setPayGroupId(preselectGroupId || activeGroups[0]?.id || groups[0]?.id || '');
    setPayMode('cash');
    setPayAmount('');
    setPayRemarks('');
    setPayModalOpen(true);
  };

  const openEditPayment = (row: LabourPayment) => {
    setPayError(null);
    setEditingPayment(row);
    setPayDate(row.date);
    setPayGroupId(row.group_id);
    setPayMode(row.mode);
    setPayAmount(String(row.amount));
    setPayRemarks(row.remarks);
    setPayModalOpen(true);
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payGroupId) {
      setPayError(lt.needGroupWarning);
      return;
    }
    const amt = Math.max(0, Number(payAmount) || 0);
    if (amt <= 0) {
      setPayError(
        lang === 'pa' ? 'ਰਕਮ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter amount greater than 0.'
      );
      return;
    }
    setSavingPay(true);
    setPayError(null);
    try {
      await db.save<LabourPayment>('labour_payments', {
        id: editingPayment?.id,
        firm_id: activeFirm.id,
        date: payDate || todayISO,
        group_id: payGroupId,
        mode: payMode,
        amount: round2(amt),
        remarks: payRemarks.trim(),
      });
      setPayModalOpen(false);
      await loadData();
    } catch (err) {
      setPayError(err instanceof Error ? err.message : 'Failed to save payment');
    } finally {
      setSavingPay(false);
    }
  };

  const handleDeletePayment = async (row: LabourPayment) => {
    await db.remove('labour_payments', row.id);
    await loadData();
  };

  return (
    <div className="space-y-5">
      {/* Header & Quick Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{lt.title}</h1>
            <span
              className={`rounded-md border px-2 py-0.5 text-xs font-semibold ${
                isSingleCrop
                  ? 'border-[#166534] bg-[#166534] text-white'
                  : 'border-slate-200 bg-slate-100 text-slate-700'
              }`}
            >
              {cropBadgeLabel}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {activeFirm.name} · {formatDateIN(todayISO)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAddWork()}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap sm:flex-none"
          >
            <Plus className="h-4 w-4" />
            <span>{lt.addWork}</span>
          </button>
          <button
            type="button"
            onClick={() => openAddPayment()}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#166534] bg-white px-4 py-2.5 text-sm font-semibold text-[#166534] transition-colors hover:bg-emerald-50 whitespace-nowrap sm:flex-none"
          >
            <Banknote className="h-4 w-4" />
            <span>{lt.addPayment}</span>
          </button>
        </div>
      </div>

      {/* Top KPI Summary Cards (Today's Labour Cost + Ledger Totals) */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{lt.todayCost}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(todayLabourCost)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{lt.totalWork}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(totals.work)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="flex items-center justify-between gap-1 text-xs font-semibold text-slate-500">
            <span>{lt.totalPaid}</span>
            {isSingleCrop && (
              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                {t.cropSelector.allCrops}
              </span>
            )}
          </div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(totals.paid)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{lt.netBalance}</div>
          <div
            className={`font-mono-num mt-2 text-2xl font-bold ${
              totals.balance > 0 ? 'text-[#166534]' : 'text-slate-900'
            }`}
          >
            {formatINR(totals.balance)}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-4">
        {(
          [
            {key: 'ledger', label: lt.tabLedger},
            {key: 'work', label: lt.tabWork},
            {key: 'payment', label: lt.tabPayment},
            {key: 'master', label: lt.tabMaster},
          ] as Array<{key: LabourTab; label: string}>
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

      {/* Date-range & Group Filters (for Ledger, Work, Payment) */}
      {activeTab !== 'master' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">
                {lt.fromDate}
              </label>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{lt.toDate}</label>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{lt.group}</label>
              <div className="flex gap-2">
                <select
                  value={groupFilter}
                  onChange={(e) => setGroupFilter(e.target.value)}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                >
                  <option value="all">{lt.allGroups}</option>
                  {groups.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                </select>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate('');
                      setToDate('');
                      setGroupFilter('all');
                    }}
                    title={lt.clearFilters}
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

      {/* TAB 1: GROUP LEDGER */}
      {activeTab === 'ledger' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">{lt.groupLedgerTitle}</h2>
            <button
              type="button"
              onClick={() => {
                setActiveTab('master');
                openAddGroup();
              }}
              className="text-xs font-semibold text-[#166534] hover:underline"
            >
              + {lt.addGroup}
            </button>
          </div>

          {!loading && ledgerRows.length === 0 ? (
            <div className="mt-4 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <HardHat className="h-8 w-8 text-[#166534]" />
              <p className="mt-3 text-sm font-semibold text-slate-900">{lt.emptyGroups}</p>
              <button
                type="button"
                onClick={openAddGroup}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
              >
                <Plus className="h-4 w-4" />
                <span>{lt.addGroup}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Ledger Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {ledgerRows.map((row) => (
                  <div
                    key={row.group.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h3 className="truncate text-base font-bold text-slate-900">
                            {row.group.name}
                          </h3>
                          <span
                            className={`text-xs font-semibold ${
                              row.group.is_active ? 'text-[#166534]' : 'text-slate-400'
                            }`}
                          >
                            {row.group.is_active ? t.active : t.inactive}
                          </span>
                        </div>
                        <div className="font-mono-num text-xs text-slate-500">
                          {row.group.mobile || '—'}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-medium text-slate-500">
                          {lt.balanceDue}
                        </div>
                        <div className="font-mono-num text-lg font-bold text-[#166534]">
                          {formatINR(row.balance)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-200 pt-3 text-xs">
                      <div>
                        <span className="text-slate-500">{lt.totalWork}: </span>
                        <span className="font-mono-num font-bold text-slate-900">
                          {formatINR(row.workTotal)}
                        </span>
                      </div>
                      <div className="text-right">
                        <span className="text-slate-500">{lt.totalPaid}: </span>
                        <span className="font-mono-num font-bold text-slate-900">
                          {formatINR(row.paidTotal)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openAddWork(row.group.id)}
                        className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800"
                      >
                        + {lt.tabWork}
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddPayment(row.group.id)}
                        className="min-h-[42px] rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-[#166534]"
                      >
                        + {lt.tabPayment}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Ledger Table */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{lt.group}</th>
                      <th className="py-3 px-3">{lt.groupMobile}</th>
                      <th className="py-3 px-3">{t.kisan.status}</th>
                      <th className="py-3 px-3 text-right">{lt.totalWork}</th>
                      <th className="py-3 px-3 text-right">{lt.totalPaid}</th>
                      <th className="py-3 px-3 text-right">{lt.balanceDue}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledgerRows.map((row) => (
                      <tr key={row.group.id} className="hover:bg-slate-50">
                        <td className="py-3.5 pr-3 font-bold text-slate-900">{row.group.name}</td>
                        <td className="font-mono-num py-3.5 px-3 text-slate-600">
                          {row.group.mobile || '—'}
                        </td>
                        <td className="py-3.5 px-3">
                          <span
                            className={`text-xs font-semibold ${
                              row.group.is_active ? 'text-[#166534]' : 'text-slate-400'
                            }`}
                          >
                            {row.group.is_active ? t.active : t.inactive}
                          </span>
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                          {formatINR(row.workTotal)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                          {formatINR(row.paidTotal)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-bold text-[#166534]">
                          {formatINR(row.balance)}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openAddWork(row.group.id)}
                              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              + {lt.tabWork}
                            </button>
                            <button
                              type="button"
                              onClick={() => openAddPayment(row.group.id)}
                              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
                            >
                              + {lt.tabPayment}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-bold text-slate-900">
                      <td colSpan={3} className="py-3 pr-3 text-xs uppercase text-slate-600">
                        {lang === 'pa' ? 'ਕੁੱਲ ਜੋੜ' : 'Total'}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right">
                        {formatINR(totals.work)}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right">
                        {formatINR(totals.paid)}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right text-[#166534]">
                        {formatINR(totals.balance)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: WORK ENTRIES */}
      {activeTab === 'work' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">{lt.tabWork}</h2>
            <button
              type="button"
              onClick={() => openAddWork()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532d]"
            >
              <Plus className="h-4 w-4" />
              <span>{lt.addWork}</span>
            </button>
          </div>

          {!loading && filteredWork.length === 0 ? (
            <div className="mt-4 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <HardHat className="h-8 w-8 text-[#166534]" />
              <p className="mt-3 text-sm font-semibold text-slate-900">{lt.emptyWork}</p>
            </div>
          ) : (
            <>
              {/* Mobile Work Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {filteredWork.map((row) => {
                  const grp = groupMap.get(row.group_id);
                  const slip = row.aamad_id ? aamadMap.get(row.aamad_id) : undefined;
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono-num">{formatDateIN(row.date)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#166534]">
                              {lt.workTypes[row.work_type]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{t.crops[row.crop_code]}</span>
                          </div>
                          <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                            {grp?.name || '—'}
                          </h3>
                          {slip && (
                            <div className="font-mono-num mt-0.5 text-xs text-slate-500">
                              {lt.aamadSlip.split(' ')[0]}: {slip.slip_no}
                            </div>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-lg font-bold text-[#166534]">
                            {formatINR(row.amount)}
                          </div>
                          <div className="font-mono-num text-xs text-slate-500">
                            {row.quantity}{' '}
                            {row.unit === 'bag' ? lt.unitBag : lt.unitQtl} × {formatINR(row.rate)}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openEditWork(row)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{lt.editWork}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWork(row)}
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

              {/* Desktop Work Table */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{lt.date}</th>
                      <th className="py-3 px-3">{lt.group}</th>
                      <th className="py-3 px-3">{lt.workType}</th>
                      <th className="py-3 px-3">{lt.crop}</th>
                      <th className="py-3 px-3">{t.aamad.slipNo}</th>
                      <th className="py-3 px-3 text-right">{lt.quantity}</th>
                      <th className="py-3 px-3 text-right">{lt.rate}</th>
                      <th className="py-3 px-3 text-right">{lt.amount}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWork.map((row) => {
                      const grp = groupMap.get(row.group_id);
                      const slip = row.aamad_id ? aamadMap.get(row.aamad_id) : undefined;
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-slate-900">
                            {grp?.name || '—'}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-[#166534]">
                            {lt.workTypes[row.work_type]}
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">{t.crops[row.crop_code]}</td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-600">
                            {slip ? slip.slip_no : '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-800">
                            {row.quantity} {row.unit === 'bag' ? lt.unitBag : lt.unitQtl}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-600">
                            {formatINR(row.rate)}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-slate-900">
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditWork(row)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWork(row)}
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

      {/* TAB 3: PAYMENTS */}
      {activeTab === 'payment' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">{lt.tabPayment}</h2>
              <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                {t.cropSelector.allCrops}
              </span>
            </div>
            <button
              type="button"
              onClick={() => openAddPayment()}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532d]"
            >
              <Plus className="h-4 w-4" />
              <span>{lt.addPayment}</span>
            </button>
          </div>

          {!loading && filteredPayments.length === 0 ? (
            <div className="mt-4 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-6 text-center">
              <Banknote className="h-8 w-8 text-[#166534]" />
              <p className="mt-3 text-sm font-semibold text-slate-900">{lt.emptyPayments}</p>
            </div>
          ) : (
            <>
              {/* Mobile Payment Cards */}
              <div className="mt-4 space-y-3 md:hidden">
                {filteredPayments.map((row) => {
                  const grp = groupMap.get(row.group_id);
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono-num">{formatDateIN(row.date)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-[#166534]">
                              {row.mode === 'cash' ? lt.cash : lt.upi}
                            </span>
                          </div>
                          <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                            {grp?.name || '—'}
                          </h3>
                          {row.remarks && (
                            <div className="mt-1 text-xs text-slate-600">{row.remarks}</div>
                          )}
                        </div>
                        <div className="font-mono-num text-lg font-bold text-slate-900 shrink-0">
                          {formatINR(row.amount)}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openEditPayment(row)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{lt.editPayment}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeletePayment(row)}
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

              {/* Desktop Payments Table */}
              <div className="mt-4 hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{lt.date}</th>
                      <th className="py-3 px-3">{lt.group}</th>
                      <th className="py-3 px-3">{lt.mode}</th>
                      <th className="py-3 px-3 text-right">{lt.amount}</th>
                      <th className="py-3 px-3">{lt.remarks}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((row) => {
                      const grp = groupMap.get(row.group_id);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="py-3.5 px-3 font-semibold text-slate-900">
                            {grp?.name || '—'}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-[#166534]">
                            {row.mode === 'cash' ? lt.cash : lt.upi}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-slate-900">
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{row.remarks || '—'}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditPayment(row)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePayment(row)}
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

      {/* TAB 4: LABOUR MASTER (Groups + Rate Settings) */}
      {activeTab === 'master' && (
        <div className="space-y-5">
          {/* Labour Groups / Workers */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-[#166534]" />
                <h2 className="text-base font-bold text-slate-900">{lt.groupsTitle}</h2>
              </div>
              <button
                type="button"
                onClick={openAddGroup}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
              >
                <Plus className="h-4 w-4" />
                <span>{lt.addGroup}</span>
              </button>
            </div>

            {groups.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-500">
                {lt.emptyGroups}
              </div>
            ) : (
              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {groups.map((g) => (
                  <div
                    key={g.id}
                    className={`rounded-xl border p-4 ${
                      g.is_active
                        ? 'border-slate-200 bg-white'
                        : 'border-slate-200 bg-slate-50 opacity-75'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-bold text-slate-900">{g.name}</h3>
                        <div className="font-mono-num mt-0.5 text-sm text-slate-600">
                          {g.mobile || '—'}
                        </div>
                      </div>
                      <span
                        className={`text-xs font-semibold ${
                          g.is_active ? 'text-[#166534]' : 'text-slate-500'
                        }`}
                      >
                        {g.is_active ? t.active : t.inactive}
                      </span>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditGroup(g)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                        <span>{t.kisan.edit.split(' ')[0]}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleGroupActive(g)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <Power className="h-3.5 w-3.5" />
                        <span>{g.is_active ? t.kisan.deactivate : t.kisan.activate}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteGroup(g)}
                        aria-label={t.kisan.deleteLabel}
                        className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Editable Rate Settings per Work Type & Crop */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <form onSubmit={handleSaveRates}>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-base font-bold text-slate-900">{lt.ratesTitle}</h2>
                <div className="flex items-center gap-3">
                  {ratesSavedBanner && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#166534]">
                      <Check className="h-4 w-4" />
                      {lt.ratesSaved}
                    </span>
                  )}
                  <button
                    type="submit"
                    disabled={savingRates}
                    className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-2 text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                  >
                    <Save className="h-4 w-4" />
                    <span>{savingRates ? t.saving : lt.saveRates}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 space-y-4">
                {WORK_TYPES.map((wt) => (
                  <div key={wt} className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5">
                    <div className="mb-2.5 text-sm font-bold text-[#166534]">
                      {lt.workTypes[wt]}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      {ALL_CROPS.map((cr) => {
                        const key = rateKey(wt, cr);
                        const item = rateDraft[key] || {
                          unit: defaultUnitForWork(wt),
                          rate: '0',
                        };
                        return (
                          <div
                            key={cr}
                            className="rounded-xl border border-slate-200 bg-white p-3"
                          >
                            <div className="text-xs font-bold text-slate-700">{t.crops[cr]}</div>
                            <div className="mt-2 flex items-center gap-2">
                              <input
                                type="number"
                                min="0"
                                step="0.01"
                                value={item.rate}
                                onChange={(e) =>
                                  setRateDraft((prev) => ({
                                    ...prev,
                                    [key]: {...item, rate: e.target.value},
                                  }))
                                }
                                className="font-mono-num min-h-[42px] w-full rounded-lg border border-slate-300 px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                              />
                              <select
                                value={item.unit}
                                onChange={(e) =>
                                  setRateDraft((prev) => ({
                                    ...prev,
                                    [key]: {...item, unit: e.target.value as LabourUnit},
                                  }))
                                }
                                className="min-h-[42px] shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-800 focus:border-[#166534] focus:outline-none"
                              >
                                <option value="bag">{lt.perBag}</option>
                                <option value="qtl">{lt.perQtl}</option>
                              </select>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </form>
          </section>
        </div>
      )}

      {/* MODAL: Add / Edit Labour Group */}
      {groupModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingGroup ? lt.editGroup : lt.addGroup}
              </h2>
              <button
                type="button"
                onClick={() => setGroupModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {groupError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {groupError}
              </div>
            )}

            <form onSubmit={handleSaveGroup} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.groupName} *
                </label>
                <input
                  type="text"
                  required
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: ਬਲਜੀਤ ਸਿੰਘ ਗਰੁੱਪ' : 'e.g. Baljit Singh Group'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.groupMobile}
                </label>
                <input
                  type="tel"
                  value={groupMobile}
                  onChange={(e) => setGroupMobile(e.target.value)}
                  placeholder="9876543210"
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={groupActive}
                  onChange={(e) => setGroupActive(e.target.checked)}
                  className="h-5 w-5 rounded accent-[#166534]"
                />
                <span>{t.active}</span>
              </label>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setGroupModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingGroup}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingGroup ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Labour Work Entry */}
      {workModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingWork ? lt.editWork : lt.addWork}
              </h2>
              <button
                type="button"
                onClick={() => setWorkModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {workError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {workError}
              </div>
            )}

            <form onSubmit={handleSaveWork} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {lt.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={workDate}
                    onChange={(e) => setWorkDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {lt.group} *
                  </label>
                  {groups.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                      {lt.needGroupWarning}
                    </div>
                  ) : (
                    <select
                      required
                      value={workGroupId}
                      onChange={(e) => setWorkGroupId(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                    >
                      {(activeGroups.length > 0 ? activeGroups : groups).map((g) => (
                        <option key={g.id} value={g.id}>
                          {g.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>

              {/* Optional Aamad Slip Link */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.aamadSlip}
                </label>
                <select
                  value={workAamadId}
                  onChange={(e) => handleWorkSlipChange(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                >
                  <option value="">{lt.noSlip}</option>
                  {selectableAamadList.map((a) => {
                    const k = kisanMap.get(a.kisan_id);
                    return (
                      <option key={a.id} value={a.id}>
                        {a.slip_no} · {k?.name || '—'} · {t.crops[a.crop_code]} ({a.bags}{' '}
                        {lt.unitBag} / {Number(a.weight_qtl).toFixed(2)} {lt.unitQtl})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Work Type Buttons */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.workType} *
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {WORK_TYPES.map((wt) => (
                    <button
                      key={wt}
                      type="button"
                      onClick={() => handleWorkTypeChange(wt)}
                      className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        workType === wt
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {lt.workTypes[wt]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Crop Buttons */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.crop} *
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {availableCrops.map((cr) => {
                    const locked = isSingleCrop && !editingWork;
                    return (
                      <button
                        key={cr}
                        type="button"
                        disabled={locked}
                        onClick={() => handleWorkCropChange(cr)}
                        className={`min-h-[46px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                          workCrop === cr
                            ? 'border-[#166534] bg-[#166534] text-white'
                            : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                        } disabled:cursor-not-allowed disabled:opacity-65`}
                      >
                        {t.crops[cr]}
                      </button>
                    );
                  })}
                </div>
                {isSingleCrop && !editingWork && (
                  <p className="mt-1 text-xs font-medium text-[#166534]">
                    {t.cropSelector.lockedHint}
                  </p>
                )}
              </div>

              {/* Quantity, Unit, Rate */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {lt.unitLabel}
                  </label>
                  <select
                    value={workUnit}
                    onChange={(e) => setWorkUnit(e.target.value as LabourUnit)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                  >
                    <option value="bag">{lt.unitBag}</option>
                    <option value="qtl">{lt.unitQtl}</option>
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {lt.quantity} ({workUnit === 'bag' ? lt.unitBag : lt.unitQtl}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={workQty}
                    onChange={(e) => setWorkQty(e.target.value)}
                    placeholder="0"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {lt.rate} ({workUnit === 'bag' ? lt.perBag : lt.perQtl})
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={workRate}
                    onChange={(e) => setWorkRate(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              {/* Auto Amount Box */}
              <div className="flex items-center justify-between rounded-xl border border-[#166534]/30 bg-emerald-50/60 px-4 py-3.5">
                <span className="text-sm font-semibold text-[#166534]">{lt.amount}</span>
                <span className="font-mono-num text-xl font-bold text-slate-900">
                  {formatINR(computedWorkAmount)}
                </span>
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setWorkModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingWork || groups.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingWork ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Labour Payment */}
      {payModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingPayment ? lt.editPayment : lt.addPayment}
              </h2>
              <button
                type="button"
                onClick={() => setPayModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {payError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {payError}
              </div>
            )}

            <form onSubmit={handleSavePayment} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.date} *
                </label>
                <input
                  type="date"
                  required
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.group} *
                </label>
                {groups.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                    {lt.needGroupWarning}
                  </div>
                ) : (
                  <select
                    required
                    value={payGroupId}
                    onChange={(e) => setPayGroupId(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  >
                    {(activeGroups.length > 0 ? activeGroups : groups).map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.mode}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['cash', 'upi'] as LabourPaymentMode[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMode(m)}
                      className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        payMode === m
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {m === 'cash' ? lt.cash : lt.upi}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.amount} *
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="0.00"
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {lt.remarks}
                </label>
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਹਫ਼ਤਾਵਾਰੀ ਭੁਗਤਾਨ' : 'Weekly settlement'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setPayModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingPay || groups.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingPay ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
