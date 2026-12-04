import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Download,
  Edit3,
  HandCoins,
  MessageCircle,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {calcKisanAamadLabourTotal} from '../lib/aamadLabour';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {calculateKisanUdhaarLedger} from '../lib/interest';
import {buildPartyBreakdownRows, getMainKisans} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildKisanLedgerSlipHtml, buildWapsiReceiptHtml} from '../lib/slipHtml';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import {KisanTypeAheadSelect} from './KisanTypeAheadSelect';
import type {
  Aamad,
  Boli,
  Firm,
  FirmSettings,
  JForm,
  Kisan,
  KisanPayment,
  Lang,
  Udhaar,
  UdhaarType,
  Wapsi,
  WapsiMode,
} from '../types/mandi';

interface UdhaarViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
}

type UdhaarTab = 'due_list' | 'ledger' | 'udhaar' | 'wapsi';

const UDHAAR_TYPES: UdhaarType[] = [
  'cash',
  'upi',
  'bank',
  'khad',
  'beej',
  'dawai',
  'other',
];

const WAPSI_MODES: WapsiMode[] = ['cash', 'upi', 'bank', 'cheque', 'fasal_adjust'];

const GOODS_TYPES: UdhaarType[] = ['khad', 'beej', 'dawai', 'other'];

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

