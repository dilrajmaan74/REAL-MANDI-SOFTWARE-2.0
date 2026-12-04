import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  Edit3,
  ExternalLink,
  Lock,
  PieChart,
  Plus,
  Printer,
  RotateCcw,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import type {
  Buyer,
  Firm,
  Kisan,
  KisanPayment,
  LabourGroup,
  LabourPayment,
  Lang,
  Lifting,
  ModuleKey,
  RokerAccount,
  RokerDayClose,
  RokerPresetHead,
  RokerVoucher,
  RokerVoucherType,
  Udhaar,
  Wapsi,
} from '../types/mandi';

interface RokerViewProps {
  lang: Lang;
  activeFirm: Firm;
  onNavigate: (mod: ModuleKey) => void;
}

type RokerTab = 'cashbook' | 'expenses';
type ViewMode = 'day' | 'range';

const PRESET_HEADS: RokerPresetHead[] = [
  'expense',
  'rent',
  'salary',
  'chai_pani',
  'other',
];

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getMonthStartISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  return `${yyyy}-${mm}-01`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function getNextVoucherNo(rows: RokerVoucher[]): string {
  let maxNum = 0;
  for (const r of rows) {
    const match = /^V(\d+)$/i.exec(r.voucher_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `V${String(maxNum + 1).padStart(4, '0')}`;
}

interface CashBookItem {
  id: string;
  date: string;
  createdAt: string;
  type: RokerVoucherType;
  accountId: string;
  sourceKind:
    | 'manual'
    | 'kisan_payment'
    | 'labour_payment'
    | 'wapsi'
    | 'udhaar'
    | 'transport';
  sourceLabel: string;
  targetModule?: ModuleKey;
  refNo: string;
  partyName: string;
  headRaw: string;
  headLabel: string;
  narration: string;
  amount: number;
  isManual: boolean;
  sourceVoucher?: RokerVoucher;
}

export const RokerView: React.FC<RokerViewProps> = ({
  lang,
  activeFirm,
  onNavigate,
}) => {
  const t = TEXT[lang];
  const rt = t.roker;
  const todayISO = getTodayISO();
  const monthStartISO = getMonthStartISO();

  const [activeTab, setActiveTab] = useState<RokerTab>('cashbook');
  const [loading, setLoading] = useState(true);

  const [accounts, setAccounts] = useState<RokerAccount[]>([]);
  const [vouchers, setVouchers] = useState<RokerVoucher[]>([]);
  const [dayCloses, setDayCloses] = useState<RokerDayClose[]>([]);
  const [kisanPayments, setKisanPayments] = useState<KisanPayment[]>([]);
  const [labourPayments, setLabourPayments] = useState<LabourPayment[]>([]);
  const [wapsiList, setWapsiList] = useState<Wapsi[]>([]);
  const [udhaarList, setUdhaarList] = useState<Udhaar[]>([]);
  const [liftingList, setLiftingList] = useState<Lifting[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [labourGroups, setLabourGroups] = useState<LabourGroup[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);

  // Cash book filters
  const [viewMode, setViewMode] = useState<ViewMode>('day');
  const [selectedDate, setSelectedDate] = useState(todayISO);
  const [rangeFrom, setRangeFrom] = useState(monthStartISO);
  const [rangeTo, setRangeTo] = useState(todayISO);
  const [accountFilter, setAccountFilter] = useState('all');

  // Day close form state
  const [physicalCashInput, setPhysicalCashInput] = useState('');
  const [dayCloseRemarks, setDayCloseRemarks] = useState('');
  const [dayCloseSaving, setDayCloseSaving] = useState(false);

  // Expense Summary filters
  const [expFromDate, setExpFromDate] = useState(monthStartISO);
  const [expToDate, setExpToDate] = useState(todayISO);

  // Voucher modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingVoucher, setEditingVoucher] = useState<RokerVoucher | null>(null);
  const [vDate, setVDate] = useState(todayISO);
  const [vType, setVType] = useState<RokerVoucherType>('payment');
  const [vAccountId, setVAccountId] = useState('');
  const [vPartyName, setVPartyName] = useState('');
  const [vHeadSelect, setVHeadSelect] = useState<string>('expense');
  const [vCustomHead, setVCustomHead] = useState('');
  const [vAmount, setVAmount] = useState('');
  const [vNarration, setVNarration] = useState('');
  const [vSaving, setVSaving] = useState(false);
  const [vError, setVError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        accRows,
        vRows,
        dcRows,
        kpRows,
        lpRows,
        wRows,
        uRows,
        lRows,
        kRows,
        lgRows,
        bRows,
      ] = await Promise.all([
        db.ensureRokerAccounts(activeFirm.id),
        db.list<RokerVoucher>('roker_vouchers', activeFirm.id),
        db.list<RokerDayClose>('roker_day_close', activeFirm.id),
        db.list<KisanPayment>('kisan_payments', activeFirm.id),
        db.list<LabourPayment>('labour_payments', activeFirm.id),
        db.list<Wapsi>('wapsi', activeFirm.id),
        db.list<Udhaar>('udhaar', activeFirm.id),
        db.list<Lifting>('lifting', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<LabourGroup>('labour_groups', activeFirm.id),
        db.list<Buyer>('buyers', activeFirm.id),
      ]);

      setAccounts(accRows);
      setVouchers(vRows);
      setDayCloses(dcRows);
      setKisanPayments(kpRows);
      setLabourPayments(lpRows);
      setWapsiList(wRows);
      setUdhaarList(uRows);
      setLiftingList(lRows);
      setKisans(kRows);
      setLabourGroups(lgRows);
      setBuyers(bRows);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const accountMap = useMemo(() => new Map(accounts.map((a) => [a.id, a])), [accounts]);
  const cashAccount = useMemo(
    () => accounts.find((a) => a.account_type === 'cash') || accounts[0],
    [accounts]
  );
  const bankAccount = useMemo(
    () => accounts.find((a) => a.account_type === 'bank_upi') || cashAccount,
    [accounts, cashAccount]
  );

  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const groupMap = useMemo(
    () => new Map(labourGroups.map((g) => [g.id, g])),
    [labourGroups]
  );
  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);

  const dayCloseMap = useMemo(
    () => new Map(dayCloses.map((d) => [d.date, d])),
    [dayCloses]
  );

  const lockedDatesSet = useMemo(() => {
    const s = new Set<string>();
    for (const d of dayCloses) {
      if (d.is_locked) s.add(d.date);
    }
    return s;
  }, [dayCloses]);

  const formatHeadLabel = useCallback(
    (head: string) => {
      if ((PRESET_HEADS as string[]).includes(head)) {
        return rt.heads[head as RokerPresetHead];
      }
      return head || rt.heads.other;
    },
    [rt.heads]
  );

  // Collect custom heads previously used by vouchers
  const customHeadsList = useMemo(() => {
    const set = new Set<string>();
    for (const v of vouchers) {
      if (v.head && !(PRESET_HEADS as string[]).includes(v.head)) {
        set.add(v.head);
      }
    }
    return Array.from(set);
  }, [vouchers]);

  // Unified chronological cash book entries (auto-pulled + manual, no double counting)
  const allEntries = useMemo<CashBookItem[]>(() => {
    const cashId = cashAccount?.id || '';
    const bankId = bankAccount?.id || cashId;
    const list: CashBookItem[] = [];

    // 1. Kisan Payments (Payment)
    for (const p of kisanPayments) {
      const amt = round2(Number(p.amount) || 0);
      if (amt <= 0) continue;
      const k = kisanMap.get(p.kisan_id);
      list.push({
        id: `kp_${p.id}`,
        date: p.date,
        createdAt: p.created_at,
        type: 'payment',
        accountId: p.mode === 'cash' ? cashId : bankId,
        sourceKind: 'kisan_payment',
        sourceLabel: rt.sources.kisan_payment,
        targetModule: 'payment',
        refNo: p.jform_no || p.reference_no || '',
        partyName: k ? `${k.code} · ${k.name}` : '—',
        headRaw: 'kisan_payment',
        headLabel: rt.sources.kisan_payment,
        narration: [t.payment.modes[p.mode], p.reference_no, p.remarks]
          .filter(Boolean)
          .join(' · '),
        amount: amt,
        isManual: false,
      });
    }

    // 2. Labour Payments (Payment)
    for (const lp of labourPayments) {
      const amt = round2(Number(lp.amount) || 0);
      if (amt <= 0) continue;
      const g = groupMap.get(lp.group_id);
      list.push({
        id: `lp_${lp.id}`,
        date: lp.date,
        createdAt: lp.created_at,
        type: 'payment',
        accountId: lp.mode === 'cash' ? cashId : bankId,
        sourceKind: 'labour_payment',
        sourceLabel: rt.sources.labour_payment,
        targetModule: 'labour',
        refNo: '',
        partyName: g?.name || '—',
        headRaw: 'labour_payment',
        headLabel: rt.sources.labour_payment,
        narration: [lp.mode === 'cash' ? t.labour.cash : t.labour.upi, lp.remarks]
          .filter(Boolean)
          .join(' · '),
        amount: amt,
        isManual: false,
      });
    }

    // 3. Wapsi (Receipt) — skip "fasal_adjust"
    for (const w of wapsiList) {
      if (w.mode === 'fasal_adjust') continue;
      const amt = round2(Number(w.amount) || 0);
      if (amt <= 0) continue;
      const k = kisanMap.get(w.kisan_id);
      list.push({
        id: `wp_${w.id}`,
        date: w.date,
        createdAt: w.created_at,
        type: 'receipt',
        accountId: w.mode === 'cash' ? cashId : bankId,
        sourceKind: 'wapsi',
        sourceLabel: rt.sources.wapsi,
        targetModule: 'udhaar',
        refNo: w.receipt_no || '',
        partyName: k ? `${k.code} · ${k.name}` : '—',
        headRaw: 'wapsi',
        headLabel: rt.sources.wapsi,
        narration: [t.udhaar.modes[w.mode], w.upi_ref, w.remarks]
          .filter(Boolean)
          .join(' · '),
        amount: amt,
        isManual: false,
      });
    }

    // 4. Udhaar Given (Payment) — cash/UPI/bank only; skip goods (khad, beej, dawai, other)
    for (const u of udhaarList) {
      if (u.type !== 'cash' && u.type !== 'upi' && u.type !== 'bank') continue;
      const amt = round2(Number(u.amount) || 0);
      if (amt <= 0) continue;
      const k = kisanMap.get(u.kisan_id);
      list.push({
        id: `ud_${u.id}`,
        date: u.date,
        createdAt: u.created_at,
        type: 'payment',
        accountId: u.type === 'cash' ? cashId : bankId,
        sourceKind: 'udhaar',
        sourceLabel: rt.sources.udhaar,
        targetModule: 'udhaar',
        refNo: '',
        partyName: k ? `${k.code} · ${k.name}` : '—',
        headRaw: 'udhaar',
        headLabel: rt.sources.udhaar,
        narration: [t.udhaar.types[u.type], u.remarks].filter(Boolean).join(' · '),
        amount: amt,
        isManual: false,
      });
    }

    // 5. Transport Paid by Firm (Payment)
    for (const l of liftingList) {
      if (l.transport_paid_by !== 'firm' || l.transport_payment_status !== 'paid') continue;
      const amt = round2(Number(l.transport_amount) || 0);
      if (amt <= 0) continue;
      const buyer = buyerMap.get(l.buyer_id);
      list.push({
        id: `tr_${l.id}`,
        date: l.date,
        createdAt: l.created_at,
        type: 'payment',
        accountId: cashId,
        sourceKind: 'transport',
        sourceLabel: rt.sources.transport,
        targetModule: 'lifting',
        refNo: l.truck_no || l.gate_pass_no || '',
        partyName: l.transporter_name || buyer?.name || '—',
        headRaw: 'transport',
        headLabel: rt.sources.transport,
        narration: [l.jform_no, l.destination, l.remarks].filter(Boolean).join(' · '),
        amount: amt,
        isManual: false,
      });
    }

    // 6. Manual Vouchers
    for (const v of vouchers) {
      const amt = round2(Number(v.amount) || 0);
      if (amt <= 0) continue;
      const accId = accountMap.has(v.account_id) ? v.account_id : cashId;
      list.push({
        id: `mv_${v.id}`,
        date: v.date,
        createdAt: v.created_at,
        type: v.type,
        accountId: accId,
        sourceKind: 'manual',
        sourceLabel: rt.manualVoucherSource,
        refNo: v.voucher_no,
        partyName: v.party_name || '—',
        headRaw: v.head,
        headLabel: formatHeadLabel(v.head),
        narration: v.narration || '',
        amount: amt,
        isManual: true,
        sourceVoucher: v,
      });
    }

    return list.sort((a, b) =>
      a.date !== b.date
        ? a.date.localeCompare(b.date)
        : a.createdAt.localeCompare(b.createdAt)
    );
  }, [
    cashAccount,
    bankAccount,
    kisanPayments,
    labourPayments,
    wapsiList,
    udhaarList,
    liftingList,
    vouchers,
    kisanMap,
    groupMap,
    buyerMap,
    accountMap,
    rt,
    t.payment.modes,
    t.labour.cash,
    t.labour.upi,
    t.udhaar.modes,
    t.udhaar.types,
    formatHeadLabel,
  ]);

  // Period computation for Cash Book
  const periodStart = viewMode === 'day' ? selectedDate : rangeFrom || '0000-01-01';
  const periodEnd = viewMode === 'day' ? selectedDate : rangeTo || '9999-12-31';

  const cashBookData = useMemo(() => {
    const selectedAccounts =
      accountFilter === 'all'
        ? accounts
        : accounts.filter((a) => a.id === accountFilter);
    const selectedAccIds = new Set(selectedAccounts.map((a) => a.id));

    const baseOpening = round2(
      selectedAccounts.reduce((s, a) => s + (Number(a.opening_balance) || 0), 0)
    );

    let priorNet = 0;
    const periodRows: Array<CashBookItem & {runningBalance: number}> = [];
    let totalReceipts = 0;
    let totalPayments = 0;

    for (const item of allEntries) {
      if (!selectedAccIds.has(item.accountId)) continue;
      if (item.date < periodStart) {
        priorNet += item.type === 'receipt' ? item.amount : -item.amount;
      }
    }

    const openingBalance = round2(baseOpening + priorNet);
    let running = openingBalance;

    for (const item of allEntries) {
      if (!selectedAccIds.has(item.accountId)) continue;
      if (item.date >= periodStart && item.date <= periodEnd) {
        if (item.type === 'receipt') {
          totalReceipts = round2(totalReceipts + item.amount);
          running = round2(running + item.amount);
        } else {
          totalPayments = round2(totalPayments + item.amount);
          running = round2(running - item.amount);
        }
        periodRows.push({...item, runningBalance: running});
      }
    }

    const closingBalance = round2(openingBalance + totalReceipts - totalPayments);
    return {
      openingBalance,
      totalReceipts,
      totalPayments,
      closingBalance,
      rows: periodRows,
    };
  }, [accounts, accountFilter, allEntries, periodStart, periodEnd]);

  // Day Close calculations (always strictly Cash account as on selectedDate)
  const expectedCashForDay = useMemo(() => {
    if (!cashAccount) return 0;
    let bal = Number(cashAccount.opening_balance) || 0;
    for (const item of allEntries) {
      if (item.accountId !== cashAccount.id) continue;
      if (item.date <= selectedDate) {
        bal += item.type === 'receipt' ? item.amount : -item.amount;
      }
    }
    return round2(bal);
  }, [cashAccount, allEntries, selectedDate]);

  const currentDayClose = dayCloseMap.get(selectedDate);
  const isCurrentDayLocked = Boolean(currentDayClose?.is_locked);

  useEffect(() => {
    if (currentDayClose) {
      setPhysicalCashInput(String(currentDayClose.physical_cash));
      setDayCloseRemarks(currentDayClose.remarks || '');
    } else {
      setPhysicalCashInput(String(expectedCashForDay));
      setDayCloseRemarks('');
    }
  }, [selectedDate, currentDayClose, expectedCashForDay]);

  const handleLockDay = async (e: React.FormEvent) => {
    e.preventDefault();
    setDayCloseSaving(true);
    try {
      const physical = round2(Math.max(0, Number(physicalCashInput) || 0));
      const diff = round2(physical - expectedCashForDay);
      await db.save<RokerDayClose>('roker_day_close', {
        id: currentDayClose?.id || `dc_${activeFirm.id}_${selectedDate}`,
        firm_id: activeFirm.id,
        date: selectedDate,
        expected_cash: expectedCashForDay,
        physical_cash: physical,
        difference: diff,
        is_locked: true,
        remarks: dayCloseRemarks.trim(),
      });
      await loadData();
    } finally {
      setDayCloseSaving(false);
    }
  };

  const handleReopenDay = async () => {
    if (!currentDayClose) return;
    setDayCloseSaving(true);
    try {
      await db.save<RokerDayClose>('roker_day_close', {
        id: currentDayClose.id,
        firm_id: activeFirm.id,
        is_locked: false,
      });
      await loadData();
    } finally {
      setDayCloseSaving(false);
    }
  };

  // Expense Summary by Head (Date range)
  const expenseSummary = useMemo(() => {
    const voucherHeads = new Map<
      string,
      {headRaw: string; label: string; count: number; total: number}
    >();
    const allOutflows = new Map<
      string,
      {key: string; label: string; count: number; total: number; isManual: boolean}
    >();

    let totalVoucherExpense = 0;
    let totalAllOutflow = 0;

    for (const item of allEntries) {
      if (item.type !== 'payment') continue;
      if (expFromDate && item.date < expFromDate) continue;
      if (expToDate && item.date > expToDate) continue;

      totalAllOutflow = round2(totalAllOutflow + item.amount);

      const outKey = item.isManual ? `v_${item.headRaw}` : `src_${item.sourceKind}`;
      const curOut = allOutflows.get(outKey) || {
        key: outKey,
        label: item.headLabel,
        count: 0,
        total: 0,
        isManual: item.isManual,
      };
      curOut.count += 1;
      curOut.total = round2(curOut.total + item.amount);
      allOutflows.set(outKey, curOut);

      if (item.isManual) {
        totalVoucherExpense = round2(totalVoucherExpense + item.amount);
        const curV = voucherHeads.get(item.headRaw) || {
          headRaw: item.headRaw,
          label: item.headLabel,
          count: 0,
          total: 0,
        };
        curV.count += 1;
        curV.total = round2(curV.total + item.amount);
        voucherHeads.set(item.headRaw, curV);
      }
    }

    return {
      totalVoucherExpense,
      totalAllOutflow,
      voucherRows: Array.from(voucherHeads.values()).sort((a, b) => b.total - a.total),
      outflowRows: Array.from(allOutflows.values()).sort((a, b) => b.total - a.total),
    };
  }, [allEntries, expFromDate, expToDate]);

  // Manual Voucher Modal handlers
  const openAddVoucher = () => {
    setVError(null);
    setEditingVoucher(null);
    const defaultDate = viewMode === 'day' ? selectedDate : todayISO;
    setVDate(defaultDate);
    setVType('payment');
    setVAccountId(
      accountFilter !== 'all' ? accountFilter : cashAccount?.id || accounts[0]?.id || ''
    );
    setVPartyName('');
    setVHeadSelect('expense');
    setVCustomHead('');
    setVAmount('');
    setVNarration('');
    setModalOpen(true);
  };

  const openEditVoucher = (v: RokerVoucher) => {
    setVError(null);
    setEditingVoucher(v);
    setVDate(v.date);
    setVType(v.type);
    setVAccountId(v.account_id || cashAccount?.id || '');
    setVPartyName(v.party_name || '');
    if ((PRESET_HEADS as string[]).includes(v.head) || customHeadsList.includes(v.head)) {
      setVHeadSelect(v.head);
      setVCustomHead('');
    } else {
      setVHeadSelect('__custom__');
      setVCustomHead(v.head);
    }
    setVAmount(String(v.amount));
    setVNarration(v.narration || '');
    setModalOpen(true);
  };

  const handleSaveVoucher = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetDate = vDate || todayISO;
    if (lockedDatesSet.has(targetDate)) {
      setVError(rt.dayLockedWarning);
      return;
    }
    if (editingVoucher && lockedDatesSet.has(editingVoucher.date)) {
      setVError(rt.dayLockedWarning);
      return;
    }

    const amt = round2(Math.max(0, Number(vAmount) || 0));
    if (amt <= 0) {
      setVError(
        lang === 'pa' ? 'ਰਕਮ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter amount greater than 0.'
      );
      return;
    }

    const finalHead =
      vHeadSelect === '__custom__' ? vCustomHead.trim() || 'other' : vHeadSelect;

    setVSaving(true);
    setVError(null);
    try {
      const latestVouchers = await db.list<RokerVoucher>('roker_vouchers', activeFirm.id);
      const voucherNo = editingVoucher?.voucher_no || getNextVoucherNo(latestVouchers);

      await db.save<RokerVoucher>('roker_vouchers', {
        id: editingVoucher?.id,
        firm_id: activeFirm.id,
        voucher_no: voucherNo,
        date: targetDate,
        type: vType,
        account_id: vAccountId || cashAccount?.id || '',
        party_name: vPartyName.trim(),
        head: finalHead,
        amount: amt,
        narration: vNarration.trim(),
      });

      setModalOpen(false);
      await loadData();
    } catch (err) {
      setVError(err instanceof Error ? err.message : 'Failed to save voucher');
    } finally {
      setVSaving(false);
    }
  };

  const handleDeleteVoucher = async (v: RokerVoucher) => {
    if (lockedDatesSet.has(v.date)) return;
    await db.remove('roker_vouchers', v.id);
    await loadData();
  };

  const physicalCashNum = round2(Math.max(0, Number(physicalCashInput) || 0));
  const liveDiff = round2(physicalCashNum - expectedCashForDay);

  const selectedAccountLabel =
    accountFilter === 'all'
      ? rt.allAccounts
      : accountMap.get(accountFilter)?.name || rt.allAccounts;

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{rt.title}</h1>
              <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                {t.cropSelector.allCrops}
              </span>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {activeFirm.name} · {formatDateIN(todayISO)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {activeTab === 'cashbook' && (
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Printer className="h-4 w-4" />
                <span>{rt.printDayBook}</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddVoucher}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
            >
              <Plus className="h-5 w-5" />
              <span>{rt.addVoucher}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
          {(
            [
              {key: 'cashbook', label: rt.tabCashBook},
              {key: 'expenses', label: rt.tabExpenseSummary},
            ] as Array<{key: RokerTab; label: string}>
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

        {/* TAB 1: CASH BOOK */}
        {activeTab === 'cashbook' && (
          <div className="space-y-5">
            {/* Filters & View Mode */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {rt.type}
                  </label>
                  <div className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1">
                    <button
                      type="button"
                      onClick={() => setViewMode('day')}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                        viewMode === 'day'
                          ? 'bg-white text-[#166534] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {rt.viewModeDay}
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('range')}
                      className={`min-h-[36px] rounded-lg text-xs font-semibold ${
                        viewMode === 'range'
                          ? 'bg-white text-[#166534] shadow-xs'
                          : 'text-slate-600'
                      }`}
                    >
                      {rt.viewModeRange}
                    </button>
                  </div>
                </div>

                {viewMode === 'day' ? (
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-500">
                      {rt.date}
                    </label>
                    <input
                      type="date"
                      value={selectedDate}
                      onChange={(e) => setSelectedDate(e.target.value)}
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                ) : (
                  <>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {rt.fromDate}
                      </label>
                      <input
                        type="date"
                        value={rangeFrom}
                        onChange={(e) => setRangeFrom(e.target.value)}
                        className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-500">
                        {rt.toDate}
                      </label>
                      <input
                        type="date"
                        value={rangeTo}
                        onChange={(e) => setRangeTo(e.target.value)}
                        className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {rt.account}
                  </label>
                  <select
                    value={accountFilter}
                    onChange={(e) => setAccountFilter(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                  >
                    <option value="all">{rt.allAccounts}</option>
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* 4 Balance Summary Cards */}
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-medium text-slate-500">{rt.openingBalanceCard}</div>
                <div className="font-mono-num mt-1.5 text-xl font-bold text-slate-900">
                  {formatINR(cashBookData.openingBalance)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">{rt.receiptsCard}</span>
                  <ArrowDownLeft className="h-4 w-4 text-[#166534]" />
                </div>
                <div className="font-mono-num mt-1.5 text-xl font-bold text-[#166534]">
                  {formatINR(cashBookData.totalReceipts)}
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500">{rt.paymentsCard}</span>
                  <ArrowUpRight className="h-4 w-4 text-red-700" />
                </div>
                <div className="font-mono-num mt-1.5 text-xl font-bold text-red-700">
                  {formatINR(cashBookData.totalPayments)}
                </div>
              </div>

              <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/70 p-4">
                <div className="text-xs font-semibold text-[#166534]">{rt.closingBalanceCard}</div>
                <div className="font-mono-num mt-1.5 text-xl font-bold text-[#166534]">
                  {formatINR(cashBookData.closingBalance)}
                </div>
              </div>
            </div>

            {/* Day Close Panel (in Day-wise mode) */}
            {viewMode === 'day' && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isCurrentDayLocked ? (
                      <Lock className="h-4 w-4 text-[#166534]" />
                    ) : (
                      <Unlock className="h-4 w-4 text-amber-600" />
                    )}
                    <h2 className="text-base font-bold text-slate-900">
                      {rt.dayCloseTitle} · {formatDateIN(selectedDate)}
                    </h2>
                  </div>
                  {isCurrentDayLocked && (
                    <span className="text-xs font-bold text-[#166534]">
                      {rt.dayLockedBadge}
                    </span>
                  )}
                </div>

                {isCurrentDayLocked && currentDayClose ? (
                  <div className="mt-3 flex flex-col gap-3 rounded-xl border border-[#166534]/30 bg-emerald-50/60 p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3 sm:gap-6">
                      <div>
                        <div className="text-xs text-slate-500">{rt.expectedCash}</div>
                        <div className="font-mono-num font-bold text-slate-900">
                          {formatINR(currentDayClose.expected_cash)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">{rt.physicalCash}</div>
                        <div className="font-mono-num font-bold text-[#166534]">
                          {formatINR(currentDayClose.physical_cash)}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500">{rt.difference}</div>
                        <div
                          className={`font-mono-num font-bold ${
                            Math.abs(currentDayClose.difference) < 0.01
                              ? 'text-[#166534]'
                              : 'text-red-700'
                          }`}
                        >
                          {formatINR(currentDayClose.difference)}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={dayCloseSaving}
                      onClick={handleReopenDay}
                      className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
                    >
                      <RotateCcw className="h-4 w-4" />
                      <span>{rt.reopenDayBtn}</span>
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={handleLockDay}
                    className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-end"
                  >
                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                      <div className="text-xs text-slate-500">{rt.expectedCash}</div>
                      <div className="font-mono-num mt-0.5 text-base font-bold text-slate-900">
                        {formatINR(expectedCashForDay)}
                      </div>
                    </div>

                    <div>
                      <label className="mb-1 block text-xs font-medium text-slate-600">
                        {rt.physicalCash}
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={physicalCashInput}
                        onChange={(e) => setPhysicalCashInput(e.target.value)}
                        className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5">
                      <div className="text-xs text-slate-500">{rt.difference}</div>
                      <div
                        className={`font-mono-num mt-0.5 text-base font-bold ${
                          Math.abs(liveDiff) < 0.01 ? 'text-[#166534]' : 'text-amber-700'
                        }`}
                      >
                        {liveDiff > 0 ? `+${formatINR(liveDiff)}` : formatINR(liveDiff)}
                      </div>
                    </div>

                    <button
                      type="submit"
                      disabled={dayCloseSaving}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] px-4 text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                    >
                      <Lock className="h-4 w-4" />
                      <span>{rt.lockDayBtn}</span>
                    </button>
                  </form>
                )}
              </section>
            )}

            {/* Cash Book Entries List */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              {!loading && cashBookData.rows.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <BookOpen className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">{rt.emptyEntries}</p>
                </div>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="space-y-3 md:hidden">
                    {cashBookData.rows.map((row) => {
                      const accName = accountMap.get(row.accountId)?.name || '—';
                      const dayLocked = lockedDatesSet.has(row.date);
                      return (
                        <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span className="font-mono-num">{formatDateIN(row.date)}</span>
                                {row.refNo && (
                                  <>
                                    <span>·</span>
                                    <span className="font-mono-num font-bold text-[#166534]">
                                      {row.refNo}
                                    </span>
                                  </>
                                )}
                                <span>·</span>
                                <span className="font-semibold text-slate-700">{accName}</span>
                              </div>
                              <div className="mt-1 truncate text-base font-bold text-slate-900">
                                {row.partyName}
                              </div>
                              <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs">
                                <span className="font-semibold text-[#166534]">
                                  {row.sourceLabel}
                                </span>
                                {row.isManual && (
                                  <span className="text-slate-600">· {row.headLabel}</span>
                                )}
                              </div>
                              {row.narration && (
                                <div className="mt-1 text-xs text-slate-500">{row.narration}</div>
                              )}
                            </div>

                            <div className="text-right shrink-0">
                              <div
                                className={`font-mono-num text-base font-bold ${
                                  row.type === 'receipt' ? 'text-[#166534]' : 'text-red-700'
                                }`}
                              >
                                {row.type === 'receipt' ? '+' : '-'} {formatINR(row.amount)}
                              </div>
                              <div className="font-mono-num mt-0.5 text-xs text-slate-600">
                                {rt.runningBalance}: {formatINR(row.runningBalance)}
                              </div>
                            </div>
                          </div>

                          <div className="mt-3 flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                            {row.isManual && row.sourceVoucher ? (
                              dayLocked ? (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                                  <Lock className="h-3.5 w-3.5" />
                                  {rt.dayLockedBadge}
                                </span>
                              ) : (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => openEditVoucher(row.sourceVoucher!)}
                                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                                  >
                                    <Edit3 className="h-3.5 w-3.5" />
                                    <span>{rt.editVoucher}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteVoucher(row.sourceVoucher!)}
                                    className="inline-flex min-h-[36px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )
                            ) : (
                              row.targetModule && (
                                <button
                                  type="button"
                                  onClick={() => onNavigate(row.targetModule!)}
                                  className="inline-flex min-h-[34px] items-center gap-1 text-xs font-semibold text-[#166534]"
                                >
                                  <span>{rt.openModuleLink}</span>
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">{rt.date}</th>
                          <th className="py-2.5 px-3">{rt.source} / {rt.voucherNo}</th>
                          <th className="py-2.5 px-3">{rt.account}</th>
                          <th className="py-2.5 px-3">{rt.partyName} / {rt.head}</th>
                          <th className="py-2.5 px-3 text-right">{rt.receipt}</th>
                          <th className="py-2.5 px-3 text-right">{rt.payment}</th>
                          <th className="py-2.5 px-3 text-right">{rt.runningBalance}</th>
                          <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {cashBookData.rows.map((row) => {
                          const accName = accountMap.get(row.accountId)?.name || '—';
                          const dayLocked = lockedDatesSet.has(row.date);
                          return (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="font-mono-num py-3 pr-3 text-slate-700">
                                {formatDateIN(row.date)}
                              </td>
                              <td className="py-3 px-3">
                                <div className="text-xs font-bold text-[#166534]">
                                  {row.sourceLabel}
                                </div>
                                {row.refNo && (
                                  <div className="font-mono-num text-xs text-slate-600">
                                    {row.refNo}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-3 text-slate-700">{accName}</td>
                              <td className="py-3 px-3">
                                <div className="font-semibold text-slate-900">
                                  {row.partyName}
                                  {row.isManual ? ` · ${row.headLabel}` : ''}
                                </div>
                                {row.narration && (
                                  <div className="text-xs text-slate-500">{row.narration}</div>
                                )}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                                {row.type === 'receipt' ? formatINR(row.amount) : '—'}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-bold text-red-700">
                                {row.type === 'payment' ? formatINR(row.amount) : '—'}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-bold text-slate-900">
                                {formatINR(row.runningBalance)}
                              </td>
                              <td className="py-3 pl-3 text-right">
                                {row.isManual && row.sourceVoucher ? (
                                  dayLocked ? (
                                    <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                                      <Lock className="h-3.5 w-3.5" />
                                    </span>
                                  ) : (
                                    <div className="inline-flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() => openEditVoucher(row.sourceVoucher!)}
                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                        title={rt.editVoucher}
                                      >
                                        <Edit3 className="h-4 w-4" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => handleDeleteVoucher(row.sourceVoucher!)}
                                        className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                        title={t.kisan.deleteLabel}
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </button>
                                    </div>
                                  )
                                ) : (
                                  row.targetModule && (
                                    <button
                                      type="button"
                                      onClick={() => onNavigate(row.targetModule!)}
                                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
                                    >
                                      <span>{rt.openModuleLink}</span>
                                      <ExternalLink className="h-3 w-3" />
                                    </button>
                                  )
                                )}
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
        )}

        {/* TAB 2: EXPENSE SUMMARY BY HEAD */}
        {activeTab === 'expenses' && (
          <div className="space-y-5">
            {/* Date Range Filter */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:items-end">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {rt.fromDate}
                  </label>
                  <input
                    type="date"
                    value={expFromDate}
                    onChange={(e) => setExpFromDate(e.target.value)}
                    className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {rt.toDate}
                  </label>
                  <input
                    type="date"
                    value={expToDate}
                    onChange={(e) => setExpToDate(e.target.value)}
                    className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5">
                  <div className="text-xs text-slate-500">{rt.totalExpense}</div>
                  <div className="font-mono-num text-xl font-bold text-red-700">
                    {formatINR(expenseSummary.totalVoucherExpense)}
                  </div>
                </div>
              </div>
            </div>

            {/* Manual Voucher Expenses by Head */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center gap-2">
                <PieChart className="h-5 w-5 text-[#166534]" />
                <h2 className="text-base font-bold text-slate-900">{rt.voucherHeadsTitle}</h2>
              </div>

              {expenseSummary.voucherRows.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">{rt.emptyExpenses}</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{rt.head}</th>
                        <th className="py-2.5 px-3 text-right">{rt.entriesCount}</th>
                        <th className="py-2.5 px-3 text-right">{rt.sharePct}</th>
                        <th className="py-2.5 pl-3 text-right">{rt.amount}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expenseSummary.voucherRows.map((row) => {
                        const pct =
                          expenseSummary.totalVoucherExpense > 0
                            ? (row.total / expenseSummary.totalVoucherExpense) * 100
                            : 0;
                        return (
                          <tr key={row.headRaw}>
                            <td className="py-3 pr-3 font-semibold text-slate-900">{row.label}</td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              {row.count}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              {pct.toFixed(1)}%
                            </td>
                            <td className="font-mono-num py-3 pl-3 text-right font-bold text-red-700">
                              {formatINR(row.total)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* All Cash & Bank Outflows Summary */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-slate-900">{rt.allOutflowsTitle}</h2>
                <span className="font-mono-num text-base font-bold text-slate-900">
                  {formatINR(expenseSummary.totalAllOutflow)}
                </span>
              </div>

              {expenseSummary.outflowRows.length === 0 ? (
                <p className="mt-4 text-sm text-slate-500">{rt.emptyExpenses}</p>
              ) : (
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{rt.head} / {rt.source}</th>
                        <th className="py-2.5 px-3 text-right">{rt.entriesCount}</th>
                        <th className="py-2.5 px-3 text-right">{rt.sharePct}</th>
                        <th className="py-2.5 pl-3 text-right">{rt.amount}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {expenseSummary.outflowRows.map((row) => {
                        const pct =
                          expenseSummary.totalAllOutflow > 0
                            ? (row.total / expenseSummary.totalAllOutflow) * 100
                            : 0;
                        return (
                          <tr key={row.key}>
                            <td className="py-3 pr-3 font-semibold text-slate-900">{row.label}</td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              {row.count}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              {pct.toFixed(1)}%
                            </td>
                            <td className="font-mono-num py-3 pl-3 text-right font-bold text-slate-900">
                              {formatINR(row.total)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* MANUAL VOUCHER ADD / EDIT MODAL */}
      {modalOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingVoucher ? `${rt.editVoucher} (${editingVoucher.voucher_no})` : rt.addVoucher}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {vError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {vError}
              </div>
            )}

            <form onSubmit={handleSaveVoucher} className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {rt.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={vDate}
                    onChange={(e) => setVDate(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {rt.type} *
                  </label>
                  <select
                    value={vType}
                    onChange={(e) => setVType(e.target.value as RokerVoucherType)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                  >
                    <option value="payment">{rt.payment}</option>
                    <option value="receipt">{rt.receipt}</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {rt.account} *
                  </label>
                  <select
                    required
                    value={vAccountId}
                    onChange={(e) => setVAccountId(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                  >
                    {accounts.map((acc) => (
                      <option key={acc.id} value={acc.id}>
                        {acc.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {rt.amount} *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={vAmount}
                    onChange={(e) => setVAmount(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-bold text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {rt.partyName}
                </label>
                <input
                  type="text"
                  value={vPartyName}
                  onChange={(e) => setVPartyName(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {rt.head} *
                </label>
                <select
                  value={vHeadSelect}
                  onChange={(e) => setVHeadSelect(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                >
                  {PRESET_HEADS.map((h) => (
                    <option key={h} value={h}>
                      {rt.heads[h]}
                    </option>
                  ))}
                  {customHeadsList.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch}
                    </option>
                  ))}
                  <option value="__custom__">+ {rt.customHead}</option>
                </select>
              </div>

              {vHeadSelect === '__custom__' && (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {rt.customHead} *
                  </label>
                  <input
                    type="text"
                    required
                    value={vCustomHead}
                    onChange={(e) => setVCustomHead(e.target.value)}
                    placeholder={rt.customHeadPlaceholder}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {rt.narration}
                </label>
                <input
                  type="text"
                  value={vNarration}
                  onChange={(e) => setVNarration(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={vSaving}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {vSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* A4 DAY BOOK PRINT LAYOUT */}
      <div id="roker-print-sheet" className="print-sheet hidden bg-white text-slate-900 print:block">
        <div className="flex items-start justify-between border-b-2 border-[#166534] pb-3">
          <div className="flex items-center gap-3">
            {activeFirm.logo_url && (
              <img
                src={activeFirm.logo_url}
                alt={activeFirm.name}
                className="h-14 w-14 rounded-lg border border-slate-200 object-contain"
              />
            )}
            <div>
              <h1 className="text-xl font-bold text-[#166534]">{activeFirm.name}</h1>
              {activeFirm.address && <p className="text-xs text-slate-700">{activeFirm.address}</p>}
              <p className="text-xs text-slate-600">
                {activeFirm.mobile ? `${t.firmMobile}: ${activeFirm.mobile}` : ''}
                {activeFirm.mobile && activeFirm.license_no ? ' · ' : ''}
                {activeFirm.license_no ? `${t.firmLicense}: ${activeFirm.license_no}` : ''}
              </p>
            </div>
          </div>

          <div className="text-right text-xs">
            <div className="text-sm font-bold text-slate-900">{rt.printTitle}</div>
            <div className="mt-0.5 font-semibold text-slate-800">
              {t.cropSelector.label}: {t.cropSelector.allCrops}
            </div>
            <div className="font-mono-num mt-1 font-bold text-[#166534]">
              {viewMode === 'day'
                ? `${rt.date}: ${formatDateIN(selectedDate)}`
                : `${formatDateIN(periodStart)} - ${formatDateIN(periodEnd)}`}
            </div>
            <div className="text-slate-700">
              {rt.account}: {selectedAccountLabel}
            </div>
          </div>
        </div>

        {/* Summary strip */}
        <div className="mt-3 grid grid-cols-4 gap-2 text-xs">
          <div className="rounded border border-slate-300 p-2">
            <div className="text-slate-500">{rt.openingBalanceCard}</div>
            <div className="font-mono-num font-bold">{formatINR(cashBookData.openingBalance)}</div>
          </div>
          <div className="rounded border border-slate-300 p-2">
            <div className="text-slate-500">{rt.receiptsCard}</div>
            <div className="font-mono-num font-bold text-[#166534]">
              {formatINR(cashBookData.totalReceipts)}
            </div>
          </div>
          <div className="rounded border border-slate-300 p-2">
            <div className="text-slate-500">{rt.paymentsCard}</div>
            <div className="font-mono-num font-bold text-red-700">
              {formatINR(cashBookData.totalPayments)}
            </div>
          </div>
          <div className="rounded border border-[#166534] bg-emerald-50 p-2">
            <div className="text-[#166534]">{rt.closingBalanceCard}</div>
            <div className="font-mono-num font-bold text-[#166534]">
              {formatINR(cashBookData.closingBalance)}
            </div>
          </div>
        </div>

        {/* Entries Table */}
        <table className="mt-3 w-full border-collapse border border-slate-300 text-xs">
          <thead>
            <tr className="bg-slate-100">
              <th className="border border-slate-300 px-2 py-1.5 text-left">{rt.date}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">
                {rt.source} / {rt.voucherNo}
              </th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">{rt.account}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-left">
                {rt.partyName} / {rt.narration}
              </th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">{rt.receipt}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">{rt.payment}</th>
              <th className="border border-slate-300 px-2 py-1.5 text-right">
                {rt.runningBalance}
              </th>
            </tr>
          </thead>
          <tbody>
            {cashBookData.rows.length === 0 ? (
              <tr>
                <td
                  colSpan={7}
                  className="border border-slate-300 px-2 py-3 text-center text-slate-500"
                >
                  {rt.emptyEntries}
                </td>
              </tr>
            ) : (
              cashBookData.rows.map((row) => (
                <tr key={`print_${row.id}`}>
                  <td className="font-mono-num border border-slate-300 px-2 py-1">
                    {formatDateIN(row.date)}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    <span className="font-semibold">{row.sourceLabel}</span>
                    {row.refNo ? ` (${row.refNo})` : ''}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    {accountMap.get(row.accountId)?.name || '—'}
                  </td>
                  <td className="border border-slate-300 px-2 py-1">
                    <span className="font-semibold">{row.partyName}</span>
                    {row.isManual ? ` · ${row.headLabel}` : ''}
                    {row.narration ? ` — ${row.narration}` : ''}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                    {row.type === 'receipt' ? formatINR(row.amount) : ''}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                    {row.type === 'payment' ? formatINR(row.amount) : ''}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-semibold">
                    {formatINR(row.runningBalance)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {viewMode === 'day' && currentDayClose && (
          <div className="mt-3 rounded border border-slate-300 p-2.5 text-xs">
            <span className="font-bold">{rt.dayCloseTitle}: </span>
            <span>
              {rt.expectedCash}: {formatINR(currentDayClose.expected_cash)} · {rt.physicalCash}:{' '}
              {formatINR(currentDayClose.physical_cash)} · {rt.difference}:{' '}
              {formatINR(currentDayClose.difference)}
            </span>
          </div>
        )}
      </div>
    </>
  );
};
