import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Banknote,
  BookOpen,
  CheckCircle2,
  Download,
  Edit3,
  Lock,
  MessageCircle,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import {calcKisanAamadLabourTotal} from '../lib/aamadLabour';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {calculateKisanUdhaarLedger} from '../lib/interest';
import {
  getMainKisans,
  getRelationLabel,
  isLinkedParty,
  resolveMainKisanId,
  resolvePartyAndMain,
} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import {KisanTypeAheadSelect} from './KisanTypeAheadSelect';
import type {
  Aamad,
  Boli,
  Buyer,
  CropCode,
  Firm,
  FirmSettings,
  Hisaab,
  HisaabBoliSnapshot,
  HisaabCropFilter,
  HisaabDeductionLine,
  HisaabSegmentSnapshot,
  HisaabStatus,
  JForm,
  Kisan,
  KisanPayment,
  Lang,
  Udhaar,
  Wapsi,
} from '../types/mandi';

interface HisaabViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
  onNavigateToPayment: () => void;
}

type HisaabTab = 'calculator' | 'list';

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

function getNextHisaabNo(rows: Hisaab[]): string {
  let maxNum = 0;
  for (const r of rows) {
    const match = /^H(\d+)$/i.exec(r.hisaab_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `H${String(maxNum + 1).padStart(4, '0')}`;
}

function getNextWapsiReceiptNo(rows: Wapsi[]): string {
  let maxNum = 0;
  for (const r of rows) {
    const match = /^R(\d+)$/i.exec(r.receipt_no || '');
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  return `R${String(maxNum + 1).padStart(4, '0')}`;
}

function makeLineId(): string {
  return `ded_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export const HisaabView: React.FC<HisaabViewProps> = ({
  lang,
  activeFirm,
  settings,
  onNavigateToPayment,
}) => {
  const t = TEXT[lang];
  const ht = t.hisaab;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const allocationMode = settings?.udhaar_allocation_mode || 'interest_first';
  const freeDays = Math.max(0, Math.round(Number(settings?.udhaar_free_days ?? 0)));
  const firmDefaultRate = Number(settings?.default_interest_rate_monthly ?? 1.5);
  const defaultSeason = settings?.season_year || '2026-27';

  const [activeTab, setActiveTab] = useState<HisaabTab>('calculator');
  const [loading, setLoading] = useState(true);

  const [hisaabList, setHisaabList] = useState<Hisaab[]>([]);
  const [allKisans, setAllKisans] = useState<Kisan[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jforms, setJforms] = useState<JForm[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [payments, setPayments] = useState<KisanPayment[]>([]);
  const [udhaarList, setUdhaarList] = useState<Udhaar[]>([]);
  const [wapsiList, setWapsiList] = useState<Wapsi[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());

  // Active Calculator / Record state
  const [editingHisaab, setEditingHisaab] = useState<Hisaab | null>(null);
  const [selectedKisanId, setSelectedKisanId] = useState('');
  const [seasonYear, setSeasonYear] = useState(defaultSeason);
  const [cropFilter, setCropFilter] = useState<HisaabCropFilter>('all');
  const [settlementDate, setSettlementDate] = useState(todayISO);
  const [deductions, setDeductions] = useState<HisaabDeductionLine[]>([]);
  const [remarks, setRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // List filters
  const [listSeasonFilter, setListSeasonFilter] = useState('all');
  const [listKisanFilter, setListKisanFilter] = useState('all');
  const [listStatusFilter, setListStatusFilter] = useState<HisaabStatus | 'all'>('all');

  // Print target (either current preview or a row from list)
  const [printData, setPrintData] = useState<{
    hisaabNo: string;
    status: HisaabStatus;
    kisan?: Kisan;
    seasonYear: string;
    cropFilter: HisaabCropFilter;
    settlementDate: string;
    grossSale: number;
    commissionTotal: number;
    labourDeduction: number;
    deductions: HisaabDeductionLine[];
    otherDeductionsTotal: number;
    paymentsMade: number;
    amountAvailable: number;
    udhaarPrincipalDue: number;
    udhaarInterestDue: number;
    udhaarTotalDue: number;
    adjustAmount: number;
    remainingPayable: number;
    remainingUdhaarDue: number;
    wapsiReceiptNo: string;
    remarks: string;
    boliRows: HisaabBoliSnapshot[];
    interestSegments: HisaabSegmentSnapshot[];
  } | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        hRows,
        kRows,
        aRows,
        bRows,
        jfRows,
        buyRows,
        payRows,
        uRows,
        wRows,
        pMap,
      ] = await Promise.all([
        db.list<Hisaab>('hisaab', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
        db.list<Buyer>('buyers', activeFirm.id),
        db.list<KisanPayment>('kisan_payments', activeFirm.id),
        db.list<Udhaar>('udhaar', activeFirm.id),
        db.list<Wapsi>('wapsi', activeFirm.id),
        db.getPhotoMap(activeFirm.id),
      ]);

      setHisaabList(
        [...hRows].sort((a, b) =>
          b.settlement_date !== a.settlement_date
            ? b.settlement_date.localeCompare(a.settlement_date)
            : b.hisaab_no.localeCompare(a.hisaab_no)
        )
      );
      const mainRows = getMainKisans(kRows);
      setAllKisans(kRows);
      setAamadList(aRows);
      setBoliList(bRows);
      setJforms(jfRows);
      setBuyers(buyRows);
      setPayments(payRows);
      setUdhaarList(uRows);
      setWapsiList(wRows);
      setPhotoMap(pMap);

      setSelectedKisanId((prev) =>
        prev && mainRows.some((k) => k.id === prev) ? prev : mainRows[0]?.id || ''
      );
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    if (!editingHisaab && settings?.season_year) {
      setSeasonYear(settings.season_year);
    }
  }, [settings?.season_year, editingHisaab]);

  const kisans = useMemo(() => getMainKisans(allKisans), [allKisans]);
  const allKisanMap = useMemo(() => new Map(allKisans.map((k) => [k.id, k])), [allKisans]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const boliMap = useMemo(() => new Map(boliList.map((b) => [b.id, b])), [boliList]);
  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);
  const jformByBoliMap = useMemo(
    () => new Map(jforms.map((jf) => [jf.boli_id, jf])),
    [jforms]
  );

  const isLocked = editingHisaab?.status === 'final';
  const effectiveCalcCropFilter: HisaabCropFilter = isLocked
    ? editingHisaab!.crop_filter
    : isSingleCrop
      ? crop
      : cropFilter;

  // Live calculation for draft / new Hisaab
  const liveCalc = useMemo(() => {
    const kisan = selectedKisanId ? kisanMap.get(selectedKisanId) : undefined;
    const effectiveDate = settlementDate || todayISO;

    if (!kisan) {
      return {
        kisan: undefined,
        boliRows: [] as HisaabBoliSnapshot[],
        grossSale: 0,
        commissionTotal: 0,
        netAfterCommission: 0,
        labourDeduction: 0,
        otherDeductionsTotal: 0,
        paymentsMade: 0,
        amountAvailable: 0,
        udhaarPrincipalDue: 0,
        udhaarInterestDue: 0,
        udhaarTotalDue: 0,
        adjustAmount: 0,
        remainingPayable: 0,
        remainingUdhaarDue: 0,
        interestSegments: [] as HisaabSegmentSnapshot[],
      };
    }

    const matchedBolis = boliList
      .filter((b) => {
        const resolvedMain =
          resolveMainKisanId(b.party_kisan_id || b.kisan_id, allKisanMap) || b.kisan_id;
        if (resolvedMain !== kisan.id && b.kisan_id !== kisan.id) return false;
        if (effectiveCalcCropFilter !== 'all' && b.crop_code !== effectiveCalcCropFilter)
          return false;
        if (effectiveDate && b.date > effectiveDate) return false;
        return true;
      })
      .sort((a, b) => a.date.localeCompare(b.date));

    const paidByBoli = new Map<string, number>();
    for (const p of payments) {
      if (effectiveDate && p.date > effectiveDate) continue;
      paidByBoli.set(p.boli_id, round2((paidByBoli.get(p.boli_id) || 0) + (Number(p.amount) || 0)));
    }

    const boliRows: HisaabBoliSnapshot[] = matchedBolis.map((b) => {
      const jf = jformByBoliMap.get(b.id);
      const buyer = buyerMap.get(b.buyer_id);
      const {partyKisan} = resolvePartyAndMain(allKisanMap, kisan.id, b.party_kisan_id);
      const linked = Boolean(partyKisan && isLinkedParty(partyKisan));
      return {
        boli_id: b.id,
        jform_no: jf?.jform_no || '—',
        date: b.date,
        crop_code: b.crop_code,
        buyer_name: buyer?.name || '—',
        party_kisan_id: partyKisan?.id || b.party_kisan_id || b.kisan_id,
        party_label: partyKisan?.name || kisan.name,
        relation: linked ? partyKisan?.relation || 'other' : 'self',
        weight_qtl: round2(Number(b.weight_qtl) || 0),
        rate_per_qtl: round2(Number(b.rate_per_qtl) || 0),
        total_amount: round2(Number(b.total_amount) || 0),
        commission_amount: round2(Number(b.commission_amount) || 0),
        net_for_kisan: round2(Number(b.net_for_kisan) || 0),
        paid_amount: round2(paidByBoli.get(b.id) || 0),
      };
    });

    const grossSale = round2(boliRows.reduce((s, r) => s + r.total_amount, 0));
    const commissionTotal = round2(boliRows.reduce((s, r) => s + r.commission_amount, 0));
    const netAfterCommission = round2(grossSale - commissionTotal);
    const labourDeduction = calcKisanAamadLabourTotal({
      aamadRows: aamadList,
      kisanId: kisan.id,
      cropFilter: effectiveCalcCropFilter,
      asOnDate: effectiveDate,
    });
    const otherDeductionsTotal = round2(
      deductions.reduce((s, d) => s + Math.max(0, Number(d.amount) || 0), 0)
    );
    const paymentsMade = round2(boliRows.reduce((s, r) => s + r.paid_amount, 0));
    const amountAvailable = round2(
      Math.max(0, netAfterCommission - labourDeduction - otherDeductionsTotal - paymentsMade)
    );

    const ledger = calculateKisanUdhaarLedger({
      kisan,
      udhaarEntries: udhaarList,
      wapsiEntries: wapsiList,
      asOnDate: effectiveDate,
      allocationMode,
      freeDays,
      defaultRateMonthly: firmDefaultRate,
    });

    const adjustAmount = round2(Math.min(amountAvailable, ledger.totalDue));
    const remainingPayable = round2(Math.max(0, amountAvailable - adjustAmount));
    const remainingUdhaarDue = round2(Math.max(0, ledger.totalDue - adjustAmount));

    const interestSegments: HisaabSegmentSnapshot[] = ledger.segments.map((seg) => ({
      fromDate: seg.fromDate,
      toDate: seg.toDate,
      principal: seg.principal,
      ratePerMonthPct: seg.ratePerMonthPct,
      months: seg.months,
      days: seg.days,
      interest: seg.interest,
    }));

    return {
      kisan,
      boliRows,
      grossSale,
      commissionTotal,
      netAfterCommission,
      labourDeduction,
      otherDeductionsTotal,
      paymentsMade,
      amountAvailable,
      udhaarPrincipalDue: ledger.principalDue,
      udhaarInterestDue: ledger.interestDue,
      udhaarTotalDue: ledger.totalDue,
      adjustAmount,
      remainingPayable,
      remainingUdhaarDue,
      interestSegments,
    };
  }, [
    selectedKisanId,
    kisanMap,
    allKisanMap,
    settlementDate,
    todayISO,
    aamadList,
    boliList,
    effectiveCalcCropFilter,
    payments,
    jformByBoliMap,
    buyerMap,
    deductions,
    udhaarList,
    wapsiList,
    allocationMode,
    freeDays,
    firmDefaultRate,
  ]);

  // Display view values: use frozen snapshot if locked, else live calculation
  const viewCalc = useMemo(() => {
    if (editingHisaab && editingHisaab.status === 'final') {
      return {
        kisan: kisanMap.get(editingHisaab.kisan_id),
        boliRows: editingHisaab.boli_rows || [],
        grossSale: editingHisaab.gross_sale,
        commissionTotal: editingHisaab.commission_total,
        netAfterCommission: round2(editingHisaab.gross_sale - editingHisaab.commission_total),
        labourDeduction: round2(Number(editingHisaab.labour_deduction) || 0),
        otherDeductionsTotal: editingHisaab.other_deductions_total,
        paymentsMade: editingHisaab.payments_made,
        amountAvailable: editingHisaab.amount_available,
        udhaarPrincipalDue: editingHisaab.udhaar_principal_due,
        udhaarInterestDue: editingHisaab.udhaar_interest_due,
        udhaarTotalDue: editingHisaab.udhaar_total_due,
        adjustAmount: editingHisaab.adjust_amount,
        remainingPayable: editingHisaab.remaining_payable,
        remainingUdhaarDue: editingHisaab.remaining_udhaar_due,
        interestSegments: editingHisaab.interest_segments || [],
      };
    }
    return liveCalc;
  }, [editingHisaab, kisanMap, liveCalc]);

  const buildSnapshotPartyBreakdown = useCallback(
    (rows: HisaabBoliSnapshot[], mainKisan?: Kisan) => {
      return rows.map((r) => {
        const srcBoli = boliMap.get(r.boli_id);
        const {partyKisan} = resolvePartyAndMain(
          allKisanMap,
          mainKisan?.id || srcBoli?.kisan_id || '',
          r.party_kisan_id || srcBoli?.party_kisan_id
        );
        const relCode =
          r.relation ||
          (partyKisan && isLinkedParty(partyKisan) ? partyKisan.relation || 'other' : 'self');
        const linked = relCode !== 'self';
        const partyName = r.party_label || partyKisan?.name || mainKisan?.name || '—';
        const relationLabel = getRelationLabel(relCode, lang);
        const netAmount = round2(Number(r.net_for_kisan) || 0);
        const paidAmount = round2(Number(r.paid_amount) || 0);
        return {
          boliId: r.boli_id,
          jformNo: r.jform_no,
          date: r.date,
          partyName,
          relationLabel,
          isLinked: linked,
          qtl: round2(Number(r.weight_qtl) || 0),
          netAmount,
          paidAmount,
          balance: round2(netAmount - paidAmount),
        };
      });
    },
    [boliMap, allKisanMap, lang]
  );

  const viewPartyBreakdown = useMemo(
    () => buildSnapshotPartyBreakdown(viewCalc.boliRows, viewCalc.kisan),
    [buildSnapshotPartyBreakdown, viewCalc.boliRows, viewCalc.kisan]
  );

  const viewPartyTotals = useMemo(
    () =>
      viewPartyBreakdown.reduce(
        (acc, r) => ({
          qtl: round2(acc.qtl + r.qtl),
          netAmount: round2(acc.netAmount + r.netAmount),
          paidAmount: round2(acc.paidAmount + r.paidAmount),
          balance: round2(acc.balance + r.balance),
        }),
        {qtl: 0, netAmount: 0, paidAmount: 0, balance: 0}
      ),
    [viewPartyBreakdown]
  );

  const printPartyBreakdown = useMemo(
    () =>
      printData ? buildSnapshotPartyBreakdown(printData.boliRows, printData.kisan) : [],
    [buildSnapshotPartyBreakdown, printData]
  );

  const printPartyTotals = useMemo(
    () =>
      printPartyBreakdown.reduce(
        (acc, r) => ({
          qtl: round2(acc.qtl + r.qtl),
          netAmount: round2(acc.netAmount + r.netAmount),
          paidAmount: round2(acc.paidAmount + r.paidAmount),
          balance: round2(acc.balance + r.balance),
        }),
        {qtl: 0, netAmount: 0, paidAmount: 0, balance: 0}
      ),
    [printPartyBreakdown]
  );

  const startNewHisaab = () => {
    setError(null);
    setNotice(null);
    setEditingHisaab(null);
    setSeasonYear(defaultSeason);
    setCropFilter(isSingleCrop ? crop : 'all');
    setSettlementDate(todayISO);
    setDeductions([]);
    setRemarks('');
    setActiveTab('calculator');
  };

  const openSavedHisaab = (row: Hisaab) => {
    setError(null);
    setNotice(null);
    setEditingHisaab(row);
    setSelectedKisanId(row.kisan_id);
    setSeasonYear(row.season_year);
    setCropFilter(row.crop_filter);
    setSettlementDate(row.settlement_date);
    setDeductions(row.deductions || []);
    setRemarks(row.remarks || '');
    setActiveTab('calculator');
  };

  const handleAddDeduction = () => {
    if (isLocked) return;
    setDeductions((prev) => [...prev, {id: makeLineId(), label: '', amount: 0}]);
  };

  const handleUpdateDeduction = (
    id: string,
    field: 'label' | 'amount',
    value: string
  ) => {
    if (isLocked) return;
    setDeductions((prev) =>
      prev.map((d) =>
        d.id === id
          ? {
              ...d,
              [field]: field === 'amount' ? Math.max(0, Number(value) || 0) : value,
            }
          : d
      )
    );
  };

  const handleRemoveDeduction = (id: string) => {
    if (isLocked) return;
    setDeductions((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSave = async (targetStatus: HisaabStatus) => {
    if (isLocked) return;
    if (!liveCalc.kisan) {
      setError(ht.needKisanWarning);
      return;
    }

    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const cleanDeductions = deductions
        .map((d) => ({
          id: d.id,
          label: d.label.trim() || (lang === 'pa' ? 'ਕਟੌਤੀ' : 'Deduction'),
          amount: round2(Math.max(0, Number(d.amount) || 0)),
        }))
        .filter((d) => d.amount > 0 || d.label);

      const latestHisaabs = await db.list<Hisaab>('hisaab', activeFirm.id);
      const hisaabNo = editingHisaab?.hisaab_no || getNextHisaabNo(latestHisaabs);

      let wapsiId = '';
      let wapsiReceiptNo = '';
      let finalizedAt = '';

      if (targetStatus === 'final') {
        finalizedAt = new Date().toISOString();
        if (liveCalc.adjustAmount > 0.009) {
          const latestWapsi = await db.list<Wapsi>('wapsi', activeFirm.id);
          wapsiReceiptNo = getNextWapsiReceiptNo(latestWapsi);
          const createdWapsi = await db.save<Wapsi>('wapsi', {
            firm_id: activeFirm.id,
            receipt_no: wapsiReceiptNo,
            date: settlementDate || todayISO,
            kisan_id: liveCalc.kisan.id,
            mode: 'fasal_adjust',
            amount: liveCalc.adjustAmount,
            upi_ref: hisaabNo,
            remarks: `${hisaabNo} (${seasonYear || defaultSeason})`,
          });
          wapsiId = createdWapsi.id;
        }
      }

      const saved = await db.save<Hisaab>('hisaab', {
        id: editingHisaab?.id,
        firm_id: activeFirm.id,
        hisaab_no: hisaabNo,
        kisan_id: liveCalc.kisan.id,
        season_year: seasonYear.trim() || defaultSeason,
        crop_filter: effectiveCalcCropFilter,
        settlement_date: settlementDate || todayISO,
        status: targetStatus,
        gross_sale: liveCalc.grossSale,
        commission_total: liveCalc.commissionTotal,
        labour_deduction: liveCalc.labourDeduction,
        deductions: cleanDeductions,
        other_deductions_total: liveCalc.otherDeductionsTotal,
        payments_made: liveCalc.paymentsMade,
        amount_available: liveCalc.amountAvailable,
        udhaar_principal_due: liveCalc.udhaarPrincipalDue,
        udhaar_interest_due: liveCalc.udhaarInterestDue,
        udhaar_total_due: liveCalc.udhaarTotalDue,
        adjust_amount: liveCalc.adjustAmount,
        remaining_payable: liveCalc.remainingPayable,
        remaining_udhaar_due: liveCalc.remainingUdhaarDue,
        wapsi_id: wapsiId,
        wapsi_receipt_no: wapsiReceiptNo,
        finalized_at: finalizedAt,
        remarks: remarks.trim(),
        boli_rows: liveCalc.boliRows,
        interest_segments: liveCalc.interestSegments,
      });

      setEditingHisaab(saved);
      setDeductions(cleanDeductions);
      setNotice(
        targetStatus === 'final'
          ? `${saved.hisaab_no} — ${ht.final}${wapsiReceiptNo ? ` (${wapsiReceiptNo})` : ''}`
          : `${saved.hisaab_no} — ${t.saved}`
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save hisaab');
    } finally {
      setSaving(false);
    }
  };

  const handleReopen = async (row: Hisaab) => {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      if (row.wapsi_id) {
        await db.remove('wapsi', row.wapsi_id);
      }
      const reopened = await db.save<Hisaab>('hisaab', {
        id: row.id,
        firm_id: activeFirm.id,
        status: 'draft',
        wapsi_id: '',
        wapsi_receipt_no: '',
        finalized_at: '',
      });
      if (editingHisaab?.id === row.id) {
        setEditingHisaab(reopened);
      }
      setNotice(`${row.hisaab_no} — ${ht.draft}`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen hisaab');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteHisaab = async (row: Hisaab) => {
    if (row.status === 'final' && row.wapsi_id) {
      await db.remove('wapsi', row.wapsi_id);
    }
    await db.remove('hisaab', row.id);
    if (editingHisaab?.id === row.id) {
      startNewHisaab();
    }
    await loadData();
  };

  const buildCurrentPrintPayload = () => ({
    hisaabNo: editingHisaab?.hisaab_no || ht.draft,
    status: (editingHisaab?.status || 'draft') as HisaabStatus,
    kisan: viewCalc.kisan,
    seasonYear: editingHisaab?.season_year || seasonYear || defaultSeason,
    cropFilter: editingHisaab?.status === 'final' ? editingHisaab.crop_filter : effectiveCalcCropFilter,
    settlementDate: editingHisaab?.settlement_date || settlementDate || todayISO,
    grossSale: viewCalc.grossSale,
    commissionTotal: viewCalc.commissionTotal,
    labourDeduction: viewCalc.labourDeduction,
    deductions: editingHisaab?.status === 'final' ? editingHisaab.deductions : deductions,
    otherDeductionsTotal: viewCalc.otherDeductionsTotal,
    paymentsMade: viewCalc.paymentsMade,
    amountAvailable: viewCalc.amountAvailable,
    udhaarPrincipalDue: viewCalc.udhaarPrincipalDue,
    udhaarInterestDue: viewCalc.udhaarInterestDue,
    udhaarTotalDue: viewCalc.udhaarTotalDue,
    adjustAmount: viewCalc.adjustAmount,
    remainingPayable: viewCalc.remainingPayable,
    remainingUdhaarDue: viewCalc.remainingUdhaarDue,
    wapsiReceiptNo: editingHisaab?.wapsi_receipt_no || '',
    remarks: editingHisaab?.status === 'final' ? editingHisaab.remarks : remarks,
    boliRows: viewCalc.boliRows,
    interestSegments: viewCalc.interestSegments,
  });

  const buildRowPrintPayload = (row: Hisaab) => ({
    hisaabNo: row.hisaab_no,
    status: row.status,
    kisan: kisanMap.get(row.kisan_id),
    seasonYear: row.season_year,
    cropFilter: row.crop_filter,
    settlementDate: row.settlement_date,
    grossSale: row.gross_sale,
    commissionTotal: row.commission_total,
    labourDeduction: round2(Number(row.labour_deduction) || 0),
    deductions: row.deductions || [],
    otherDeductionsTotal: row.other_deductions_total,
    paymentsMade: row.payments_made,
    amountAvailable: row.amount_available,
    udhaarPrincipalDue: row.udhaar_principal_due,
    udhaarInterestDue: row.udhaar_interest_due,
    udhaarTotalDue: row.udhaar_total_due,
    adjustAmount: row.adjust_amount,
    remainingPayable: row.remaining_payable,
    remainingUdhaarDue: row.remaining_udhaar_due,
    wapsiReceiptNo: row.wapsi_receipt_no || '',
    remarks: row.remarks || '',
    boliRows: row.boli_rows || [],
    interestSegments: row.interest_segments || [],
  });

  const runHisaabExport = (
    payload: ReturnType<typeof buildCurrentPrintPayload>,
    action: 'print' | 'pdf' | 'share'
  ) => {
    setPrintData(payload);
    setTimeout(async () => {
      if (action === 'print') {
        window.print();
        return;
      }
      const el = document.getElementById('hisaab-print-sheet');
      if (!el) return;
      const filename = `hisaab_${payload.hisaabNo}_${payload.kisan?.code || 'kisan'}_${payload.settlementDate}.pdf`;
      const payloadCropLabel =
        payload.cropFilter === 'all' ? ht.allCrops : t.crops[payload.cropFilter];
      const blob = await makePdf(el, filename, {
        firm: activeFirm,
        dateLabel: formatDateIN(payload.settlementDate),
        cropLabel: payloadCropLabel,
      });
      if (action === 'pdf') {
        downloadPdfBlob(blob, filename);
      } else {
        const msg = buildDocMessage(settings, 'hisaab', {
          kisan: payload.kisan?.name || '—',
          aadhaar: formatMaskedAadhaar(payload.kisan?.aadhaar_no),
          firm: activeFirm.name,
          amount: formatINR(payload.remainingPayable),
          due: formatINR(payload.remainingUdhaarDue),
          date: formatDateIN(payload.settlementDate),
          slipno: payload.hisaabNo,
        });
        await sharePdf(blob, filename, msg, payload.kisan?.mobile);
      }
    }, 80);
  };

  const triggerPrintCurrent = () => {
    runHisaabExport(buildCurrentPrintPayload(), 'print');
  };

  const triggerPrintRow = (row: Hisaab) => {
    runHisaabExport(buildRowPrintPayload(row), 'print');
  };

  // List filters & totals
  const availableSeasons = useMemo(() => {
    const set = new Set<string>([defaultSeason]);
    for (const h of hisaabList) {
      if (h.season_year) set.add(h.season_year);
    }
    return Array.from(set);
  }, [hisaabList, defaultSeason]);

  const filteredHisaabs = useMemo(() => {
    return hisaabList.filter((h) => {
      if (isSingleCrop) {
        const matchesCrop =
          h.crop_filter === crop ||
          (h.crop_filter === 'all' && (h.boli_rows || []).some((r) => r.crop_code === crop));
        if (!matchesCrop) return false;
      }
      if (listSeasonFilter !== 'all' && h.season_year !== listSeasonFilter) return false;
      if (listKisanFilter !== 'all' && h.kisan_id !== listKisanFilter) return false;
      if (listStatusFilter !== 'all' && h.status !== listStatusFilter) return false;
      return true;
    });
  }, [hisaabList, isSingleCrop, crop, listSeasonFilter, listKisanFilter, listStatusFilter]);

  const listTotals = useMemo(() => {
    return {
      payable: round2(filteredHisaabs.reduce((s, h) => s + (Number(h.remaining_payable) || 0), 0)),
      adjusted: round2(filteredHisaabs.reduce((s, h) => s + (Number(h.adjust_amount) || 0), 0)),
      due: round2(filteredHisaabs.reduce((s, h) => s + (Number(h.remaining_udhaar_due) || 0), 0)),
    };
  }, [filteredHisaabs]);

  const hasListFilters =
    listSeasonFilter !== 'all' || listKisanFilter !== 'all' || listStatusFilter !== 'all';

  return (
    <>
      <div className="no-print space-y-5">
        {/* Header */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">{ht.title}</h1>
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
            {activeTab === 'calculator' && viewCalc.kisan && (
              <>
                <button
                  type="button"
                  onClick={() => runHisaabExport(buildCurrentPrintPayload(), 'share')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-3 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap shrink-0"
                >
                  <MessageCircle className="h-4 w-4" />
                  <span>{t.pdfShare.shareWhatsApp}</span>
                </button>
                <button
                  type="button"
                  onClick={() => runHisaabExport(buildCurrentPrintPayload(), 'pdf')}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4 text-[#166534]" />
                  <span>{t.pdfShare.downloadPdf}</span>
                </button>
                <button
                  type="button"
                  onClick={triggerPrintCurrent}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <Printer className="h-4 w-4" />
                  <span>{ht.printBtn}</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={startNewHisaab}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
            >
              <Plus className="h-5 w-5" />
              <span>{ht.newHisaab}</span>
            </button>
          </div>
        </div>

        {/* Sub-navigation Tabs */}
        <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
          {(
            [
              {key: 'calculator', label: ht.tabCalculator},
              {key: 'list', label: `${ht.tabList} (${filteredHisaabs.length})`},
            ] as Array<{key: HisaabTab; label: string}>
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

        {/* TAB 1: SETTLEMENT CALCULATOR / DETAIL */}
        {activeTab === 'calculator' && (
          <div className="space-y-5">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                {error}
              </div>
            )}
            {notice && (
              <div className="flex items-center gap-2 rounded-xl border border-[#166534]/30 bg-emerald-50 px-4 py-3 text-sm font-semibold text-[#166534]">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{notice}</span>
              </div>
            )}

            {/* Locked Finalized Banner + Pay Now Shortcut */}
            {isLocked && editingHisaab && (
              <div className="flex flex-col gap-3 rounded-2xl border border-[#166534]/40 bg-emerald-50/80 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#166534] text-white">
                    <Lock className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num text-base font-bold text-slate-900">
                        {editingHisaab.hisaab_no}
                      </span>
                      <span className="text-xs font-bold text-[#166534]">{ht.final}</span>
                      {editingHisaab.wapsi_receipt_no && (
                        <span className="font-mono-num text-xs font-semibold text-slate-700">
                          · {ht.wapsiCreatedNote}: {editingHisaab.wapsi_receipt_no}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-700">{ht.lockedNotice}</p>
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {editingHisaab.remaining_payable > 0.009 && (
                    <button
                      type="button"
                      onClick={onNavigateToPayment}
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#166534] px-4 text-sm font-semibold text-white hover:bg-[#14532d]"
                    >
                      <Banknote className="h-4 w-4" />
                      <span>
                        {ht.payNowBtn} ({formatINR(editingHisaab.remaining_payable)})
                      </span>
                    </button>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => handleReopen(editingHisaab)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-60"
                  >
                    <RotateCcw className="h-4 w-4" />
                    <span>{ht.reopenBtn}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Selection Controls: Kisan, Season, Crop Filter, Settlement Date */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <div className="mb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num text-sm font-bold text-[#166534]">
                    {editingHisaab?.hisaab_no || ht.newHisaab}
                  </span>
                  {editingHisaab && (
                    <span
                      className={`text-xs font-bold ${
                        editingHisaab.status === 'final' ? 'text-[#166534]' : 'text-amber-700'
                      }`}
                    >
                      · {editingHisaab.status === 'final' ? ht.final : ht.draft}
                    </span>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {ht.kisan} *
                  </label>
                  {kisans.length === 0 ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900">
                      {t.aamad.noKisansWarning}
                    </div>
                  ) : (
                    <KisanTypeAheadSelect
                      lang={lang}
                      disabled={isLocked}
                      value={selectedKisanId}
                      onChange={(id) => setSelectedKisanId(id)}
                      photoMap={photoMap}
                      placeholder={ht.searchKisan}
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
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {ht.season}
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={seasonYear}
                    onChange={(e) => setSeasonYear(e.target.value)}
                    placeholder="2026-27"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {ht.cropFilter}
                  </label>
                  <select
                    disabled={isLocked || isSingleCrop}
                    value={effectiveCalcCropFilter}
                    onChange={(e) => setCropFilter(e.target.value as HisaabCropFilter)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                  >
                    <option value="all">{ht.allCrops}</option>
                    {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                      <option key={c} value={c}>
                        {t.crops[c]}
                      </option>
                    ))}
                  </select>
                  {!isLocked && isSingleCrop && (
                    <p className="mt-1 text-[11px] font-medium text-[#166534]">
                      {t.cropSelector.lockedHint}
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    {ht.settlementDate}
                  </label>
                  <input
                    type="date"
                    disabled={isLocked}
                    value={settlementDate}
                    onChange={(e) => setSettlementDate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                  />
                </div>
              </div>

              {viewCalc.kisan && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    <KisanAvatar
                      name={viewCalc.kisan.name}
                      photoUrl={photoMap.get(viewCalc.kisan.id)}
                      subtitle={[viewCalc.kisan.village, viewCalc.kisan.mobile]
                        .filter(Boolean)
                        .join(' · ')}
                      size="md"
                      lang={lang}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-sm font-bold text-slate-900">
                        {viewCalc.kisan.code} · {viewCalc.kisan.name}
                      </div>
                      <div className="text-xs text-slate-600">
                        {[
                          viewCalc.kisan.father_name,
                          viewCalc.kisan.village,
                          viewCalc.kisan.mobile,
                          formatMaskedAadhaar(viewCalc.kisan.aadhaar_no)
                            ? `${t.kisan.aadhaarLabelShort}: ${formatMaskedAadhaar(viewCalc.kisan.aadhaar_no)}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </section>

            {/* Settlement Calculation Summary (Lines a through f) */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="text-base font-bold text-slate-900">{ht.calcTitle}</h2>

              <div className="mt-4 space-y-2.5 text-sm">
                {/* a. Gross Sale */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-700">{ht.lineGrossSale}</span>
                  <span className="font-mono-num text-base font-bold text-slate-900">
                    {formatINR(viewCalc.grossSale)}
                  </span>
                </div>

                {/* b. Minus Commission */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-700">{ht.lineMinusCommission}</span>
                  <span className="font-mono-num font-semibold text-red-700">
                    - {formatINR(viewCalc.commissionTotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4 rounded-xl bg-slate-50 px-3 py-2 text-xs">
                  <span className="font-semibold text-slate-600">{ht.lineNetAfterCommission}</span>
                  <span className="font-mono-num font-bold text-slate-900">
                    {formatINR(viewCalc.netAfterCommission)}
                  </span>
                </div>

                {/* Auto Labour Deduction (from Aamad slips) */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-700">{ht.lineLabourDeduction}</span>
                  <span className="font-mono-num font-semibold text-red-700">
                    - {formatINR(viewCalc.labourDeduction)}
                  </span>
                </div>

                {/* c. Other Deductions (Manual lines) */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-medium text-slate-700">{ht.lineOtherDeductions}</span>
                    <span className="font-mono-num font-semibold text-red-700">
                      - {formatINR(viewCalc.otherDeductionsTotal)}
                    </span>
                  </div>

                  {deductions.length > 0 && (
                    <div className="space-y-2">
                      {deductions.map((line) => (
                        <div key={line.id} className="flex items-center gap-2">
                          <input
                            type="text"
                            disabled={isLocked}
                            value={line.label}
                            onChange={(e) =>
                              handleUpdateDeduction(line.id, 'label', e.target.value)
                            }
                            placeholder={ht.deductionPlaceholder}
                            className="min-h-[40px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                          />
                          <input
                            type="number"
                            min="0"
                            step="1"
                            disabled={isLocked}
                            value={line.amount || ''}
                            onChange={(e) =>
                              handleUpdateDeduction(line.id, 'amount', e.target.value)
                            }
                            placeholder="0"
                            className="font-mono-num min-h-[40px] w-28 rounded-xl border border-slate-300 bg-white px-3 text-right text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 sm:w-36"
                          />
                          {!isLocked && (
                            <button
                              type="button"
                              onClick={() => handleRemoveDeduction(line.id)}
                              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-red-200 bg-white text-red-600 hover:bg-red-50"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {!isLocked && (
                    <button
                      type="button"
                      onClick={handleAddDeduction}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>{ht.addDeduction}</span>
                    </button>
                  )}
                </div>

                {/* d. Minus Payments Already Made */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="font-medium text-slate-700">{ht.lineMinusPayments}</span>
                  <span className="font-mono-num font-semibold text-red-700">
                    - {formatINR(viewCalc.paymentsMade)}
                  </span>
                </div>

                {/* Amount Available */}
                <div className="flex items-center justify-between gap-4 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5">
                  <span className="font-bold text-[#166534]">{ht.lineAvailable}</span>
                  <span className="font-mono-num text-lg font-bold text-[#166534]">
                    {formatINR(viewCalc.amountAvailable)}
                  </span>
                </div>

                {/* e. Udhaar Due as on settlement date */}
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 space-y-1.5">
                  <div className="flex items-center justify-end">
                    <span className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                      {t.cropSelector.debtCommonBadge}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-600">
                    <span>{ht.lineUdhaarPrincipal}</span>
                    <span className="font-mono-num font-semibold">
                      {formatINR(viewCalc.udhaarPrincipalDue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 text-xs text-slate-600">
                    <span>{ht.lineUdhaarInterest}</span>
                    <span className="font-mono-num font-semibold text-amber-700">
                      {formatINR(viewCalc.udhaarInterestDue)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-4 border-t border-slate-200 pt-1.5 text-sm font-bold text-slate-900">
                    <span>{ht.lineUdhaarTotalDue}</span>
                    <span className="font-mono-num text-red-700">
                      {formatINR(viewCalc.udhaarTotalDue)}
                    </span>
                  </div>
                </div>

                {/* f. Adjust + Final Outputs */}
                <div className="flex items-center justify-between gap-4 border-b border-slate-100 pb-2">
                  <span className="font-semibold text-slate-800">{ht.lineAdjusted}</span>
                  <span className="font-mono-num text-base font-bold text-amber-700">
                    {formatINR(viewCalc.adjustAmount)}
                  </span>
                </div>

                <div className="grid grid-cols-1 gap-3 pt-1 sm:grid-cols-2">
                  <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50 p-4">
                    <div className="text-xs font-semibold text-[#166534]">
                      {ht.lineRemainingPayable}
                    </div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-[#166534]">
                      {formatINR(viewCalc.remainingPayable)}
                    </div>
                  </div>
                  <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <div className="text-xs font-semibold text-slate-600">
                      {ht.lineRemainingUdhaarDue}
                    </div>
                    <div className="font-mono-num mt-1 text-2xl font-bold text-red-700">
                      {formatINR(viewCalc.remainingUdhaarDue)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Remarks + Action Buttons */}
              <div className="mt-4 space-y-4 border-t border-slate-100 pt-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {ht.remarks}
                  </label>
                  <input
                    type="text"
                    disabled={isLocked}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                  />
                </div>

                {!isLocked && (
                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      disabled={saving || !liveCalc.kisan}
                      onClick={() => handleSave('draft')}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4" />
                      <span>{ht.saveDraft}</span>
                    </button>
                    <button
                      type="button"
                      disabled={saving || !liveCalc.kisan}
                      onClick={() => handleSave('final')}
                      className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                    >
                      <CheckCircle2 className="h-5 w-5" />
                      <span>{ht.finalizeBtn}</span>
                    </button>
                  </div>
                )}
              </div>
            </section>

            {/* Boli / J-Form Rows Used */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              <h2 className="text-base font-bold text-slate-900">
                {ht.boliRowsTitle} ({viewCalc.boliRows.length})
              </h2>

              {viewCalc.boliRows.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">{ht.noBoliRows}</p>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="mt-3 space-y-2.5 md:hidden">
                    {viewPartyBreakdown.map((pr, idx) => {
                      const r = viewCalc.boliRows[idx];
                      return (
                        <div
                          key={r.boli_id}
                          className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                                <span className="font-mono-num font-bold text-[#166534]">
                                  {r.jform_no}
                                </span>
                                <span>·</span>
                                <span className="font-mono-num">{formatDateIN(r.date)}</span>
                                <span
                                  className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                                    pr.isLinked
                                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                                      : 'border-emerald-200 bg-emerald-50 text-[#166534]'
                                  }`}
                                >
                                  {pr.partyName} ({pr.relationLabel})
                                </span>
                              </div>
                              <div className="mt-0.5 text-sm font-bold text-slate-900">
                                {t.crops[r.crop_code]} · {r.buyer_name}
                              </div>
                              <div className="font-mono-num mt-0.5 text-xs text-slate-600">
                                {r.weight_qtl.toFixed(2)} {ht.qtl} × {formatINR(r.rate_per_qtl)}
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono-num text-sm font-bold text-slate-900">
                                {formatINR(r.total_amount)}
                              </div>
                              <div className="font-mono-num text-xs text-slate-500">
                                {ht.commission}: {formatINR(r.commission_amount)}
                              </div>
                              <div className="font-mono-num text-xs font-semibold text-[#166534]">
                                {ht.paidAmount}: {formatINR(r.paid_amount)}
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="mt-3 hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">{ht.jformNo}</th>
                          <th className="py-2.5 px-3">{ht.date}</th>
                          <th className="py-2.5 px-3">{ht.partyCol}</th>
                          <th className="py-2.5 px-3">{ht.crop}</th>
                          <th className="py-2.5 px-3">{ht.agency}</th>
                          <th className="py-2.5 px-3 text-right">{ht.qtl}</th>
                          <th className="py-2.5 px-3 text-right">{ht.rate}</th>
                          <th className="py-2.5 px-3 text-right">{ht.grossAmount}</th>
                          <th className="py-2.5 px-3 text-right">{ht.commission}</th>
                          <th className="py-2.5 px-3 text-right">{ht.netAmount}</th>
                          <th className="py-2.5 pl-3 text-right">{ht.paidAmount}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {viewCalc.boliRows.map((r, idx) => {
                          const pr = viewPartyBreakdown[idx];
                          return (
                            <tr key={r.boli_id} className="hover:bg-slate-50">
                              <td className="font-mono-num py-2.5 pr-3 font-bold text-[#166534]">
                                {r.jform_no}
                              </td>
                              <td className="font-mono-num py-2.5 px-3 text-slate-700">
                                {formatDateIN(r.date)}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="font-medium text-slate-900">{pr.partyName}</div>
                                <div
                                  className={`text-[11px] font-semibold ${
                                    pr.isLinked ? 'text-amber-700' : 'text-[#166534]'
                                  }`}
                                >
                                  {pr.relationLabel}
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-slate-800">
                                {t.crops[r.crop_code]}
                              </td>
                              <td className="py-2.5 px-3 text-slate-700">{r.buyer_name}</td>
                              <td className="font-mono-num py-2.5 px-3 text-right text-slate-800">
                                {r.weight_qtl.toFixed(2)}
                              </td>
                              <td className="font-mono-num py-2.5 px-3 text-right text-slate-700">
                                {formatINR(r.rate_per_qtl)}
                              </td>
                              <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-slate-900">
                                {formatINR(r.total_amount)}
                              </td>
                              <td className="font-mono-num py-2.5 px-3 text-right text-red-700">
                                {formatINR(r.commission_amount)}
                              </td>
                              <td className="font-mono-num py-2.5 px-3 text-right font-semibold text-slate-900">
                                {formatINR(r.net_for_kisan)}
                              </td>
                              <td className="font-mono-num py-2.5 pl-3 text-right font-semibold text-[#166534]">
                                {formatINR(r.paid_amount)}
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

            {/* Party-wise Breakdown (Main + Linked Parties) */}
            {viewPartyBreakdown.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">
                  {ht.partyBreakdownTitle} ({viewPartyBreakdown.length})
                </h2>

                {/* Mobile Cards */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {viewPartyBreakdown.map((pr) => (
                    <div
                      key={`pb_${pr.boliId}`}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-mono-num font-bold text-[#166534]">
                              {pr.jformNo}
                            </span>
                            <span
                              className={`rounded-md border px-1.5 py-0.5 text-[11px] font-semibold ${
                                pr.isLinked
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-emerald-200 bg-emerald-50 text-[#166534]'
                              }`}
                            >
                              {pr.relationLabel}
                            </span>
                          </div>
                          <div className="mt-0.5 text-sm font-bold text-slate-900">
                            {pr.partyName}
                          </div>
                          <div className="font-mono-num mt-0.5 text-xs text-slate-600">
                            {pr.qtl.toFixed(2)} {ht.qtl} · {ht.paidAmount}:{' '}
                            {formatINR(pr.paidAmount)}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono-num text-sm font-bold text-slate-900">
                            {formatINR(pr.netAmount)}
                          </div>
                          <div
                            className={`font-mono-num text-xs font-semibold ${
                              pr.balance > 0.01 ? 'text-amber-700' : 'text-[#166534]'
                            }`}
                          >
                            {ht.balanceCol}: {formatINR(pr.balance)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[700px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2 pr-3">{ht.partyCol}</th>
                        <th className="py-2 px-3">{ht.relationCol}</th>
                        <th className="py-2 px-3">{ht.jformNo}</th>
                        <th className="py-2 px-3 text-right">{ht.qtl}</th>
                        <th className="py-2 px-3 text-right">{ht.netAmount}</th>
                        <th className="py-2 px-3 text-right">{ht.paidAmount}</th>
                        <th className="py-2 pl-3 text-right">{ht.balanceCol}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewPartyBreakdown.map((pr) => (
                        <tr key={`pb_d_${pr.boliId}`} className="hover:bg-slate-50">
                          <td className="py-2 pr-3 font-semibold text-slate-900">
                            {pr.partyName}
                          </td>
                          <td className="py-2 px-3">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${
                                pr.isLinked
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-emerald-200 bg-emerald-50 text-[#166534]'
                              }`}
                            >
                              {pr.relationLabel}
                            </span>
                          </td>
                          <td className="font-mono-num py-2 px-3 font-bold text-[#166534]">
                            {pr.jformNo}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right text-slate-800">
                            {pr.qtl.toFixed(2)}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right font-semibold text-slate-900">
                            {formatINR(pr.netAmount)}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right font-semibold text-[#166534]">
                            {formatINR(pr.paidAmount)}
                          </td>
                          <td
                            className={`font-mono-num py-2 pl-3 text-right font-bold ${
                              pr.balance > 0.01 ? 'text-amber-700' : 'text-[#166534]'
                            }`}
                          >
                            {formatINR(pr.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="border-t-2 border-slate-200 bg-slate-50/70 font-bold text-slate-900">
                        <td colSpan={3} className="py-2 pr-3 text-xs uppercase text-slate-600">
                          {t.reports.totalsRow}
                        </td>
                        <td className="font-mono-num py-2 px-3 text-right">
                          {viewPartyTotals.qtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num py-2 px-3 text-right">
                          {formatINR(viewPartyTotals.netAmount)}
                        </td>
                        <td className="font-mono-num py-2 px-3 text-right text-[#166534]">
                          {formatINR(viewPartyTotals.paidAmount)}
                        </td>
                        <td className="font-mono-num py-2 pl-3 text-right text-amber-700">
                          {formatINR(viewPartyTotals.balance)}
                        </td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              </section>
            )}

            {/* Interest Breakdown Segments */}
            {viewCalc.interestSegments.length > 0 && (
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">
                  {ht.interestBreakdownTitle}
                </h2>
                <div className="mt-3 overflow-x-auto">
                  <table className="w-full min-w-[640px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2 pr-3">{t.udhaar.from}</th>
                        <th className="py-2 px-3">{t.udhaar.to}</th>
                        <th className="py-2 px-3 text-right">{t.udhaar.principal}</th>
                        <th className="py-2 px-3 text-right">% / mo</th>
                        <th className="py-2 px-3 text-right">{t.udhaar.months}</th>
                        <th className="py-2 px-3 text-right">{t.udhaar.days}</th>
                        <th className="py-2 pl-3 text-right">{t.udhaar.interest}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {viewCalc.interestSegments.map((seg, idx) => (
                        <tr key={`${seg.fromDate}_${idx}`}>
                          <td className="font-mono-num py-2 pr-3 text-slate-700">
                            {formatDateIN(seg.fromDate)}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-slate-700">
                            {formatDateIN(seg.toDate)}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right font-semibold text-slate-900">
                            {formatINR(seg.principal)}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right text-slate-600">
                            {seg.ratePerMonthPct.toFixed(2)}%
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right text-slate-800">
                            {seg.months}
                          </td>
                          <td className="font-mono-num py-2 px-3 text-right text-slate-800">
                            {seg.days}
                          </td>
                          <td className="font-mono-num py-2 pl-3 text-right font-bold text-amber-700">
                            {formatINR(seg.interest)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </div>
        )}

        {/* TAB 2: HISAAB REGISTER / LIST */}
        {activeTab === 'list' && (
          <div className="space-y-5">
            {/* Totals Cards (Payable, Adjusted, Due) */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/70 p-4">
                <div className="text-xs font-semibold text-[#166534]">{ht.totalPayableCard}</div>
                <div className="font-mono-num mt-1.5 text-2xl font-bold text-[#166534]">
                  {formatINR(listTotals.payable)}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-500">{ht.totalAdjustedCard}</div>
                <div className="font-mono-num mt-1.5 text-2xl font-bold text-amber-700">
                  {formatINR(listTotals.adjusted)}
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-4">
                <div className="text-xs font-semibold text-slate-500">{ht.totalDueCard}</div>
                <div className="font-mono-num mt-1.5 text-2xl font-bold text-red-700">
                  {formatINR(listTotals.due)}
                </div>
              </div>
            </div>

            {/* Filters (Season, Kisan, Status draft/final) */}
            <div className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {ht.season}
                  </label>
                  <select
                    value={listSeasonFilter}
                    onChange={(e) => setListSeasonFilter(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                  >
                    <option value="all">{ht.allSeasons}</option>
                    {availableSeasons.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {ht.kisan}
                  </label>
                  <select
                    value={listKisanFilter}
                    onChange={(e) => setListKisanFilter(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                  >
                    <option value="all">{ht.allKisans}</option>
                    {kisans.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.code} · {k.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-500">
                    {ht.status}
                  </label>
                  <div className="flex gap-2">
                    <select
                      value={listStatusFilter}
                      onChange={(e) =>
                        setListStatusFilter(e.target.value as HisaabStatus | 'all')
                      }
                      className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                    >
                      <option value="all">{ht.allStatus}</option>
                      <option value="draft">{ht.draft}</option>
                      <option value="final">{ht.final}</option>
                    </select>
                    {hasListFilters && (
                      <button
                        type="button"
                        onClick={() => {
                          setListSeasonFilter('all');
                          setListKisanFilter('all');
                          setListStatusFilter('all');
                        }}
                        title={ht.clearFilters}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Hisaab Records List */}
            <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
              {!loading && filteredHisaabs.length === 0 ? (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
                  <BookOpen className="h-8 w-8 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-700">{ht.emptyList}</p>
                </div>
              ) : (
                <>
                  {/* Mobile Cards */}
                  <div className="space-y-3 md:hidden">
                    {filteredHisaabs.map((row) => {
                      const k = kisanMap.get(row.kisan_id);
                      return (
                        <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex min-w-0 items-start gap-2.5">
                              <KisanAvatar
                                name={k?.name || '—'}
                                photoUrl={photoMap.get(row.kisan_id)}
                                subtitle={k?.village}
                                size="sm"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono-num font-bold text-[#166534]">
                                    {row.hisaab_no}
                                  </span>
                                  <span>·</span>
                                  <span className="font-mono-num">
                                    {formatDateIN(row.settlement_date)}
                                  </span>
                                  <span>·</span>
                                  <span
                                    className={`font-semibold ${
                                      row.status === 'final' ? 'text-[#166534]' : 'text-amber-700'
                                    }`}
                                  >
                                    {row.status === 'final' ? ht.final : ht.draft}
                                  </span>
                                </div>
                                <div className="mt-1 truncate text-base font-bold text-slate-900">
                                  {k?.name || '—'}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {row.season_year} ·{' '}
                                  {row.crop_filter === 'all'
                                    ? ht.allCrops
                                    : t.crops[row.crop_filter]}
                                </div>
                              </div>
                            </div>
                            <div className="text-right">
                              <div className="font-mono-num text-base font-bold text-[#166534]">
                                {formatINR(row.remaining_payable)}
                              </div>
                              <div className="text-[11px] text-slate-500">
                                {ht.lineRemainingPayable}
                              </div>
                            </div>
                          </div>

                          <div className="font-mono-num mt-2 flex justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
                            <span>
                              {ht.totalAdjustedCard}: {formatINR(row.adjust_amount)}
                            </span>
                            <span className="text-red-700">
                              {ht.totalDueCard}: {formatINR(row.remaining_udhaar_due)}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={() => runHisaabExport(buildRowPrintPayload(row), 'share')}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl bg-[#166534] px-3 text-xs font-semibold text-white"
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              <span>{t.pdfShare.shareWhatsApp}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => runHisaabExport(buildRowPrintPayload(row), 'pdf')}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                            >
                              <Download className="h-3.5 w-3.5 text-[#166534]" />
                              <span>{t.pdfShare.downloadPdf}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openSavedHisaab(row)}
                              className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              <span>{row.status === 'final' ? t.udhaar.viewLedger : ht.tabCalculator}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => triggerPrintRow(row)}
                              className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>{ht.printBtn}</span>
                            </button>
                            {row.status === 'final' ? (
                              <button
                                type="button"
                                onClick={() => handleReopen(row)}
                                className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-xl border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-800"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>{ht.reopenBtn}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleDeleteHisaab(row)}
                                className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-red-200 bg-red-50 px-3 text-xs font-semibold text-red-700"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[920px] border-collapse text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                          <th className="py-2.5 pr-3">{ht.hisaabNo}</th>
                          <th className="py-2.5 px-3">{ht.settlementDate}</th>
                          <th className="py-2.5 px-3">{ht.kisan}</th>
                          <th className="py-2.5 px-3">{ht.season}</th>
                          <th className="py-2.5 px-3">{ht.cropFilter}</th>
                          <th className="py-2.5 px-3">{ht.status}</th>
                          <th className="py-2.5 px-3 text-right">{ht.totalAdjustedCard}</th>
                          <th className="py-2.5 px-3 text-right">{ht.totalPayableCard}</th>
                          <th className="py-2.5 px-3 text-right">{ht.totalDueCard}</th>
                          <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredHisaabs.map((row) => {
                          const k = kisanMap.get(row.kisan_id);
                          return (
                            <tr key={row.id} className="hover:bg-slate-50">
                              <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                                {row.hisaab_no}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-slate-700">
                                {formatDateIN(row.settlement_date)}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <KisanAvatar
                                    name={k?.name || '—'}
                                    photoUrl={photoMap.get(row.kisan_id)}
                                    subtitle={k?.village}
                                    size="xs"
                                    lang={lang}
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900">
                                      {k?.name || '—'}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      <span className="font-mono-num">{k?.code || ''}</span>
                                      {k?.village ? ` · ${k.village}` : ''}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="font-mono-num py-3 px-3 text-slate-700">
                                {row.season_year}
                              </td>
                              <td className="py-3 px-3 text-slate-800">
                                {row.crop_filter === 'all'
                                  ? ht.allCrops
                                  : t.crops[row.crop_filter]}
                              </td>
                              <td className="py-3 px-3">
                                <span
                                  className={`text-xs font-bold ${
                                    row.status === 'final' ? 'text-[#166534]' : 'text-amber-700'
                                  }`}
                                >
                                  {row.status === 'final' ? ht.final : ht.draft}
                                </span>
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-semibold text-amber-700">
                                {formatINR(row.adjust_amount)}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                                {formatINR(row.remaining_payable)}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-semibold text-red-700">
                                {formatINR(row.remaining_udhaar_due)}
                              </td>
                              <td className="py-3 pl-3 text-right">
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => runHisaabExport(buildRowPrintPayload(row), 'share')}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                                    title={t.pdfShare.shareWhatsApp}
                                  >
                                    <MessageCircle className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => runHisaabExport(buildRowPrintPayload(row), 'pdf')}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-[#166534] hover:bg-slate-100"
                                    title={t.pdfShare.downloadPdf}
                                  >
                                    <Download className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openSavedHisaab(row)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                    title={ht.tabCalculator}
                                  >
                                    <Edit3 className="h-4 w-4" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => triggerPrintRow(row)}
                                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                    title={ht.printBtn}
                                  >
                                    <Printer className="h-4 w-4" />
                                  </button>
                                  {row.status === 'final' && row.remaining_payable > 0.009 && (
                                    <button
                                      type="button"
                                      onClick={onNavigateToPayment}
                                      className="flex h-9 items-center gap-1 rounded-lg bg-[#166534] px-2.5 text-xs font-semibold text-white hover:bg-[#14532d]"
                                    >
                                      <Banknote className="h-3.5 w-3.5" />
                                      <span>{ht.payNowBtn}</span>
                                    </button>
                                  )}
                                  {row.status === 'final' ? (
                                    <button
                                      type="button"
                                      onClick={() => handleReopen(row)}
                                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-amber-200 text-amber-700 hover:bg-amber-50"
                                      title={ht.reopenBtn}
                                    >
                                      <RotateCcw className="h-4 w-4" />
                                    </button>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteHisaab(row)}
                                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                      title={t.kisan.deleteLabel}
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  )}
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
        )}
      </div>

      {/* CLEAN A4 PRINT LAYOUT */}
      {printData && (
        <div
          id="hisaab-print-sheet"
          className="print-sheet hidden bg-white text-slate-900 print:block"
        >
          {/* Firm Header */}
          <div className="flex items-start justify-between border-b-2 border-[#166534] pb-3">
            <div className="flex items-center gap-3">
              {activeFirm.logo_url && (
                <img
                  src={activeFirm.logo_url}
                  alt={activeFirm.name}
                  className="h-14 w-14 rounded-lg object-contain border border-slate-200"
                />
              )}
              <div>
                <h1 className="text-xl font-bold text-[#166534]">{activeFirm.name}</h1>
                {activeFirm.address && (
                  <p className="text-xs text-slate-700">{activeFirm.address}</p>
                )}
                <p className="text-xs text-slate-600">
                  {activeFirm.mobile ? `${ht.mobile}: ${activeFirm.mobile}` : ''}
                  {activeFirm.mobile && activeFirm.license_no ? ' · ' : ''}
                  {activeFirm.license_no
                    ? `${t.firmLicense}: ${activeFirm.license_no}`
                    : ''}
                </p>
              </div>
            </div>

            <div className="text-right text-xs">
              <div className="text-sm font-bold text-slate-900">{ht.printTitle}</div>
              <div className="font-mono-num mt-1 font-bold text-[#166534]">
                {ht.hisaabNo}: {printData.hisaabNo} ({printData.status === 'final' ? ht.final : ht.draft})
              </div>
              <div className="font-mono-num text-slate-700">
                {ht.settlementDate}: {formatDateIN(printData.settlementDate)}
              </div>
              <div className="text-slate-700">
                {ht.season}: {printData.seasonYear} ·{' '}
                {printData.cropFilter === 'all'
                  ? ht.allCrops
                  : t.crops[printData.cropFilter]}
              </div>
            </div>
          </div>

          {/* Kisan Details */}
          <div className="mt-3 flex items-center gap-3 rounded-lg border border-slate-300 bg-slate-50 p-3 text-xs">
            {settings?.show_kisan_photo_on_slips &&
              printData.kisan &&
              photoMap.get(printData.kisan.id) && (
                <img
                  src={photoMap.get(printData.kisan.id)}
                  alt={printData.kisan.name}
                  className="h-12 w-12 shrink-0 rounded-full border border-slate-300 object-cover"
                />
              )}
            <div className="min-w-0 flex-1">
              <div className="mb-1 font-bold text-slate-800">{ht.kisanDetails}</div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div>
                  <span className="text-slate-500">{ht.kisan}: </span>
                  <span className="font-bold">
                    {printData.kisan ? `${printData.kisan.code} · ${printData.kisan.name}` : '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-500">{ht.fatherName}: </span>
                  <span>{printData.kisan?.father_name || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">{ht.village}: </span>
                  <span>{printData.kisan?.village || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">{ht.mobile}: </span>
                  <span className="font-mono-num">{printData.kisan?.mobile || '—'}</span>
                </div>
                <div>
                  <span className="text-slate-500">{t.kisan.aadhaarLabelShort}: </span>
                  <span className="font-mono-num">
                    {formatMaskedAadhaar(printData.kisan?.aadhaar_no) || '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Boli / J-Form Rows */}
          <div className="mt-4">
            <div className="mb-1.5 text-xs font-bold text-slate-800">{ht.boliRowsTitle}</div>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <thead>
                <tr className="bg-slate-100">
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{ht.jformNo}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{ht.date}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{ht.partyCol}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{ht.crop}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-left">{ht.agency}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">{ht.qtl}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">{ht.rate}</th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {ht.grossAmount}
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {ht.commission}
                  </th>
                  <th className="border border-slate-300 px-2 py-1.5 text-right">
                    {ht.paidAmount}
                  </th>
                </tr>
              </thead>
              <tbody>
                {printData.boliRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="border border-slate-300 px-2 py-2 text-center text-slate-500"
                    >
                      {ht.noBoliRows}
                    </td>
                  </tr>
                ) : (
                  printData.boliRows.map((r, idx) => {
                    const pr = printPartyBreakdown[idx];
                    return (
                      <tr key={r.boli_id}>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 font-semibold">
                          {r.jform_no}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1">
                          {formatDateIN(r.date)}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {pr.partyName} ({pr.relationLabel})
                        </td>
                        <td className="border border-slate-300 px-2 py-1">
                          {t.crops[r.crop_code]}
                        </td>
                        <td className="border border-slate-300 px-2 py-1">{r.buyer_name}</td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {r.weight_qtl.toFixed(2)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {formatINR(r.rate_per_qtl)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {formatINR(r.total_amount)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {formatINR(r.commission_amount)}
                        </td>
                        <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                          {formatINR(r.paid_amount)}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {/* Party-wise Breakdown (Print / PDF) */}
          {printPartyBreakdown.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-slate-800">
                {ht.partyBreakdownTitle}
              </div>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2 py-1 text-left">{ht.partyCol}</th>
                    <th className="border border-slate-300 px-2 py-1 text-left">
                      {ht.relationCol}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-left">{ht.jformNo}</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">{ht.qtl}</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {ht.netAmount}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {ht.paidAmount}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {ht.balanceCol}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {printPartyBreakdown.map((pr) => (
                    <tr key={`pp_${pr.boliId}`}>
                      <td className="border border-slate-300 px-2 py-1 font-semibold">
                        {pr.partyName}
                      </td>
                      <td className="border border-slate-300 px-2 py-1">{pr.relationLabel}</td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 font-semibold">
                        {pr.jformNo}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {pr.qtl.toFixed(2)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {formatINR(pr.netAmount)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {formatINR(pr.paidAmount)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-semibold">
                        {formatINR(pr.balance)}
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-50 font-bold">
                    <td colSpan={3} className="border border-slate-300 px-2 py-1">
                      {t.reports.totalsRow}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {printPartyTotals.qtl.toFixed(2)}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {formatINR(printPartyTotals.netAmount)}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {formatINR(printPartyTotals.paidAmount)}
                    </td>
                    <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                      {formatINR(printPartyTotals.balance)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          )}

          {/* Settlement Lines */}
          <div className="mt-4">
            <div className="mb-1.5 text-xs font-bold text-slate-800">{ht.calcTitle}</div>
            <table className="w-full border-collapse border border-slate-300 text-xs">
              <tbody>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">{ht.lineGrossSale}</td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right font-semibold">
                    {formatINR(printData.grossSale)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineMinusCommission}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    - {formatINR(printData.commissionTotal)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineLabourDeduction}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    - {formatINR(printData.labourDeduction)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineOtherDeductions}
                    {printData.deductions.length > 0 && (
                      <div className="mt-1 space-y-0.5 pl-3 text-[11px] text-slate-600">
                        {printData.deductions.map((d) => (
                          <div key={d.id}>
                            • {d.label}: {formatINR(d.amount)}
                          </div>
                        ))}
                      </div>
                    )}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    - {formatINR(printData.otherDeductionsTotal)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineMinusPayments}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    - {formatINR(printData.paymentsMade)}
                  </td>
                </tr>
                <tr className="bg-slate-50 font-bold">
                  <td className="border border-slate-300 px-2.5 py-1.5">{ht.lineAvailable}</td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    {formatINR(printData.amountAvailable)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineUdhaarPrincipal}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    {formatINR(printData.udhaarPrincipalDue)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineUdhaarInterest}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    {formatINR(printData.udhaarInterestDue)}
                  </td>
                </tr>
                <tr className="font-semibold">
                  <td className="border border-slate-300 px-2.5 py-1.5">
                    {ht.lineUdhaarTotalDue}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right">
                    {formatINR(printData.udhaarTotalDue)}
                  </td>
                </tr>
                <tr>
                  <td className="border border-slate-300 px-2.5 py-1.5 font-semibold">
                    {ht.lineAdjusted}
                    {printData.wapsiReceiptNo ? ` (${printData.wapsiReceiptNo})` : ''}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-1.5 text-right font-bold">
                    {formatINR(printData.adjustAmount)}
                  </td>
                </tr>
                <tr className="bg-emerald-50 font-bold text-[#166534]">
                  <td className="border border-slate-300 px-2.5 py-2">
                    {ht.lineRemainingPayable}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-2 text-right text-sm">
                    {formatINR(printData.remainingPayable)}
                  </td>
                </tr>
                <tr className="font-bold">
                  <td className="border border-slate-300 px-2.5 py-2">
                    {ht.lineRemainingUdhaarDue}
                  </td>
                  <td className="font-mono-num border border-slate-300 px-2.5 py-2 text-right text-sm">
                    {formatINR(printData.remainingUdhaarDue)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Interest Breakdown Segments */}
          {printData.interestSegments.length > 0 && (
            <div className="mt-4">
              <div className="mb-1.5 text-xs font-bold text-slate-800">
                {ht.interestBreakdownTitle}
              </div>
              <table className="w-full border-collapse border border-slate-300 text-xs">
                <thead>
                  <tr className="bg-slate-100">
                    <th className="border border-slate-300 px-2 py-1 text-left">
                      {t.udhaar.from}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-left">
                      {t.udhaar.to}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {t.udhaar.principal}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">% / mo</th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {t.udhaar.months}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {t.udhaar.days}
                    </th>
                    <th className="border border-slate-300 px-2 py-1 text-right">
                      {t.udhaar.interest}
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {printData.interestSegments.map((seg, idx) => (
                    <tr key={`${seg.fromDate}_p_${idx}`}>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">
                        {formatDateIN(seg.fromDate)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1">
                        {formatDateIN(seg.toDate)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {formatINR(seg.principal)}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {seg.ratePerMonthPct.toFixed(2)}%
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {seg.months}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right">
                        {seg.days}
                      </td>
                      <td className="font-mono-num border border-slate-300 px-2 py-1 text-right font-semibold">
                        {formatINR(seg.interest)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {printData.remarks && (
            <div className="mt-3 text-xs text-slate-700">
              <span className="font-semibold">{ht.remarks}: </span>
              <span>{printData.remarks}</span>
            </div>
          )}

          {/* Signatures */}
          <div className="mt-10 flex items-end justify-between px-4 text-xs font-semibold text-slate-700">
            <div className="w-44 border-t border-slate-400 pt-1.5 text-center">
              {ht.arhtiyaSign}
            </div>
            <div className="w-44 border-t border-slate-400 pt-1.5 text-center">
              {ht.kisanSign}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