function getNextReceiptNo(allRows: Wapsi[]): string {
  let maxNum = 0;
  for (const r of allRows) {
    const match = /^R(\d+)$/i.exec(r.receipt_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `R${String(maxNum + 1).padStart(4, '0')}`;
}

export const UdhaarView: React.FC<UdhaarViewProps> = ({lang, activeFirm, settings}) => {
  const t = TEXT[lang];
  const ut = t.udhaar;
  const todayISO = getTodayISO();

  const allocationMode = settings?.udhaar_allocation_mode || 'interest_first';
  const freeDays = Math.max(0, Math.round(Number(settings?.udhaar_free_days ?? 0)));
  const firmDefaultRate = Number(settings?.default_interest_rate_monthly ?? 1.5);

  const [activeTab, setActiveTab] = useState<UdhaarTab>('due_list');
  const [loading, setLoading] = useState(true);

  const [allKisans, setAllKisans] = useState<Kisan[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [udhaarList, setUdhaarList] = useState<Udhaar[]>([]);
  const [wapsiList, setWapsiList] = useState<Wapsi[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jformList, setJformList] = useState<JForm[]>([]);
  const [kisanPayments, setKisanPayments] = useState<KisanPayment[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());

  // Filters
  const [asOnDate, setAsOnDate] = useState(todayISO);
  const [kisanFilter, setKisanFilter] = useState('all');
  const [minDue, setMinDue] = useState('');
  const [ledgerKisanId, setLedgerKisanId] = useState('');

  // Udhaar Modal
  const [uModalOpen, setUModalOpen] = useState(false);
  const [editingUdhaar, setEditingUdhaar] = useState<Udhaar | null>(null);
  const [uDate, setUDate] = useState(todayISO);
  const [uKisanId, setUKisanId] = useState('');
  const [uType, setUType] = useState<UdhaarType>('cash');
  const [uItemName, setUItemName] = useState('');
  const [uItemQty, setUItemQty] = useState('');
  const [uAmount, setUAmount] = useState('');
  const [uRate, setURate] = useState(String(firmDefaultRate));
  const [uRemarks, setURemarks] = useState('');
  const [savingU, setSavingU] = useState(false);
  const [uError, setUError] = useState<string | null>(null);

  // Wapsi Modal
  const [wModalOpen, setWModalOpen] = useState(false);
  const [editingWapsi, setEditingWapsi] = useState<Wapsi | null>(null);
  const [wReceiptNo, setWReceiptNo] = useState('R0001');
  const [wDate, setWDate] = useState(todayISO);
  const [wKisanId, setWKisanId] = useState('');
  const [wMode, setWMode] = useState<WapsiMode>('cash');
  const [wAmount, setWAmount] = useState('');
  const [wUpiRef, setWUpiRef] = useState('');
  const [wRemarks, setWRemarks] = useState('');
  const [savingW, setSavingW] = useState(false);
  const [wError, setWError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [kisanRows, aamadRows, udhaarRows, wapsiRows, boliRows, jfRows, payRows, pMap] =
        await Promise.all([
          db.list<Kisan>('kisan', activeFirm.id),
          db.list<Aamad>('aamad', activeFirm.id),
          db.list<Udhaar>('udhaar', activeFirm.id),
          db.list<Wapsi>('wapsi', activeFirm.id),
          db.list<Boli>('boli', activeFirm.id),
          db.list<JForm>('jforms', activeFirm.id),
          db.list<KisanPayment>('kisan_payments', activeFirm.id),
          db.getPhotoMap(activeFirm.id),
        ]);
      const mainRows = getMainKisans(kisanRows);
      setAllKisans(kisanRows);
      setAamadList(aamadRows);
      setUdhaarList(
        [...udhaarRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setWapsiList(
        [...wapsiRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.receipt_no.localeCompare(a.receipt_no)
        )
      );
      setBoliList(boliRows);
      setJformList(jfRows);
      setKisanPayments(payRows);
      setPhotoMap(pMap);
      setLedgerKisanId((prev) =>
        prev && mainRows.some((k) => k.id === prev) ? prev : mainRows[0]?.id || ''
      );
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const allKisanMap = useMemo(() => new Map(allKisans.map((k) => [k.id, k])), [allKisans]);
  const kisans = useMemo(() => getMainKisans(allKisans), [allKisans]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const activeKisans = useMemo(() => kisans.filter((k) => k.is_active), [kisans]);

  // Calculate ledger for every Kisan as on `asOnDate`
  const {kisanLedgers, ledgerByKisanId, summaryTotals} = useMemo(() => {
    const map = new Map<string, ReturnType<typeof calculateKisanUdhaarLedger>>();
    const rows = kisans.map((kisan) => {
      const ledger = calculateKisanUdhaarLedger({
        kisan,
        udhaarEntries: udhaarList,
        wapsiEntries: wapsiList,
        asOnDate: asOnDate || todayISO,
        allocationMode,
        freeDays,
        defaultRateMonthly: firmDefaultRate,
      });
      map.set(kisan.id, ledger);
      return {kisan, ledger};
    });

    const totalUdhaar = round2(rows.reduce((s, r) => s + r.ledger.totalUdhaar, 0));
    const totalWapsi = round2(rows.reduce((s, r) => s + r.ledger.totalWapsi, 0));
    const totalInterest = round2(rows.reduce((s, r) => s + r.ledger.interestDue, 0));
    const totalDue = round2(rows.reduce((s, r) => s + r.ledger.totalDue, 0));

    return {
      kisanLedgers: rows,
      ledgerByKisanId: map,
      summaryTotals: {totalUdhaar, totalWapsi, totalInterest, totalDue},
    };
  }, [kisans, udhaarList, wapsiList, asOnDate, todayISO, allocationMode, freeDays, firmDefaultRate]);

  // Filtered & sorted (highest due first) Kisan-wise due list
  const filteredDueList = useMemo(() => {
    const minVal = Number(minDue) || 0;
    return kisanLedgers
      .filter(({kisan, ledger}) => {
        if (kisanFilter !== 'all' && kisan.id !== kisanFilter) return false;
        if (minDue !== '' && ledger.totalDue < minVal) return false;
        // If no filter active, still show anyone with activity or due (or all kisans if needed)
        if (minDue === '' && kisanFilter === 'all') {
          return ledger.totalUdhaar > 0 || ledger.totalWapsi > 0 || ledger.totalDue > 0;
        }
        return true;
      })
      .sort((a, b) => b.ledger.totalDue - a.ledger.totalDue);
  }, [kisanLedgers, kisanFilter, minDue]);

  const filteredUdhaarEntries = useMemo(() => {
    return udhaarList.filter((u) => {
      if (asOnDate && u.date > asOnDate) return false;
      if (kisanFilter !== 'all' && u.kisan_id !== kisanFilter) return false;
      return true;
    });
  }, [udhaarList, asOnDate, kisanFilter]);

  const filteredWapsiEntries = useMemo(() => {
    return wapsiList.filter((w) => {
      if (asOnDate && w.date > asOnDate) return false;
      if (kisanFilter !== 'all' && w.kisan_id !== kisanFilter) return false;
      return true;
    });
  }, [wapsiList, asOnDate, kisanFilter]);

  const activeLedgerKisan = ledgerKisanId ? kisanMap.get(ledgerKisanId) : kisans[0];
  const activeLedger = activeLedgerKisan ? ledgerByKisanId.get(activeLedgerKisan.id) : undefined;

  const activePartyBreakdown = useMemo(() => {
    if (!activeLedgerKisan) return [];
    const cutoff = asOnDate || todayISO;
    const jformByBoli = new Map(jformList.map((jf) => [jf.boli_id, jf]));
    const paidByBoli = new Map<string, number>();
    for (const p of kisanPayments) {
      if (cutoff && p.date > cutoff) continue;
      paidByBoli.set(p.boli_id, round2((paidByBoli.get(p.boli_id) || 0) + (Number(p.amount) || 0)));
    }
    const scopedBolis = boliList.filter((b) => !cutoff || b.date <= cutoff);
    return buildPartyBreakdownRows({
      mainKisanId: activeLedgerKisan.id,
      boliRows: scopedBolis,
      jformByBoli,
      paidByBoli,
      kisanMap: allKisanMap,
      lang,
    });
  }, [activeLedgerKisan, asOnDate, todayISO, jformList, kisanPayments, boliList, allKisanMap, lang]);

  const partyBreakdownTotals = useMemo(() => {
    return activePartyBreakdown.reduce(
      (acc, r) => ({
        qtl: round2(acc.qtl + r.qtl),
        amount: round2(acc.amount + r.amount),
        paid: round2(acc.paid + r.paid),
        balance: round2(acc.balance + r.balance),
      }),
      {qtl: 0, amount: 0, paid: 0, balance: 0}
    );
  }, [activePartyBreakdown]);

  const activeAamadLabour = useMemo(() => {
    if (!activeLedgerKisan) return 0;
    return calcKisanAamadLabourTotal({
      aamadRows: aamadList,
      kisanId: activeLedgerKisan.id,
      cropFilter: 'all',
      asOnDate: asOnDate || todayISO,
    });
  }, [activeLedgerKisan, aamadList, asOnDate, todayISO]);

  const netCropPayableAfterLabour = useMemo(
    () => round2(Math.max(0, partyBreakdownTotals.balance - activeAamadLabour)),
    [partyBreakdownTotals.balance, activeAamadLabour]
  );

  const ledgerCropSummary = useMemo(
    () =>
      activePartyBreakdown.length > 0 || activeAamadLabour > 0
        ? {
            netCropSale: partyBreakdownTotals.amount,
            paidAmount: partyBreakdownTotals.paid,
            labourDeduction: activeAamadLabour,
            netPayableAfterLabour: netCropPayableAfterLabour,
          }
        : undefined,
    [
      activePartyBreakdown.length,
      activeAamadLabour,
      partyBreakdownTotals.amount,
      partyBreakdownTotals.paid,
      netCropPayableAfterLabour,
    ]
  );

  const modalKisansPool = useMemo(
    () => (activeKisans.length > 0 ? activeKisans : kisans),
    [activeKisans, kisans]
  );

  // --- Udhaar Modal Handlers ---
  const openAddUdhaar = (preKisanId?: string) => {
    setUError(null);
    setEditingUdhaar(null);
    const chosenId = preKisanId || activeKisans[0]?.id || kisans[0]?.id || '';
    const chosenK = kisanMap.get(chosenId);
    setUDate(todayISO);
    setUKisanId(chosenId);
    setUType('cash');
    setUItemName('');
    setUItemQty('');
    setUAmount('');
    setURate(
      String(
        chosenK && Number(chosenK.interest_rate_monthly) >= 0
          ? chosenK.interest_rate_monthly
          : firmDefaultRate
      )
    );
    setURemarks('');
    setUModalOpen(true);
  };

  const openEditUdhaar = (row: Udhaar) => {
    setUError(null);
    setEditingUdhaar(row);
    setUDate(row.date);
    setUKisanId(row.kisan_id);
    setUType(row.type);
    setUItemName(row.item_name || '');
    setUItemQty(row.item_qty || '');
    setUAmount(String(row.amount));
    setURate(String(row.interest_rate_monthly));
    setURemarks(row.remarks || '');
    setUModalOpen(true);
  };

  const handleUKisanChange = (nextId: string) => {
    setUKisanId(nextId);
    const k = kisanMap.get(nextId);
    if (k && !editingUdhaar) {
      setURate(String(k.interest_rate_monthly ?? firmDefaultRate));
    }
  };

  // Live credit limit check
  const creditLimitCheck = useMemo(() => {
    const k = kisanMap.get(uKisanId);
    if (!k || Number(k.credit_limit) <= 0) return {exceeds: false, limit: 0, projected: 0};
    const currentLedger = ledgerByKisanId.get(k.id);
    const currentDue = currentLedger ? currentLedger.totalDue : 0;
    const prevAmt = editingUdhaar && editingUdhaar.kisan_id === k.id ? editingUdhaar.amount : 0;
    const nextAmt = Math.max(0, Number(uAmount) || 0);
    const projected = round2(currentDue - prevAmt + nextAmt);
    return {
      exceeds: projected > Number(k.credit_limit),
      limit: Number(k.credit_limit),
      projected,
    };
  }, [kisanMap, uKisanId, ledgerByKisanId, editingUdhaar, uAmount]);

  const handleSaveUdhaar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!uKisanId) {
      setUError(t.aamad.noKisansWarning);
      return;
    }
    const amt = round2(Math.max(0, Number(uAmount) || 0));
    if (amt <= 0) {
      setUError(
        lang === 'pa' ? 'ਰਕਮ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter amount greater than 0.'
      );
      return;
    }

    setSavingU(true);
    setUError(null);
    try {
      await db.save<Udhaar>('udhaar', {
        id: editingUdhaar?.id,
        firm_id: activeFirm.id,
        date: uDate || todayISO,
        kisan_id: uKisanId,
        type: uType,
        item_name: GOODS_TYPES.includes(uType) ? uItemName.trim() : '',
        item_qty: GOODS_TYPES.includes(uType) ? uItemQty.trim() : '',
        amount: amt,
        interest_rate_monthly: Math.max(0, Number(uRate) || 0),
        remarks: uRemarks.trim(),
      });
      setUModalOpen(false);
      await loadData();
    } catch (err) {
      setUError(err instanceof Error ? err.message : 'Failed to save udhaar');
    } finally {
      setSavingU(false);
    }
  };

  const handleDeleteUdhaar = async (row: Udhaar) => {
    await db.remove('udhaar', row.id);
    await loadData();
  };

  // --- Wapsi Modal Handlers ---
  const openAddWapsi = async (preKisanId?: string) => {
    setWError(null);
    setEditingWapsi(null);
    const allIncludingDeleted = await db.list<Wapsi>('wapsi', activeFirm.id, {
      includeDeleted: true,
    });
    setWReceiptNo(getNextReceiptNo(allIncludingDeleted));
    setWDate(todayISO);
    setWKisanId(preKisanId || activeKisans[0]?.id || kisans[0]?.id || '');
    setWMode('cash');
    setWAmount('');
    setWUpiRef('');
    setWRemarks('');
    setWModalOpen(true);
  };

  const openEditWapsi = (row: Wapsi) => {
    setWError(null);
    setEditingWapsi(row);
    setWReceiptNo(row.receipt_no);
    setWDate(row.date);
    setWKisanId(row.kisan_id);
    setWMode(row.mode);
    setWAmount(String(row.amount));
    setWUpiRef(row.upi_ref || '');
    setWRemarks(row.remarks || '');
    setWModalOpen(true);
  };

  const handleSaveWapsi = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!wKisanId) {
      setWError(t.aamad.noKisansWarning);
      return;
    }
    const amt = round2(Math.max(0, Number(wAmount) || 0));
    if (amt <= 0) {
      setWError(
        lang === 'pa' ? 'ਰਕਮ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter amount greater than 0.'
      );
      return;
    }

    setSavingW(true);
    setWError(null);
    try {
      await db.save<Wapsi>('wapsi', {
        id: editingWapsi?.id,
        firm_id: activeFirm.id,
        receipt_no: wReceiptNo.trim() || 'R0001',
        date: wDate || todayISO,
        kisan_id: wKisanId,
        mode: wMode,
        amount: amt,
        upi_ref: wUpiRef.trim(),
        remarks: wRemarks.trim(),
      });
      setWModalOpen(false);
      await loadData();
    } catch (err) {
      setWError(err instanceof Error ? err.message : 'Failed to save wapsi');
    } finally {
      setSavingW(false);
    }
  };

  const handleDeleteWapsi = async (row: Wapsi) => {
    await db.remove('wapsi', row.id);
    await loadData();
  };

  const openKisanLedgerTab = (kisanId: string) => {
    setLedgerKisanId(kisanId);
    setActiveTab('ledger');
  };

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{ut.title}</h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {t.cropSelector.debtCommonBadge}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {activeFirm.name} · {ut.asOnDate}:{' '}
            <span className="font-mono-num font-semibold text-slate-700">
              {formatDateIN(asOnDate || todayISO)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => openAddUdhaar(activeTab === 'ledger' ? ledgerKisanId : undefined)}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap sm:flex-none"
          >
            <ArrowUpRight className="h-4 w-4" />
            <span>{ut.addUdhaar}</span>
          </button>
          <button
            type="button"
            onClick={() => openAddWapsi(activeTab === 'ledger' ? ledgerKisanId : undefined)}
            className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#166534] bg-white px-4 py-2.5 text-sm font-semibold text-[#166534] transition-colors hover:bg-emerald-50 whitespace-nowrap sm:flex-none"
          >
            <ArrowDownLeft className="h-4 w-4" />
            <span>{ut.addWapsi}</span>
          </button>
        </div>
      </div>

      {/* Top 4 Summary Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{ut.totalUdhaarCard}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(summaryTotals.totalUdhaar)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{ut.totalWapsiCard}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(summaryTotals.totalWapsi)}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{ut.totalInterestCard}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {formatINR(summaryTotals.totalInterest)}
          </div>
        </div>

        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{ut.totalDueCard}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-[#166534]">
            {formatINR(summaryTotals.totalDue)}
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5 sm:grid-cols-4">
        {(
          [
            {key: 'due_list', label: ut.tabDueList},
            {key: 'ledger', label: ut.tabLedger},
            {key: 'udhaar', label: ut.tabUdhaar},
            {key: 'wapsi', label: ut.tabWapsi},
          ] as Array<{key: UdhaarTab; label: string}>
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

      {/* Filters Bar */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              {ut.asOnDate}
            </label>
            <input
              type="date"
              value={asOnDate}
              onChange={(e) => setAsOnDate(e.target.value || todayISO)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          {activeTab === 'ledger' ? (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-500">{ut.kisan}</label>
              <KisanTypeAheadSelect
                lang={lang}
                value={activeLedgerKisan?.id || ''}
                onChange={(id) => setLedgerKisanId(id)}
                photoMap={photoMap}
                options={kisans.map((k) => ({
                  id: k.id,
                  name: k.name,
                  code: k.code,
                  village: k.village,
                  mobile: k.mobile,
                  label: `${k.code} · ${k.name}`,
                  sublabel: [k.village, k.mobile].filter(Boolean).join(' · '),
                }))}
              />
            </div>
          ) : (
            <>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">{ut.kisan}</label>
                <select
                  value={kisanFilter}
                  onChange={(e) => setKisanFilter(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                >
                  <option value="all">{t.boli.allKisans}</option>
                  {kisans.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.code} · {k.name}
                    </option>
                  ))}
                </select>
              </div>

              {activeTab === 'due_list' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {ut.minDue}
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={minDue}
                      onChange={(e) => setMinDue(e.target.value)}
                      placeholder="0"
                      className="font-mono-num min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                    {(kisanFilter !== 'all' || minDue !== '' || asOnDate !== todayISO) && (
                      <button
                        type="button"
                        onClick={() => {
                          setAsOnDate(todayISO);
                          setKisanFilter('all');
                          setMinDue('');
                        }}
                        title={t.boli.clearFilters}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* TAB 1: KISAN-WISE DUE LIST (sorted by highest due) */}
      {activeTab === 'due_list' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredDueList.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <HandCoins className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{ut.emptyDueList}</p>
            </div>
          ) : (
            <>
              {/* Mobile Due List Cards */}
              <div className="space-y-3 md:hidden">
                {filteredDueList.map(({kisan, ledger}) => (
                  <div key={kisan.id} className="rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-2.5">
                        <KisanAvatar
                          name={kisan.name}
                          photoUrl={photoMap.get(kisan.id)}
                          subtitle={kisan.village}
                          size="sm"
                          lang={lang}
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-base font-bold text-slate-900">
                            {kisan.name}
                          </h3>
                          <div className="text-xs text-slate-500">
                            <span className="font-mono-num">{kisan.code}</span>
                            {kisan.village ? ` · ${kisan.village}` : ''}
                            {formatMaskedAadhaar(kisan.aadhaar_no) ? (
                              <span className="font-mono-num">
                                {' '}
                                · {formatMaskedAadhaar(kisan.aadhaar_no)}
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-[11px] font-medium text-slate-500">{ut.totalDue}</div>
                        <div className="font-mono-num text-lg font-bold text-[#166534]">
                          {formatINR(ledger.totalDue)}
                        </div>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-2.5 text-xs text-slate-600">
                      <div>
                        {ut.principalDue}:{' '}
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatINR(ledger.principalDue)}
                        </span>
                      </div>
                      <div className="text-right">
                        {ut.interestDue}:{' '}
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatINR(ledger.interestDue)}
                        </span>
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => openKisanLedgerTab(kisan.id)}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-800"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-[#166534]" />
                        <span>{ut.viewLedger}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddUdhaar(kisan.id)}
                        className="min-h-[40px] rounded-xl bg-[#166534] px-2 text-xs font-semibold text-white"
                      >
                        + {t.nav.udhaar}
                      </button>
                      <button
                        type="button"
                        onClick={() => openAddWapsi(kisan.id)}
                        className="min-h-[40px] rounded-xl border border-[#166534] bg-white px-2 text-xs font-semibold text-[#166534]"
                      >
                        + {ut.addWapsi.split(' ').slice(-1)[0]}
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Due List Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{t.kisan.code}</th>
                      <th className="py-3 px-3">{ut.kisan}</th>
                      <th className="py-3 px-3">{t.kisan.village}</th>
                      <th className="py-3 px-3 text-right">{ut.totalUdhaarCard}</th>
                      <th className="py-3 px-3 text-right">{ut.totalWapsiCard}</th>
                      <th className="py-3 px-3 text-right">{ut.principalDue}</th>
                      <th className="py-3 px-3 text-right">{ut.interestDue}</th>
                      <th className="py-3 px-3 text-right">{ut.totalDue}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredDueList.map(({kisan, ledger}) => (
                      <tr key={kisan.id} className="hover:bg-slate-50">
                        <td className="font-mono-num py-3.5 pr-3 font-bold text-[#166534]">
                          {kisan.code}
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-slate-900">
                          <div className="flex items-center gap-2">
                            <KisanAvatar
                              name={kisan.name}
                              photoUrl={photoMap.get(kisan.id)}
                              subtitle={kisan.village}
                              size="xs"
                              lang={lang}
                            />
                            <div className="min-w-0">
                              <span className="truncate block">{kisan.name}</span>
                              {formatMaskedAadhaar(kisan.aadhaar_no) && (
                                <span className="font-mono-num block text-xs font-normal text-slate-500">
                                  {formatMaskedAadhaar(kisan.aadhaar_no)}
                                </span>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-slate-600">{kisan.village || '—'}</td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                          {formatINR(ledger.totalUdhaar)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                          {formatINR(ledger.totalWapsi)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                          {formatINR(ledger.principalDue)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right text-slate-800">
                          {formatINR(ledger.interestDue)}
                        </td>
                        <td className="font-mono-num py-3.5 px-3 text-right font-bold text-[#166534]">
                          {formatINR(ledger.totalDue)}
                        </td>
                        <td className="py-3.5 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openKisanLedgerTab(kisan.id)}
                              className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              {ut.viewLedger}
                            </button>
                            <button
                              type="button"
                              onClick={() => openAddWapsi(kisan.id)}
                              className="min-h-[36px] rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d]"
                            >
                              {ut.addWapsi}
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>
      )}

      {/* TAB 2: KISAN LEDGER (Chronological Udhaar & Wapsi + Segmented Interest Breakdown) */}
      {activeTab === 'ledger' && (
        <div className="space-y-5">
          {!activeLedgerKisan || !activeLedger ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
              {t.aamad.noKisansWarning}
            </div>
          ) : (
            <>
              {/* Ledger Totals Row */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-500">{ut.principalDue}</div>
                  <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
                    {formatINR(activeLedger.principalDue)}
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4">
                  <div className="text-xs font-semibold text-slate-500">{ut.interestDue}</div>
                  <div className="font-mono-num mt-1.5 text-2xl font-bold text-slate-900">
                    {formatINR(activeLedger.interestDue)}
                  </div>
                </div>
                <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
                  <div className="text-xs font-semibold text-[#166534]">{ut.totalDue}</div>
                  <div className="font-mono-num mt-1.5 text-2xl font-bold text-[#166534]">
                    {formatINR(activeLedger.totalDue)}
                  </div>
                </div>
              </div>

              {/* Chronological Udhaar + Wapsi Ledger */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-3">
                    <KisanAvatar
                      name={activeLedgerKisan.name}
                      photoUrl={photoMap.get(activeLedgerKisan.id)}
                      subtitle={[activeLedgerKisan.village, activeLedgerKisan.mobile]
                        .filter(Boolean)
                        .join(' · ')}
                      size="md"
                      lang={lang}
                    />
                    <div>
                      <h2 className="text-base font-bold text-slate-900">
                        {ut.ledgerTitle} · {activeLedgerKisan.name} ({activeLedgerKisan.code})
                      </h2>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {allocationMode === 'principal_first' ? t.principalFirst : t.interestFirst} ·{' '}
                        {t.udhaarFreeDays}: {freeDays}
                        {formatMaskedAadhaar(activeLedgerKisan.aadhaar_no)
                          ? ` · ${t.kisan.aadhaarLabelShort}: ${formatMaskedAadhaar(activeLedgerKisan.aadhaar_no)}`
                          : ''}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        const html = buildKisanLedgerSlipHtml(
                          lang,
                          activeFirm,
                          activeLedgerKisan,
                          activeLedger,
                          settings?.show_kisan_photo_on_slips
                            ? photoMap.get(activeLedgerKisan.id)
                            : undefined,
                          ledgerCropSummary
                        );
                        const filename = `ledger_${activeLedgerKisan.code}_${activeLedger.asOnDate}.pdf`;
                        const blob = await makePdf(html, filename, {
                          firm: activeFirm,
                          dateLabel: formatDateIN(activeLedger.asOnDate),
                        });
                        const msg = buildDocMessage(settings, 'ledger', {
                          kisan: activeLedgerKisan.name,
                          aadhaar: formatMaskedAadhaar(activeLedgerKisan.aadhaar_no),
                          firm: activeFirm.name,
                          amount: formatINR(activeLedger.totalDue),
                          due: formatINR(activeLedger.totalDue),
                          date: formatDateIN(activeLedger.asOnDate),
                          slipno: activeLedgerKisan.code,
                        });
                        await sharePdf(blob, filename, msg, activeLedgerKisan.mobile);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#166534] px-3.5 text-xs font-semibold text-white hover:bg-[#14532d]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>{t.pdfShare.shareWhatsApp}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const html = buildKisanLedgerSlipHtml(
                          lang,
                          activeFirm,
                          activeLedgerKisan,
                          activeLedger,
                          settings?.show_kisan_photo_on_slips
                            ? photoMap.get(activeLedgerKisan.id)
                            : undefined,
                          ledgerCropSummary
                        );
                        const filename = `ledger_${activeLedgerKisan.code}_${activeLedger.asOnDate}.pdf`;
                        const blob = await makePdf(html, filename, {
                          firm: activeFirm,
                          dateLabel: formatDateIN(activeLedger.asOnDate),
                        });
                        downloadPdfBlob(blob, filename);
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5 text-[#166534]" />
                      <span>{t.pdfShare.downloadPdf}</span>
                    </button>
                  </div>
                </div>

                {activeLedger.events.length === 0 ? (
                  <p className="mt-4 text-sm text-slate-500">{ut.emptyDueList}</p>
                ) : (
                  <>
                    {/* Mobile Ledger Event Cards */}
                    <div className="mt-4 space-y-2.5 md:hidden">
                      {activeLedger.events.map((ev) => (
                        <div
                          key={ev.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/40 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="flex items-center gap-2 text-xs text-slate-500">
                                <span className="font-mono-num">{formatDateIN(ev.date)}</span>
                                <span aria-hidden="true">·</span>
                                <span
                                  className={`font-semibold ${
                                    ev.kind === 'wapsi' ? 'text-[#166534]' : 'text-slate-800'
                                  }`}
                                >
                                  {ev.kind === 'opening'
                                    ? ut.openingBalance
                                    : ev.kind === 'udhaar'
                                      ? ut.types[ev.label as UdhaarType]
                                      : ut.modes[ev.label as WapsiMode]}
                                </span>
                              </div>
                              {ev.sublabel && (
                                <div className="mt-1 text-xs text-slate-600">{ev.sublabel}</div>
                              )}
                            </div>
                            <div className="text-right shrink-0">
                              <div
                                className={`font-mono-num text-base font-bold ${
                                  ev.kind === 'wapsi' ? 'text-[#166534]' : 'text-slate-900'
                                }`}
                              >
                                {ev.udhaarAmount > 0
                                  ? `+${formatINR(ev.udhaarAmount)}`
                                  : `-${formatINR(ev.wapsiAmount)}`}
                              </div>
                              <div className="font-mono-num text-xs text-slate-500">
                                {ut.runningPrincipal}: {formatINR(ev.runningPrincipal)}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Desktop Ledger Table */}
                    <div className="mt-4 hidden overflow-x-auto md:block">
                      <table className="w-full min-w-[780px] border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                            <th className="py-2.5 pr-3">{ut.date}</th>
                            <th className="py-2.5 px-3">{ut.type}</th>
                            <th className="py-2.5 px-3">{ut.remarks}</th>
                            <th className="py-2.5 px-3 text-right">{t.nav.udhaar} (+)</th>
                            <th className="py-2.5 px-3 text-right">{ut.totalWapsiCard} (-)</th>
                            <th className="py-2.5 pl-3 text-right">{ut.runningPrincipal}</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {activeLedger.events.map((ev) => (
                            <tr key={ev.id} className="hover:bg-slate-50">
                              <td className="font-mono-num py-3 pr-3 text-slate-700">
                                {formatDateIN(ev.date)}
                              </td>
                              <td className="py-3 px-3 font-medium text-slate-900">
                                {ev.kind === 'opening'
                                  ? ut.openingBalance
                                  : ev.kind === 'udhaar'
                                    ? `${ut.types[ev.label as UdhaarType]} (${ev.ratePerMonthPct}%)`
                                    : ut.modes[ev.label as WapsiMode]}
                              </td>
                              <td className="py-3 px-3 text-slate-600">{ev.sublabel || '—'}</td>
                              <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-900">
                                {ev.udhaarAmount > 0 ? formatINR(ev.udhaarAmount) : '—'}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-semibold text-[#166534]">
                                {ev.wapsiAmount > 0 ? formatINR(ev.wapsiAmount) : '—'}
                              </td>
                              <td className="font-mono-num py-3 pl-3 text-right font-bold text-slate-900">
                                {formatINR(ev.runningPrincipal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </section>

              {/* Segmented Interest Breakdown Rows */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">{ut.breakdownTitle}</h2>

                {activeLedger.segments.length === 0 ? (
                  <p className="mt-3 text-sm text-slate-500">{ut.emptySegments}</p>
                ) : (
                  <div className="mt-3 overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">{ut.from}</th>
                          <th className="py-2.5 px-3">{ut.to}</th>
                          <th className="py-2.5 px-3 text-right">{ut.principal}</th>
                          <th className="py-2.5 px-3 text-right">% / m</th>
                          <th className="py-2.5 px-3 text-right">{ut.months}</th>
                          <th className="py-2.5 px-3 text-right">{ut.days}</th>
                          <th className="py-2.5 pl-3 text-right">{ut.interest}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeLedger.segments.map((seg, idx) => (
                          <tr key={`${seg.fromDate}_${seg.toDate}_${idx}`} className="hover:bg-slate-50">
                            <td className="font-mono-num py-3 pr-3 text-slate-700">
                              {formatDateIN(seg.fromDate)}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-slate-700">
                              {formatDateIN(seg.toDate)}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-900">
                              {formatINR(seg.principal)}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              {seg.ratePerMonthPct.toFixed(2)}%
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                              {seg.months}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                              {seg.days}
                            </td>
                            <td className="font-mono-num py-3 pl-3 text-right font-bold text-[#166534]">
                              {formatINR(seg.interest)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-bold text-slate-900">
                          <td colSpan={6} className="py-3 pr-3 text-xs uppercase text-slate-600">
                            {ut.interestDue}
                          </td>
                          <td className="font-mono-num py-3 pl-3 text-right text-[#166534]">
                            {formatINR(activeLedger.interestDue)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}
              </section>

              {/* Party-wise Breakdown (Main + Linked Parties Crop Sale & Payments) */}
              {activePartyBreakdown.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="text-base font-bold text-slate-900">
                      {ut.partyBreakdownTitle} ({activePartyBreakdown.length})
                    </h2>
                  </div>

                  {/* Mobile Party Breakdown Cards */}
                  <div className="mt-3 space-y-2.5 md:hidden">
                    {activePartyBreakdown.map((row) => (
                      <div
                        key={row.boliId}
                        className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="font-mono-num font-bold text-[#166534]">
                                {row.jformNo}
                              </span>
                              <span className="text-slate-400">·</span>
                              <span className="font-mono-num text-slate-500">
                                {formatDateIN(row.date)}
                              </span>
                              <span
                                className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                                  row.isLinked
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-emerald-200 bg-emerald-50 text-[#166534]'
                                }`}
                              >
                                {row.relationLabel}
                              </span>
                            </div>
                            <div className="mt-1 truncate text-sm font-bold text-slate-900">
                              {row.partyName}
                            </div>
                            <div className="font-mono-num mt-0.5 text-xs text-slate-600">
                              {row.qtl.toFixed(2)} {ut.qtlCol} · {ut.paidCol}:{' '}
                              {formatINR(row.paid)}
                            </div>
                          </div>
                          <div className="text-right shrink-0">
                            <div className="font-mono-num text-sm font-bold text-slate-900">
                              {formatINR(row.amount)}
                            </div>
                            <div
                              className={`font-mono-num text-xs font-semibold ${
                                row.balance > 0.01 ? 'text-amber-700' : 'text-[#166534]'
                              }`}
                            >
                              {ut.balanceCol}: {formatINR(row.balance)}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop Party Breakdown Table */}
                  <div className="mt-3 hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">{ut.partyCol}</th>
                          <th className="py-2.5 px-3">{ut.relationCol}</th>
                          <th className="py-2.5 px-3">{ut.jformNoCol}</th>
                          <th className="py-2.5 px-3 text-right">{ut.qtlCol}</th>
                          <th className="py-2.5 px-3 text-right">{ut.amountCol}</th>
                          <th className="py-2.5 px-3 text-right">{ut.paidCol}</th>
                          <th className="py-2.5 pl-3 text-right">{ut.balanceCol}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activePartyBreakdown.map((row) => (
                          <tr key={row.boliId} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3 font-semibold text-slate-900">
                              <div>{row.partyName}</div>
                              <div className="font-mono-num text-xs font-normal text-slate-500">
                                {formatDateIN(row.date)}
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                  row.isLinked
                                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                                    : 'border-emerald-200 bg-emerald-50 text-[#166534]'
                                }`}
                              >
                                {row.relationLabel}
                              </span>
                            </td>
                            <td className="font-mono-num py-2.5 px-3 font-bold text-[#166534]">
                              {row.jformNo}
                            </td>
                            <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                              {row.qtl.toFixed(2)}
                            </td>
                            <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-slate-900">
                              {formatINR(row.amount)}
                            </td>
                            <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-[#166534]">
                              {formatINR(row.paid)}
                            </td>
                            <td
                              className={`font-mono-num py-2.5 pl-3 text-right font-bold ${
                                row.balance > 0.01 ? 'text-amber-700' : 'text-[#166534]'
                              }`}
                            >
                              {formatINR(row.balance)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-bold text-slate-900">
                          <td colSpan={3} className="py-2.5 pr-3 text-xs uppercase text-slate-600">
                            {t.reports.totalsRow}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right">
                            {partyBreakdownTotals.qtl.toFixed(2)}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right">
                            {formatINR(partyBreakdownTotals.amount)}
                          </td>
                          <td className="font-mono-num py-2.5 px-3 text-right text-[#166534]">
                            {formatINR(partyBreakdownTotals.paid)}
                          </td>
                          <td className="font-mono-num py-2.5 pl-3 text-right text-amber-700">
                            {formatINR(partyBreakdownTotals.balance)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>

                  {/* Crop Sale & Auto Labour Deduction Summary */}
                  <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-sm">
                    <div className="mb-2 text-xs font-bold text-slate-700">
                      {ut.cropSaleSummaryTitle}
                    </div>
                    <div className="space-y-1.5 text-xs sm:text-sm">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">{ut.grossCropNetLabel}</span>
                        <span className="font-mono-num font-semibold text-slate-900">
                          {formatINR(partyBreakdownTotals.amount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">{ut.aamadLabourLine}</span>
                        <span className="font-mono-num font-semibold text-red-700">
                          - {formatINR(activeAamadLabour)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">{ut.alreadyPaidLine}</span>
                        <span className="font-mono-num font-semibold text-slate-700">
                          - {formatINR(partyBreakdownTotals.paid)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between border-t border-slate-200 pt-1.5 font-bold text-[#166534]">
                        <span>{ut.netPayableAfterLabour}</span>
                        <span className="font-mono-num">
                          {formatINR(netCropPayableAfterLabour)}
                        </span>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {activePartyBreakdown.length === 0 && activeAamadLabour > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-semibold text-slate-700">{ut.aamadLabourLine}</span>
                    <span className="font-mono-num font-bold text-red-700">
                      - {formatINR(activeAamadLabour)}
                    </span>
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      )}

      {/* TAB 3: UDHAAR ENTRIES */}
      {activeTab === 'udhaar' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredUdhaarEntries.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-base font-bold text-slate-900">{ut.emptyUdhaar}</p>
              <button
                type="button"
                onClick={() => openAddUdhaar()}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
              >
                <Plus className="h-4 w-4" />
                <span>{ut.addUdhaar}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Udhaar Cards */}
              <div className="space-y-3 md:hidden">
                {filteredUdhaarEntries.map((row) => {
                  const k = kisanMap.get(row.kisan_id);
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <KisanAvatar
                            name={k?.name || '—'}
                            photoUrl={photoMap.get(row.kisan_id)}
                            subtitle={k?.village}
                            size="sm"
                            lang={lang}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono-num">{formatDateIN(row.date)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-[#166534]">
                                {ut.types[row.type]}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{row.interest_rate_monthly}%</span>
                            </div>
                            <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                              {k?.name || '—'}
                            </h3>
                            {row.item_name && (
                              <div className="text-xs text-slate-700">
                                {row.item_name}
                                {row.item_qty ? ` (${row.item_qty})` : ''}
                              </div>
                            )}
                            {row.remarks && (
                              <div className="mt-0.5 text-xs text-slate-500">{row.remarks}</div>
                            )}
                          </div>
                        </div>
                        <div className="font-mono-num text-lg font-bold text-slate-900 shrink-0">
                          {formatINR(row.amount)}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openEditUdhaar(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{ut.editUdhaar}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteUdhaar(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.kisan.deleteLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Udhaar Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{ut.date}</th>
                      <th className="py-3 px-3">{ut.kisan}</th>
                      <th className="py-3 px-3">{ut.type}</th>
                      <th className="py-3 px-3">{ut.itemName}</th>
                      <th className="py-3 px-3 text-right">{ut.interestRate}</th>
                      <th className="py-3 px-3 text-right">{ut.amount}</th>
                      <th className="py-3 px-3">{ut.remarks}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUdhaarEntries.map((row) => {
                      const k = kisanMap.get(row.kisan_id);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={k?.name || '—'}
                                photoUrl={photoMap.get(row.kisan_id)}
                                subtitle={k?.village}
                                size="xs"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">{k?.name || '—'}</div>
                                <div className="font-mono-num text-xs text-slate-500">
                                  {k?.code || '—'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-[#166534]">
                            {ut.types[row.type]}
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">
                            {row.item_name
                              ? `${row.item_name}${row.item_qty ? ` (${row.item_qty})` : ''}`
                              : '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {Number(row.interest_rate_monthly).toFixed(2)}%
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-slate-900">
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{row.remarks || '—'}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditUdhaar(row)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteUdhaar(row)}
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

      {/* TAB 4: WAPSI ENTRIES */}
      {activeTab === 'wapsi' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredWapsiEntries.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <p className="text-base font-bold text-slate-900">{ut.emptyWapsi}</p>
              <button
                type="button"
                onClick={() => openAddWapsi()}
                className="mt-4 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2 text-sm font-semibold text-white hover:bg-[#14532d]"
              >
                <Plus className="h-4 w-4" />
                <span>{ut.addWapsi}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Wapsi Cards */}
              <div className="space-y-3 md:hidden">
                {filteredWapsiEntries.map((row) => {
                  const k = kisanMap.get(row.kisan_id);
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <KisanAvatar
                            name={k?.name || '—'}
                            photoUrl={photoMap.get(row.kisan_id)}
                            subtitle={k?.village}
                            size="sm"
                            lang={lang}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 text-xs text-slate-500">
                              <span className="font-mono-num font-bold text-[#166534]">
                                {row.receipt_no}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num">{formatDateIN(row.date)}</span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-700">
                                {ut.modes[row.mode]}
                              </span>
                            </div>
                            <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                              {k?.name || '—'}
                            </h3>
                            {(row.upi_ref || row.remarks) && (
                              <div className="mt-0.5 text-xs text-slate-600">
                                {row.upi_ref ? `${ut.upiRef}: ${row.upi_ref}` : ''}
                                {row.upi_ref && row.remarks ? ' · ' : ''}
                                {row.remarks}
                              </div>
                            )}
                          </div>
                        </div>
                        <div className="font-mono-num text-lg font-bold text-[#166534] shrink-0">
                          {formatINR(row.amount)}
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            const dueForKisan = ledgerByKisanId.get(row.kisan_id)?.totalDue ?? 0;
                            const html = buildWapsiReceiptHtml(
                              lang,
                              activeFirm,
                              row,
                              k,
                              dueForKisan,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(row.kisan_id)
                                : undefined
                            );
                            const filename = `wapsi_${row.receipt_no}_${row.date}.pdf`;
                            const blob = await makePdf(html, filename, {
                              firm: activeFirm,
                              dateLabel: formatDateIN(row.date),
                            });
                            const msg = buildDocMessage(settings, 'wapsi', {
                              kisan: k?.name || '—',
                              aadhaar: formatMaskedAadhaar(k?.aadhaar_no),
                              firm: activeFirm.name,
                              amount: formatINR(row.amount),
                              due: formatINR(dueForKisan),
                              date: formatDateIN(row.date),
                              slipno: row.receipt_no,
                            });
                            await sharePdf(blob, filename, msg, k?.mobile);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] text-xs font-semibold text-white hover:bg-[#14532d]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{t.pdfShare.shareWhatsApp}</span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            const dueForKisan = ledgerByKisanId.get(row.kisan_id)?.totalDue ?? 0;
                            const html = buildWapsiReceiptHtml(
                              lang,
                              activeFirm,
                              row,
                              k,
                              dueForKisan,
                              settings?.show_kisan_photo_on_slips
                                ? photoMap.get(row.kisan_id)
                                : undefined
                            );
                            const filename = `wapsi_${row.receipt_no}_${row.date}.pdf`;
                            const blob = await makePdf(html, filename, {
                              firm: activeFirm,
                              dateLabel: formatDateIN(row.date),
                            });
                            downloadPdfBlob(blob, filename);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{t.pdfShare.downloadPdf}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditWapsi(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{ut.editWapsi}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWapsi(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-red-700"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.kisan.deleteLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Wapsi Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{ut.receiptNo}</th>
                      <th className="py-3 px-3">{ut.date}</th>
                      <th className="py-3 px-3">{ut.kisan}</th>
                      <th className="py-3 px-3">{ut.mode}</th>
                      <th className="py-3 px-3">{ut.upiRef}</th>
                      <th className="py-3 px-3 text-right">{ut.amount}</th>
                      <th className="py-3 px-3">{ut.remarks}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredWapsiEntries.map((row) => {
                      const k = kisanMap.get(row.kisan_id);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 font-bold text-[#166534]">
                            {row.receipt_no}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={k?.name || '—'}
                                photoUrl={photoMap.get(row.kisan_id)}
                                subtitle={k?.village}
                                size="xs"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">{k?.name || '—'}</div>
                                <div className="font-mono-num text-xs text-slate-500">
                                  {k?.code || '—'}
                                  {formatMaskedAadhaar(k?.aadhaar_no)
                                    ? ` · ${formatMaskedAadhaar(k?.aadhaar_no)}`
                                    : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-800">
                            {ut.modes[row.mode]}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-600">
                            {row.upi_ref || '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-[#166534]">
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{row.remarks || '—'}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const dueForKisan = ledgerByKisanId.get(row.kisan_id)?.totalDue ?? 0;
                                  const html = buildWapsiReceiptHtml(
                                    lang,
                                    activeFirm,
                                    row,
                                    k,
                                    dueForKisan,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(row.kisan_id)
                                      : undefined
                                  );
                                  const filename = `wapsi_${row.receipt_no}_${row.date}.pdf`;
                                  const blob = await makePdf(html, filename, {
                                    firm: activeFirm,
                                    dateLabel: formatDateIN(row.date),
                                  });
                                  const msg = buildDocMessage(settings, 'wapsi', {
                                    kisan: k?.name || '—',
                                    aadhaar: formatMaskedAadhaar(k?.aadhaar_no),
                                    firm: activeFirm.name,
                                    amount: formatINR(row.amount),
                                    due: formatINR(dueForKisan),
                                    date: formatDateIN(row.date),
                                    slipno: row.receipt_no,
                                  });
                                  await sharePdf(blob, filename, msg, k?.mobile);
                                }}
                                title={t.pdfShare.shareWhatsApp}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  const dueForKisan = ledgerByKisanId.get(row.kisan_id)?.totalDue ?? 0;
                                  const html = buildWapsiReceiptHtml(
                                    lang,
                                    activeFirm,
                                    row,
                                    k,
                                    dueForKisan,
                                    settings?.show_kisan_photo_on_slips
                                      ? photoMap.get(row.kisan_id)
                                      : undefined
                                  );
                                  const filename = `wapsi_${row.receipt_no}_${row.date}.pdf`;
                                  const blob = await makePdf(html, filename, {
                                    firm: activeFirm,
                                    dateLabel: formatDateIN(row.date),
                                  });
                                  downloadPdfBlob(blob, filename);
                                }}
                                title={t.pdfShare.downloadPdf}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-[#166534] hover:bg-slate-50"
                              >
                                <Download className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditWapsi(row)}
                                className="min-h-[36px] rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {t.kisan.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteWapsi(row)}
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

      {/* MODAL: Add / Edit Udhaar */}
      {uModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editingUdhaar ? ut.editUdhaar : ut.addUdhaar}
              </h2>
              <button
                type="button"
                onClick={() => setUModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {uError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {uError}
              </div>
            )}

            {creditLimitCheck.exceeds && (
              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <div>
                  <div className="font-semibold">{ut.creditLimitWarning}</div>
                  <div className="font-mono-num mt-0.5 text-xs">
                    {t.kisan.creditLimit}: {formatINR(creditLimitCheck.limit)} · {ut.totalDue}:{' '}
                    {formatINR(creditLimitCheck.projected)}
                  </div>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveUdhaar} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.date} *
                </label>
                <input
                  type="date"
                  required
                  value={uDate}
                  onChange={(e) => setUDate(e.target.value)}
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              {/* Searchable Kisan Selector */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.kisan} *
                </label>
                {kisans.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {t.aamad.noKisansWarning}
                  </div>
                ) : (
                  <KisanTypeAheadSelect
                    lang={lang}
                    value={uKisanId}
                    onChange={handleUKisanChange}
                    photoMap={photoMap}
                    placeholder={ut.searchKisan}
                    options={modalKisansPool.map((k) => ({
                      id: k.id,
                      name: k.name,
                      code: k.code,
                      village: k.village,
                      mobile: k.mobile,
                      label: `${k.code} · ${k.name}`,
                      sublabel: [k.village, k.mobile].filter(Boolean).join(' · '),
                    }))}
                  />
                )}
              </div>

              {/* Udhaar Type */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.type} *
                </label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {UDHAAR_TYPES.map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setUType(tp)}
                      className={`min-h-[44px] rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                        uType === tp
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {ut.types[tp]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Item Name & Qty for Goods */}
              {GOODS_TYPES.includes(uType) && (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      {ut.itemName}
                    </label>
                    <input
                      type="text"
                      value={uItemName}
                      onChange={(e) => setUItemName(e.target.value)}
                      placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: ਯੂਰੀਆ / DAP' : 'e.g. Urea / DAP'}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-sm font-medium text-slate-700">
                      {ut.itemQty}
                    </label>
                    <input
                      type="text"
                      value={uItemQty}
                      onChange={(e) => setUItemQty(e.target.value)}
                      placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: 10 ਥੈਲੇ' : 'e.g. 10 bags'}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.amount} *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={uAmount}
                    onChange={(e) => setUAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.interestRate}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={uRate}
                    onChange={(e) => setURate(e.target.value)}
                    placeholder="1.50"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.remarks}
                </label>
                <input
                  type="text"
                  value={uRemarks}
                  onChange={(e) => setURemarks(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setUModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingU || kisans.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingU ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: Add / Edit Wapsi */}
      {wModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingWapsi ? ut.editWapsi : ut.addWapsi}
                </h2>
                <p className="font-mono-num mt-0.5 text-xs font-bold text-[#166534]">
                  {wReceiptNo}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setWModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {wError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {wError}
              </div>
            )}

            <form onSubmit={handleSaveWapsi} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.receiptNo}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={wReceiptNo}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-bold text-[#166534]"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={wDate}
                    onChange={(e) => setWDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              {/* Searchable Kisan Selector */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.kisan} *
                </label>
                {kisans.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {t.aamad.noKisansWarning}
                  </div>
                ) : (
                  <KisanTypeAheadSelect
                    lang={lang}
                    value={wKisanId}
                    onChange={(id) => setWKisanId(id)}
                    photoMap={photoMap}
                    placeholder={ut.searchKisan}
                    options={modalKisansPool.map((k) => ({
                      id: k.id,
                      name: k.name,
                      code: k.code,
                      village: k.village,
                      mobile: k.mobile,
                      label: `${k.code} · ${k.name}`,
                      sublabel: [k.village, k.mobile].filter(Boolean).join(' · '),
                    }))}
                  />
                )}
              </div>

              {/* Wapsi Mode */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.mode} *
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {WAPSI_MODES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setWMode(m)}
                      className={`min-h-[46px] rounded-xl border px-2 text-xs font-semibold transition-colors ${
                        wMode === m
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {ut.modes[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.amount} *
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    step="0.01"
                    value={wAmount}
                    onChange={(e) => setWAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {ut.upiRef}
                  </label>
                  <input
                    type="text"
                    value={wUpiRef}
                    onChange={(e) => setWUpiRef(e.target.value)}
                    placeholder="UTR / Ref"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {ut.remarks}
                </label>
                <input
                  type="text"
                  value={wRemarks}
                  onChange={(e) => setWRemarks(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setWModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={savingW || kisans.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {savingW ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
