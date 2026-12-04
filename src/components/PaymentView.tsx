import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Banknote,
  Download,
  Edit3,
  MessageCircle,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {formatMaskedAadhaar} from '../lib/aadhaar';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {formatBankAndBranch} from '../lib/ifsc';
import {
  formatPartyLabel,
  getMainKisans,
  isLinkedParty,
  resolveMainKisanId,
  resolvePartyAndMain,
} from '../lib/linkedParties';
import {makePdf} from '../lib/pdf';
import {downloadPdfBlob, sharePdf} from '../lib/share';
import {buildPaymentSlipHtml} from '../lib/slipHtml';
import {buildDocMessage} from '../lib/templates';
import {KisanAvatar} from './KisanAvatar';
import {KisanTypeAheadSelect} from './KisanTypeAheadSelect';
import type {
  Aamad,
  Boli,
  BoliPaymentStatus,
  Buyer,
  CropCode,
  Firm,
  FirmSettings,
  JForm,
  Kisan,
  KisanPayment,
  KisanPaymentMode,
  Lang,
} from '../types/mandi';

interface PaymentViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings?: FirmSettings | null;
}

type PaymentTab = 'pending' | 'history';

const PAYMENT_MODES: KisanPaymentMode[] = [
  'portal',
  'bank_transfer',
  'cash',
  'upi',
  'cheque',
];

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

function deriveStatus(netForKisan: number, paid: number): BoliPaymentStatus {
  if (paid <= 0.009) return 'unpaid';
  if (netForKisan > 0 && paid + 0.01 < netForKisan) return 'partly_paid';
  return 'paid';
}

export const PaymentView: React.FC<PaymentViewProps> = ({lang, activeFirm, settings}) => {
  const t = TEXT[lang];
  const pt = t.payment;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const handlePaymentSlipPdf = async (row: KisanPayment, jformLabel: string, mode: 'download' | 'share') => {
    const linkedBoli = boliMap.get(row.boli_id);
    const jf = jformByBoliMap.get(row.boli_id);
    const {mainKisan, partyKisan} = resolvePartyAndMain(
      kisanMap,
      row.kisan_id,
      row.payee_kisan_id || jf?.party_kisan_id || linkedBoli?.party_kisan_id
    );
    const html = buildPaymentSlipHtml(
      lang,
      activeFirm,
      row,
      partyKisan,
      jformLabel,
      linkedBoli?.crop_code,
      mainKisan,
      settings?.show_kisan_photo_on_slips
        ? photoMap.get(partyKisan?.id || '') || photoMap.get(mainKisan?.id || '')
        : undefined
    );
    const filename = `payment_${jformLabel || row.date}.pdf`;
    const blob = await makePdf(html, filename, {
      firm: activeFirm,
      dateLabel: formatDateIN(row.date),
      cropLabel: linkedBoli?.crop_code ? t.crops[linkedBoli.crop_code] : undefined,
    });
    if (mode === 'download') {
      downloadPdfBlob(blob, filename);
    } else {
      const msg = buildDocMessage(settings, 'payment', {
        kisan: partyKisan?.name || mainKisan?.name || '—',
        aadhaar: formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no),
        firm: activeFirm.name,
        amount: formatINR(row.amount),
        date: formatDateIN(row.date),
        due: '—',
        slipno: jformLabel || '—',
      });
      await sharePdf(blob, filename, msg, partyKisan?.mobile || mainKisan?.mobile);
    }
  };

  const [activeTab, setActiveTab] = useState<PaymentTab>('pending');
  const [loading, setLoading] = useState(true);

  const [payments, setPayments] = useState<KisanPayment[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jforms, setJforms] = useState<JForm[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cropFilter, setCropFilter] = useState<CropCode | 'all'>('all');
  const [kisanFilter, setKisanFilter] = useState('all');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<BoliPaymentStatus | 'all'>('all');

  // Payment Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<KisanPayment | null>(null);
  const [payDate, setPayDate] = useState(todayISO);
  const [payKisanId, setPayKisanId] = useState('');
  const [boliSearch, setBoliSearch] = useState('');
  const [payBoliId, setPayBoliId] = useState('');
  const [payMode, setPayMode] = useState<KisanPaymentMode>('bank_transfer');
  const [payAmount, setPayAmount] = useState('');
  const [payRef, setPayRef] = useState('');
  const [payRemarks, setPayRemarks] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [payRows, boliRows, jformRows, kisanRows, buyerRows, aamadRows, pMap] =
        await Promise.all([
          db.list<KisanPayment>('kisan_payments', activeFirm.id),
          db.list<Boli>('boli', activeFirm.id),
          db.list<JForm>('jforms', activeFirm.id),
          db.list<Kisan>('kisan', activeFirm.id),
          db.list<Buyer>('buyers', activeFirm.id),
          db.list<Aamad>('aamad', activeFirm.id),
          db.getPhotoMap(activeFirm.id),
        ]);

      setPayments(
        [...payRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setBoliList(
        [...boliRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setJforms(jformRows);
      setKisans(kisanRows);
      setBuyers(buyerRows);
      setAamadList(aamadRows);
      setPhotoMap(pMap);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const mainKisans = useMemo(() => getMainKisans(kisans), [kisans]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);
  const aamadMap = useMemo(() => new Map(aamadList.map((a) => [a.id, a])), [aamadList]);
  const boliMap = useMemo(() => new Map(boliList.map((b) => [b.id, b])), [boliList]);
  const jformByBoliMap = useMemo(
    () => new Map(jforms.map((jf) => [jf.boli_id, jf])),
    [jforms]
  );

  const effectiveCropFilter = isSingleCrop ? crop : cropFilter;
  const scopedBolis = useMemo(
    () => (isSingleCrop ? boliList.filter((b) => b.crop_code === crop) : boliList),
    [boliList, crop, isSingleCrop]
  );
  const scopedPayments = useMemo(
    () =>
      isSingleCrop
        ? payments.filter((p) => boliMap.get(p.boli_id)?.crop_code === crop)
        : payments,
    [payments, boliMap, crop, isSingleCrop]
  );

  // Sync boli payment_status in IndexedDB after save or soft-delete
  const syncBoliStatuses = useCallback(
    async (affectedBoliIds: string[]) => {
      const uniqueIds = Array.from(new Set(affectedBoliIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;

      const [latestPayments, latestBolis] = await Promise.all([
        db.list<KisanPayment>('kisan_payments', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
      ]);

      for (const bid of uniqueIds) {
        const boli = latestBolis.find((b) => b.id === bid);
        if (!boli) continue;

        const paidSum = round2(
          latestPayments
            .filter((p) => p.boli_id === bid)
            .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
        );
        const nextStatus = deriveStatus(Number(boli.net_for_kisan) || 0, paidSum);

        if (boli.payment_status !== nextStatus) {
          await db.save<Boli>('boli', {
            id: boli.id,
            firm_id: activeFirm.id,
            payment_status: nextStatus,
          });
        }
      }
    },
    [activeFirm.id]
  );

  // Helper: paid & balance per Boli (optionally excluding current edited payment)
  const getBoliFinancials = useCallback(
    (boli: Boli, excludePaymentId?: string) => {
      const paid = round2(
        payments
          .filter((p) => p.boli_id === boli.id && p.id !== excludePaymentId)
          .reduce((sum, p) => sum + (Number(p.amount) || 0), 0)
      );
      const net = round2(Number(boli.net_for_kisan) || 0);
      const balance = Math.max(0, round2(net - paid));
      const status = deriveStatus(net, paid);
      return {net, paid, balance, status};
    },
    [payments]
  );

  // Today's payments card totals by mode
  const todayStats = useMemo(() => {
    const byMode: Record<KisanPaymentMode, number> = {
      portal: 0,
      bank_transfer: 0,
      cash: 0,
      upi: 0,
      cheque: 0,
    };
    let total = 0;
    for (const p of scopedPayments) {
      if (p.date === todayISO) {
        const amt = Number(p.amount) || 0;
        total += amt;
        if (byMode[p.mode] !== undefined) {
          byMode[p.mode] += amt;
        }
      }
    }
    return {
      total: round2(total),
      byMode: {
        cash: round2(byMode.cash),
        upi: round2(byMode.upi),
        bank_transfer: round2(byMode.bank_transfer),
        portal: round2(byMode.portal),
        cheque: round2(byMode.cheque),
      },
    };
  }, [scopedPayments, todayISO]);

  // All enriched Boli rows + filtered rows for Pending view
  const enrichedBolis = useMemo(() => {
    return scopedBolis.map((boli) => {
      const fin = getBoliFinancials(boli);
      const jf = jformByBoliMap.get(boli.id);
      const {mainKisan, partyKisan} = resolvePartyAndMain(
        kisanMap,
        boli.kisan_id,
        jf?.party_kisan_id || boli.party_kisan_id
      );
      const buyer = buyerMap.get(boli.buyer_id);
      const slip = aamadMap.get(boli.aamad_id);
      return {
        boli,
        jf,
        kisan: mainKisan,
        mainKisan,
        partyKisan,
        mainKisanId: mainKisan?.id || resolveMainKisanId(boli.party_kisan_id || boli.kisan_id, kisanMap),
        buyer,
        slip,
        ...fin,
      };
    });
  }, [scopedBolis, getBoliFinancials, jformByBoliMap, kisanMap, buyerMap, aamadMap]);

  const totalPendingAll = useMemo(() => {
    return round2(enrichedBolis.reduce((sum, row) => sum + row.balance, 0));
  }, [enrichedBolis]);

  const filteredBoliRows = useMemo(() => {
    return enrichedBolis.filter(({boli, mainKisanId, status}) => {
      if (fromDate && boli.date < fromDate) return false;
      if (toDate && boli.date > toDate) return false;
      if (effectiveCropFilter !== 'all' && boli.crop_code !== effectiveCropFilter) return false;
      if (kisanFilter !== 'all' && mainKisanId !== kisanFilter && boli.kisan_id !== kisanFilter)
        return false;
      if (agencyFilter !== 'all' && boli.buyer_id !== agencyFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });
  }, [
    enrichedBolis,
    fromDate,
    toDate,
    effectiveCropFilter,
    kisanFilter,
    agencyFilter,
    statusFilter,
  ]);

  const filteredPendingTotal = useMemo(() => {
    return round2(filteredBoliRows.reduce((sum, row) => sum + row.balance, 0));
  }, [filteredBoliRows]);

  // Kisan-wise aggregated balance rolled up strictly under Main Kisan
  const kisanWisePending = useMemo(() => {
    const map = new Map<
      string,
      {
        kisanId: string;
        kisan?: Kisan;
        net: number;
        paid: number;
        balance: number;
        count: number;
        linkedCount: number;
        firstPendingBoliId: string;
        partyIds: Set<string>;
      }
    >();

    for (const row of filteredBoliRows) {
      const mId = row.mainKisanId;
      const cur = map.get(mId) || {
        kisanId: mId,
        kisan: row.mainKisan,
        net: 0,
        paid: 0,
        balance: 0,
        count: 0,
        linkedCount: 0,
        firstPendingBoliId: '',
        partyIds: new Set<string>(),
      };
      cur.net = round2(cur.net + row.net);
      cur.paid = round2(cur.paid + row.paid);
      cur.balance = round2(cur.balance + row.balance);
      cur.count += 1;
      if (row.partyKisan) {
        cur.partyIds.add(row.partyKisan.id);
        if (isLinkedParty(row.partyKisan)) cur.linkedCount += 1;
      }
      if (!cur.firstPendingBoliId && row.balance > 0.009) {
        cur.firstPendingBoliId = row.boli.id;
      }
      map.set(mId, cur);
    }

    return Array.from(map.values()).sort((a, b) => b.balance - a.balance);
  }, [filteredBoliRows]);

  // Filtered payment history
  const filteredPayments = useMemo(() => {
    return scopedPayments.filter((p) => {
      if (fromDate && p.date < fromDate) return false;
      if (toDate && p.date > toDate) return false;
      const linkedBoli = boliMap.get(p.boli_id);
      const effMain = resolveMainKisanId(
        p.payee_kisan_id || linkedBoli?.party_kisan_id || p.kisan_id,
        kisanMap
      );
      if (kisanFilter !== 'all' && effMain !== kisanFilter && p.kisan_id !== kisanFilter)
        return false;
      if (effectiveCropFilter !== 'all' && linkedBoli?.crop_code !== effectiveCropFilter)
        return false;
      if (agencyFilter !== 'all' && linkedBoli?.buyer_id !== agencyFilter) return false;
      return true;
    });
  }, [
    scopedPayments,
    fromDate,
    toDate,
    kisanFilter,
    effectiveCropFilter,
    agencyFilter,
    boliMap,
    kisanMap,
  ]);

  const hasFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    (!isSingleCrop && cropFilter !== 'all') ||
    kisanFilter !== 'all' ||
    agencyFilter !== 'all' ||
    statusFilter !== 'all';

  // Form helpers: selectable Bolis for selected main kisan & search query
  const formBolis = useMemo(() => {
    const q = boliSearch.trim().toLowerCase();
    return scopedBolis
      .map((boli) => {
        const fin = getBoliFinancials(boli, editing?.id);
        const jf = jformByBoliMap.get(boli.id);
        const slip = aamadMap.get(boli.aamad_id);
        const buyer = buyerMap.get(boli.buyer_id);
        const {mainKisan, partyKisan} = resolvePartyAndMain(
          kisanMap,
          boli.kisan_id,
          jf?.party_kisan_id || boli.party_kisan_id
        );
        const mainKisanId =
          mainKisan?.id || resolveMainKisanId(boli.party_kisan_id || boli.kisan_id, kisanMap);
        return {boli, jf, slip, buyer, mainKisan, partyKisan, mainKisanId, ...fin};
      })
      .filter(({boli, jf, slip, buyer, partyKisan, mainKisanId, balance}) => {
        if (payKisanId && mainKisanId !== payKisanId && boli.kisan_id !== payKisanId) return false;
        const isEditedBoli = editing?.boli_id === boli.id;
        if (!isEditedBoli && balance <= 0.009 && Number(boli.net_for_kisan) > 0) {
          return false;
        }
        if (!q) return true;
        return (
          (jf?.jform_no.toLowerCase().includes(q) ?? false) ||
          (slip?.slip_no.toLowerCase().includes(q) ?? false) ||
          (buyer?.name.toLowerCase().includes(q) ?? false) ||
          (partyKisan?.name.toLowerCase().includes(q) ?? false) ||
          t.crops[boli.crop_code].toLowerCase().includes(q) ||
          boli.date.includes(q)
        );
      });
  }, [
    scopedBolis,
    boliSearch,
    payKisanId,
    editing,
    getBoliFinancials,
    jformByBoliMap,
    aamadMap,
    buyerMap,
    kisanMap,
    t.crops,
  ]);

  const kisansWithBolis = useMemo(() => {
    const ids = new Set(
      scopedBolis.map((b) => resolveMainKisanId(b.party_kisan_id || b.kisan_id, kisanMap))
    );
    const list = mainKisans.filter((k) => ids.has(k.id));
    return list.length > 0 ? list : mainKisans;
  }, [scopedBolis, mainKisans, kisanMap]);

  const openAddPayment = (preKisanId?: string, preBoliId?: string) => {
    setError(null);
    setEditing(null);
    setPayDate(todayISO);
    setBoliSearch('');
    setPayMode('bank_transfer');
    setPayRef('');
    setPayRemarks('');

    let chosenBoli = preBoliId ? boliMap.get(preBoliId) : undefined;
    let chosenKisanId = preKisanId
      ? resolveMainKisanId(preKisanId, kisanMap)
      : chosenBoli
        ? resolveMainKisanId(chosenBoli.party_kisan_id || chosenBoli.kisan_id, kisanMap)
        : '';

    if (!chosenBoli) {
      const candidate = scopedBolis.find((b) => {
        const effMain = resolveMainKisanId(b.party_kisan_id || b.kisan_id, kisanMap);
        if (chosenKisanId && effMain !== chosenKisanId && b.kisan_id !== chosenKisanId)
          return false;
        const fin = getBoliFinancials(b);
        return fin.balance > 0.009 || Number(b.net_for_kisan) === 0;
      });
      chosenBoli = candidate;
      if (!chosenKisanId && candidate) {
        chosenKisanId = resolveMainKisanId(
          candidate.party_kisan_id || candidate.kisan_id,
          kisanMap
        );
      }
    }
    if (!chosenKisanId) {
      chosenKisanId = kisansWithBolis[0]?.id || '';
    }

    setPayKisanId(chosenKisanId);
    setPayBoliId(chosenBoli?.id || '');
    if (chosenBoli) {
      const fin = getBoliFinancials(chosenBoli);
      setPayAmount(fin.balance > 0 ? String(fin.balance) : '');
    } else {
      setPayAmount('');
    }
    setModalOpen(true);
  };

  const openEditPayment = (row: KisanPayment) => {
    setError(null);
    setEditing(row);
    setPayDate(row.date);
    const linkedBoli = boliMap.get(row.boli_id);
    const effMain = resolveMainKisanId(
      row.payee_kisan_id || linkedBoli?.party_kisan_id || row.kisan_id,
      kisanMap
    );
    setPayKisanId(effMain);
    setBoliSearch('');
    setPayBoliId(row.boli_id);
    setPayMode(row.mode);
    setPayAmount(String(row.amount));
    setPayRef(row.reference_no || '');
    setPayRemarks(row.remarks || '');
    setModalOpen(true);
  };

  const handleKisanChangeInModal = (nextKisanId: string) => {
    setPayKisanId(nextKisanId);
    const match = scopedBolis.find((b) => {
      const effMain = resolveMainKisanId(b.party_kisan_id || b.kisan_id, kisanMap);
      if (effMain !== nextKisanId && b.kisan_id !== nextKisanId) return false;
      const fin = getBoliFinancials(b, editing?.id);
      return fin.balance > 0.009 || editing?.boli_id === b.id;
    });
    if (match) {
      setPayBoliId(match.id);
      const fin = getBoliFinancials(match, editing?.id);
      setPayAmount(fin.balance > 0 ? String(fin.balance) : '');
    } else {
      setPayBoliId('');
      setPayAmount('');
    }
  };

  const handleBoliChangeInModal = (nextBoliId: string) => {
    setPayBoliId(nextBoliId);
    const boli = boliMap.get(nextBoliId);
    if (boli) {
      setPayKisanId(resolveMainKisanId(boli.party_kisan_id || boli.kisan_id, kisanMap));
      const fin = getBoliFinancials(boli, editing?.id);
      setPayAmount(fin.balance > 0 ? String(fin.balance) : '');
    }
  };

  const selectedModalBoli = payBoliId ? boliMap.get(payBoliId) : undefined;
  const selectedModalJform = selectedModalBoli ? jformByBoliMap.get(selectedModalBoli.id) : undefined;
  const selectedModalParties = useMemo(() => {
    if (!selectedModalBoli) return {mainKisan: undefined, partyKisan: undefined};
    return resolvePartyAndMain(
      kisanMap,
      selectedModalBoli.kisan_id,
      selectedModalJform?.party_kisan_id || selectedModalBoli.party_kisan_id
    );
  }, [kisanMap, selectedModalBoli, selectedModalJform]);
  const selectedModalFin = selectedModalBoli
    ? getBoliFinancials(selectedModalBoli, editing?.id)
    : {net: 0, paid: 0, balance: 0, status: 'unpaid' as BoliPaymentStatus};

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModalBoli) {
      setError(pt.noBoliWarning);
      return;
    }

    const amt = round2(Math.max(0, Number(payAmount) || 0));
    if (amt <= 0) {
      setError(
        lang === 'pa' ? 'ਰਕਮ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter payment amount greater than 0.'
      );
      return;
    }

    if (selectedModalFin.net > 0 && amt > selectedModalFin.balance + 0.01) {
      setError(
        lang === 'pa'
          ? `ਰਕਮ ਬਕਾਇਆ (${formatINR(selectedModalFin.balance)}) ਤੋਂ ਵੱਧ ਨਹੀਂ ਹੋ ਸਕਦੀ।`
          : `Amount cannot exceed remaining balance (${formatINR(selectedModalFin.balance)}).`
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const prevBoliId = editing?.boli_id;
      const mainId = selectedModalParties.mainKisan?.id || selectedModalBoli.kisan_id;
      const payeeId = selectedModalParties.partyKisan?.id || mainId;
      await db.save<KisanPayment>('kisan_payments', {
        id: editing?.id,
        firm_id: activeFirm.id,
        date: payDate || todayISO,
        kisan_id: mainId,
        payee_kisan_id: payeeId,
        boli_id: selectedModalBoli.id,
        jform_id: selectedModalJform?.id || '',
        jform_no: selectedModalJform?.jform_no || '',
        mode: payMode,
        amount: amt,
        reference_no: payRef.trim(),
        remarks: payRemarks.trim(),
      });

      await syncBoliStatuses([prevBoliId || '', selectedModalBoli.id]);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save payment');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePayment = async (row: KisanPayment) => {
    await db.remove('kisan_payments', row.id);
    await syncBoliStatuses([row.boli_id]);
    await loadData();
  };

  const renderStatusLabel = (st: BoliPaymentStatus) => {
    if (st === 'paid') return pt.paid;
    if (st === 'partly_paid') return pt.partlyPaid;
    return pt.unpaid;
  };

  const renderStatusColor = (st: BoliPaymentStatus) => {
    if (st === 'paid') return 'text-[#166534]';
    if (st === 'partly_paid') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{pt.title}</h1>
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
          onClick={() => openAddPayment()}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>{pt.add}</span>
        </button>
      </div>

      {/* Top Summary Cards: Total Pending + Today's Payments by Mode */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {/* Total Pending Card */}
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#166534]">{pt.totalPendingCard}</span>
            <Wallet className="h-4 w-4 text-[#166534]" />
          </div>
          <div className="font-mono-num mt-2 text-3xl font-bold text-slate-900">
            {formatINR(hasFilters ? filteredPendingTotal : totalPendingAll)}
          </div>
          {hasFilters && (
            <div className="mt-1 text-xs text-slate-600">
              {lang === 'pa' ? 'ਕੁੱਲ ਫਰਮ ਬਕਾਇਆ' : 'Firm Total'}:{' '}
              <span className="font-mono-num font-semibold">{formatINR(totalPendingAll)}</span>
            </div>
          )}
        </div>

        {/* Today's Payments Card (with mode totals: cash / UPI / bank / portal) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Banknote className="h-4 w-4 text-[#166534]" />
              <span className="text-xs font-semibold text-slate-600">{pt.todayPaymentsCard}</span>
            </div>
            <div className="font-mono-num text-xl font-bold text-[#166534]">
              {formatINR(todayStats.total)}
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{pt.modes.cash}</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-slate-900">
                {formatINR(todayStats.byMode.cash)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{pt.modes.upi}</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-slate-900">
                {formatINR(todayStats.byMode.upi)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">
                {pt.modes.bank_transfer}
              </div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-slate-900">
                {formatINR(todayStats.byMode.bank_transfer)}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{pt.modes.portal}</div>
              <div className="font-mono-num mt-0.5 text-sm font-bold text-slate-900">
                {formatINR(todayStats.byMode.portal)}
              </div>
            </div>
          </div>

          {todayStats.byMode.cheque > 0 && (
            <div className="mt-2 text-right text-xs text-slate-600">
              {pt.modes.cheque}:{' '}
              <span className="font-mono-num font-bold">{formatINR(todayStats.byMode.cheque)}</span>
            </div>
          )}
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-2 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
        {(
          [
            {key: 'pending', label: pt.tabPending},
            {key: 'history', label: pt.tabHistory},
          ] as Array<{key: PaymentTab; label: string}>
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

      {/* Filters (Date range, Crop, Kisan, Agency, Status) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              {t.boli.fromDate}
            </label>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              {t.boli.toDate}
            </label>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              {t.boli.crop}
            </label>
            <select
              disabled={isSingleCrop}
              value={effectiveCropFilter}
              onChange={(e) => setCropFilter(e.target.value as CropCode | 'all')}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
            >
              <option value="all">{t.boli.allCrops}</option>
              {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                <option key={c} value={c}>
                  {t.crops[c]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{pt.kisan}</label>
            <select
              value={kisanFilter}
              onChange={(e) => setKisanFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
            >
              <option value="all">{t.boli.allKisans}</option>
              {mainKisans.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.code} · {k.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">
              {t.boli.buyer}
            </label>
            <select
              value={agencyFilter}
              onChange={(e) => setAgencyFilter(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
            >
              <option value="all">{pt.allAgencies}</option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-500">{pt.status}</label>
            <div className="flex gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as BoliPaymentStatus | 'all')}
                className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
              >
                <option value="all">{pt.allStatus}</option>
                <option value="unpaid">{pt.unpaid}</option>
                <option value="partly_paid">{pt.partlyPaid}</option>
                <option value="paid">{pt.paid}</option>
              </select>
              {hasFilters && (
                <button
                  type="button"
                  onClick={() => {
                    setFromDate('');
                    setToDate('');
                    setCropFilter('all');
                    setKisanFilter('all');
                    setAgencyFilter('all');
                    setStatusFilter('all');
                  }}
                  title={t.boli.clearFilters}
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* TAB 1: PENDING PAYMENT LIST (Kisan-wise & J-Form-wise) */}
      {activeTab === 'pending' && (
        <div className="space-y-5">
          {!loading && filteredBoliRows.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <Banknote className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{pt.emptyPending}</p>
            </div>
          ) : (
            <>
              {/* Kisan-wise Balance */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">{pt.kisanWisePending}</h2>

                {/* Mobile Kisan-wise Cards */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {kisanWisePending.map((row) => (
                    <div
                      key={row.kisanId}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2.5">
                          <KisanAvatar
                            name={row.kisan?.name || '—'}
                            photoUrl={photoMap.get(row.kisanId)}
                            subtitle={row.kisan?.village}
                            size="sm"
                            lang={lang}
                          />
                          <div className="min-w-0">
                            <div className="truncate text-sm font-bold text-slate-900">
                              {row.kisan?.name || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              <span className="font-mono-num">{row.kisan?.code || '—'}</span>
                              {row.kisan?.village ? ` · ${row.kisan.village}` : ''}
                              {formatMaskedAadhaar(row.kisan?.aadhaar_no) ? (
                                <span className="font-mono-num">
                                  {' '}
                                  · {formatMaskedAadhaar(row.kisan?.aadhaar_no)}
                                </span>
                              ) : null}
                              {row.partyIds.size > 1 && (
                                <span className="ml-1.5 text-amber-800 font-medium">
                                  · {row.partyIds.size} {t.boli.party}
                                </span>
                              )}
                            </div>
                            <div className="font-mono-num mt-1 text-xs text-slate-600">
                              {pt.netForKisan}: {formatINR(row.net)} · {pt.alreadyPaid}:{' '}
                              {formatINR(row.paid)}
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-base font-bold text-[#166534]">
                            {formatINR(row.balance)}
                          </div>
                          {row.balance > 0.009 && (
                            <button
                              type="button"
                              onClick={() =>
                                openAddPayment(row.kisanId, row.firstPendingBoliId)
                              }
                              className="mt-1.5 min-h-[34px] rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white"
                            >
                              {pt.payNow}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Kisan-wise Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{t.kisan.code}</th>
                        <th className="py-2.5 px-3">{pt.kisan}</th>
                        <th className="py-2.5 px-3">{t.kisan.village}</th>
                        <th className="py-2.5 px-3 text-right">{pt.netForKisan}</th>
                        <th className="py-2.5 px-3 text-right">{pt.alreadyPaid}</th>
                        <th className="py-2.5 px-3 text-right">{pt.balance}</th>
                        <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {kisanWisePending.map((row) => (
                        <tr key={row.kisanId} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                            {row.kisan?.code || '—'}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2">
                              <KisanAvatar
                                name={row.kisan?.name || '—'}
                                photoUrl={photoMap.get(row.kisanId)}
                                subtitle={row.kisan?.village}
                                size="xs"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">
                                  {row.kisan?.name || '—'}
                                </div>
                                {formatMaskedAadhaar(row.kisan?.aadhaar_no) && (
                                  <div className="font-mono-num text-xs text-slate-500">
                                    {formatMaskedAadhaar(row.kisan?.aadhaar_no)}
                                  </div>
                                )}
                                {row.partyIds.size > 1 && (
                                  <div className="text-xs text-amber-800">
                                    {pt.mainKisanRollup} ({row.partyIds.size})
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-slate-600">{row.kisan?.village || '—'}</td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                            {formatINR(row.net)}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                            {formatINR(row.paid)}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                            {formatINR(row.balance)}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {row.balance > 0.009 ? (
                              <button
                                type="button"
                                onClick={() =>
                                  openAddPayment(row.kisanId, row.firstPendingBoliId)
                                }
                                className="min-h-[34px] rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d]"
                              >
                                {pt.payNow}
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-[#166534]">
                                {pt.paid}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* J-Form / Boli-wise Balance */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">{pt.jformWisePending}</h2>

                {/* Mobile J-Form-wise Cards */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {filteredBoliRows.map(
                    ({boli, jf, mainKisan, partyKisan, mainKisanId, buyer, net, paid, balance, status}) => {
                      const linkedFlag = isLinkedParty(partyKisan);
                      return (
                        <div key={boli.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                          <div className="flex items-start justify-between gap-3">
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
                                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                  <span className="font-mono-num font-bold text-[#166534]">
                                    {jf?.jform_no || '—'}
                                  </span>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-mono-num">{formatDateIN(boli.date)}</span>
                                  <span aria-hidden="true">·</span>
                                  <span className={`font-semibold ${renderStatusColor(status)}`}>
                                    {renderStatusLabel(status)}
                                  </span>
                                </div>
                                <div className="mt-0.5 truncate text-sm font-bold text-slate-900">
                                  {formatPartyLabel(partyKisan, mainKisan, lang)}
                                </div>
                                <div className="text-xs text-slate-600">
                                  {t.crops[boli.crop_code]} · {buyer?.name || '—'}
                                  {linkedFlag && mainKisan ? ` · ${mainKisan.name}` : ''}
                                </div>
                                {(partyKisan?.bank_account ||
                                  partyKisan?.ifsc ||
                                  partyKisan?.bank_name ||
                                  partyKisan?.branch ||
                                  formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no)) && (
                                  <div className="mt-0.5 text-[11px] text-slate-500">
                                    {(partyKisan?.bank_account || partyKisan?.ifsc) && (
                                      <div className="font-mono-num">
                                        {t.kisan.bankAccount}: {partyKisan?.bank_account || '—'}
                                        {partyKisan?.ifsc ? ` (${partyKisan.ifsc})` : ''}
                                      </div>
                                    )}
                                    {formatBankAndBranch(partyKisan) && (
                                      <div className="text-slate-600">
                                        {formatBankAndBranch(partyKisan)}
                                      </div>
                                    )}
                                    {formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no) && (
                                      <div className="font-mono-num text-slate-500">
                                        {t.kisan.aadhaarLabelShort}:{' '}
                                        {formatMaskedAadhaar(partyKisan?.aadhaar_no || mainKisan?.aadhaar_no)}
                                      </div>
                                    )}
                                  </div>
                                )}
                              </div>
                            </div>

                            <div className="text-right shrink-0">
                              <div className="font-mono-num text-base font-bold text-[#166534]">
                                {formatINR(balance)}
                              </div>
                              <div className="text-[11px] text-slate-500">{pt.balance}</div>
                            </div>
                          </div>

                          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
                            <span className="font-mono-num">
                              {pt.netForKisan}: {formatINR(net)} · {pt.alreadyPaid}: {formatINR(paid)}
                            </span>
                            {balance > 0.009 && (
                              <button
                                type="button"
                                onClick={() => openAddPayment(mainKisanId, boli.id)}
                                className="min-h-[34px] rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white"
                              >
                                {pt.payNow}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    }
                  )}
                </div>

                {/* Desktop J-Form-wise Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{pt.jformNo}</th>
                        <th className="py-2.5 px-3">{pt.date}</th>
                        <th className="py-2.5 px-3">{pt.payeeParty}</th>
                        <th className="py-2.5 px-3">{pt.kisan}</th>
                        <th className="py-2.5 px-3">{t.boli.crop}</th>
                        <th className="py-2.5 px-3">{t.boli.buyer}</th>
                        <th className="py-2.5 px-3 text-right">{pt.netForKisan}</th>
                        <th className="py-2.5 px-3 text-right">{pt.alreadyPaid}</th>
                        <th className="py-2.5 px-3 text-right">{pt.balance}</th>
                        <th className="py-2.5 px-3">{pt.status}</th>
                        <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBoliRows.map(
                        ({boli, jf, mainKisan, partyKisan, mainKisanId, buyer, net, paid, balance, status}) => {
                          const linkedFlag = isLinkedParty(partyKisan);
                          return (
                            <tr key={boli.id} className="hover:bg-slate-50">
                              <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                                {jf?.jform_no || '—'}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-slate-700">
                                {formatDateIN(boli.date)}
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <KisanAvatar
                                    name={partyKisan?.name || mainKisan?.name || '—'}
                                    photoUrl={
                                      photoMap.get(partyKisan?.id || '') ||
                                      photoMap.get(mainKisan?.id || '')
                                    }
                                    subtitle={mainKisan?.village}
                                    size="xs"
                                    lang={lang}
                                  />
                                  <div className="min-w-0">
                                    <div className={`font-semibold ${linkedFlag ? 'text-amber-800' : 'text-slate-900'}`}>
                                      {formatPartyLabel(partyKisan, mainKisan, lang)}
                                    </div>
                                    {(partyKisan?.bank_account ||
                                      partyKisan?.ifsc ||
                                      partyKisan?.bank_name ||
                                      partyKisan?.branch ||
                                      formatMaskedAadhaar(partyKisan?.aadhaar_no)) && (
                                      <div className="text-xs text-slate-500">
                                        {(partyKisan?.bank_account || partyKisan?.ifsc) && (
                                          <div className="font-mono-num">
                                            {partyKisan?.bank_account || '—'}
                                            {partyKisan?.ifsc ? ` · ${partyKisan.ifsc}` : ''}
                                          </div>
                                        )}
                                        {formatBankAndBranch(partyKisan) && (
                                          <div className="text-[11px] text-slate-600">
                                            {formatBankAndBranch(partyKisan)}
                                          </div>
                                        )}
                                        {formatMaskedAadhaar(partyKisan?.aadhaar_no) && (
                                          <div className="font-mono-num text-[11px] text-slate-500">
                                            {formatMaskedAadhaar(partyKisan?.aadhaar_no)}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3">
                                <div className="flex items-center gap-2">
                                  <KisanAvatar
                                    name={mainKisan?.name || '—'}
                                    photoUrl={photoMap.get(mainKisan?.id || '')}
                                    subtitle={mainKisan?.village}
                                    size="xs"
                                    lang={lang}
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold text-slate-900">
                                      {mainKisan?.name || '—'}
                                    </div>
                                    <div className="text-xs text-slate-500">
                                      <span className="font-mono-num">{mainKisan?.code || '—'}</span>
                                      {mainKisan?.village ? ` · ${mainKisan.village}` : ''}
                                      {formatMaskedAadhaar(mainKisan?.aadhaar_no) ? (
                                        <span className="font-mono-num">
                                          {' '}
                                          · {formatMaskedAadhaar(mainKisan?.aadhaar_no)}
                                        </span>
                                      ) : null}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-slate-800">{t.crops[boli.crop_code]}</td>
                              <td className="py-3 px-3 text-slate-700">{buyer?.name || '—'}</td>
                              <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                                {formatINR(net)}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                                {formatINR(paid)}
                              </td>
                              <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                                {formatINR(balance)}
                              </td>
                              <td className="py-3 px-3">
                                <span className={`text-xs font-semibold ${renderStatusColor(status)}`}>
                                  {renderStatusLabel(status)}
                                </span>
                              </td>
                              <td className="py-3 pl-3 text-right">
                                {balance > 0.009 ? (
                                  <button
                                    type="button"
                                    onClick={() => openAddPayment(mainKisanId, boli.id)}
                                    className="min-h-[34px] rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d]"
                                  >
                                    {pt.payNow}
                                  </button>
                                ) : (
                                  <span className="text-xs text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        }
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: PAYMENT REGISTER (HISTORY) */}
      {activeTab === 'history' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredPayments.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <Banknote className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{pt.emptyHistory}</p>
            </div>
          ) : (
            <>
              {/* Mobile Payment History Cards */}
              <div className="space-y-3 md:hidden">
                {filteredPayments.map((row) => {
                  const linkedBoli = boliMap.get(row.boli_id);
                  const jf = jformByBoliMap.get(row.boli_id);
                  const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                    kisanMap,
                    row.kisan_id,
                    row.payee_kisan_id || jf?.party_kisan_id || linkedBoli?.party_kisan_id
                  );
                  const jformLabel = jf?.jform_no || row.jform_no || '—';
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
                              <span aria-hidden="true">·</span>
                              <span className="font-mono-num font-bold text-[#166534]">
                                {jformLabel}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-semibold text-slate-700">
                                {pt.modes[row.mode]}
                              </span>
                            </div>
                            <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                              {formatPartyLabel(partyKisan, k, lang)}
                            </h3>
                            <div className="text-xs text-slate-500">
                              {k ? `${k.code} · ${k.name}${k.village ? ` (${k.village})` : ''}` : '—'}
                            </div>
                            {(partyKisan?.bank_account ||
                              partyKisan?.ifsc ||
                              partyKisan?.bank_name ||
                              partyKisan?.branch ||
                              formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no)) && (
                              <div className="mt-0.5 text-[11px] text-slate-500">
                                {(partyKisan?.bank_account || partyKisan?.ifsc) && (
                                  <div className="font-mono-num">
                                    {t.kisan.bankAccount}: {partyKisan?.bank_account || '—'}
                                    {partyKisan?.ifsc ? ` (${partyKisan.ifsc})` : ''}
                                  </div>
                                )}
                                {formatBankAndBranch(partyKisan) && (
                                  <div className="text-slate-600">
                                    {formatBankAndBranch(partyKisan)}
                                  </div>
                                )}
                                {formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no) && (
                                  <div className="font-mono-num text-slate-500">
                                    {t.kisan.aadhaarLabelShort}:{' '}
                                    {formatMaskedAadhaar(partyKisan?.aadhaar_no || k?.aadhaar_no)}
                                  </div>
                                )}
                              </div>
                            )}
                            {(row.reference_no || row.remarks) && (
                              <div className="mt-1 text-xs text-slate-600">
                                {row.reference_no ? `${pt.referenceNo}: ${row.reference_no}` : ''}
                                {row.reference_no && row.remarks ? ' · ' : ''}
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
                          onClick={() => handlePaymentSlipPdf(row, jformLabel, 'share')}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#166534] text-xs font-semibold text-white hover:bg-[#14532d]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          <span>{t.pdfShare.shareWhatsApp}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePaymentSlipPdf(row, jformLabel, 'download')}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Download className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{t.pdfShare.downloadPdf}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditPayment(row)}
                          className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                        >
                          <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                          <span>{pt.edit}</span>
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

              {/* Desktop Payment History Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-3 pr-3">{pt.date}</th>
                      <th className="py-3 px-3">{pt.payeeParty}</th>
                      <th className="py-3 px-3">{pt.kisan}</th>
                      <th className="py-3 px-3">{pt.jformNo}</th>
                      <th className="py-3 px-3">{pt.mode}</th>
                      <th className="py-3 px-3">{pt.referenceNo}</th>
                      <th className="py-3 px-3 text-right">{pt.amount}</th>
                      <th className="py-3 px-3">{pt.remarks}</th>
                      <th className="py-3 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredPayments.map((row) => {
                      const linkedBoli = boliMap.get(row.boli_id);
                      const jf = jformByBoliMap.get(row.boli_id);
                      const {mainKisan: k, partyKisan} = resolvePartyAndMain(
                        kisanMap,
                        row.kisan_id,
                        row.payee_kisan_id || jf?.party_kisan_id || linkedBoli?.party_kisan_id
                      );
                      const linkedFlag = isLinkedParty(partyKisan);
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3.5 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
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
                                {(partyKisan?.bank_account ||
                                  partyKisan?.ifsc ||
                                  partyKisan?.bank_name ||
                                  partyKisan?.branch ||
                                  formatMaskedAadhaar(partyKisan?.aadhaar_no)) && (
                                  <div className="text-xs text-slate-500">
                                    {(partyKisan?.bank_account || partyKisan?.ifsc) && (
                                      <div className="font-mono-num">
                                        {partyKisan?.bank_account || '—'}
                                        {partyKisan?.ifsc ? ` · ${partyKisan.ifsc}` : ''}
                                      </div>
                                    )}
                                    {formatBankAndBranch(partyKisan) && (
                                      <div className="text-[11px] text-slate-600">
                                        {formatBankAndBranch(partyKisan)}
                                      </div>
                                    )}
                                    {formatMaskedAadhaar(partyKisan?.aadhaar_no) && (
                                      <div className="font-mono-num text-[11px] text-slate-500">
                                        {formatMaskedAadhaar(partyKisan?.aadhaar_no)}
                                      </div>
                                    )}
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
                          <td className="font-mono-num py-3.5 px-3 font-bold text-[#166534]">
                            {jf?.jform_no || row.jform_no || '—'}
                          </td>
                          <td className="py-3.5 px-3 font-medium text-slate-800">
                            {pt.modes[row.mode]}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-600">
                            {row.reference_no || '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-bold text-slate-900">
                            {formatINR(row.amount)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">{row.remarks || '—'}</td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  handlePaymentSlipPdf(row, jf?.jform_no || row.jform_no || '—', 'share')
                                }
                                title={t.pdfShare.shareWhatsApp}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-[#166534] text-white hover:bg-[#14532d]"
                              >
                                <MessageCircle className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  handlePaymentSlipPdf(row, jf?.jform_no || row.jform_no || '—', 'download')
                                }
                                title={t.pdfShare.downloadPdf}
                                className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg border border-slate-300 bg-white text-[#166534] hover:bg-slate-50"
                              >
                                <Download className="h-4 w-4" />
                              </button>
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

      {/* MODAL: Add / Edit Kisan Payment */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editing ? pt.edit : pt.add}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSavePayment} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {pt.date} *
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
                    {pt.kisan} *
                  </label>
                  <KisanTypeAheadSelect
                    lang={lang}
                    value={payKisanId}
                    onChange={handleKisanChangeInModal}
                    photoMap={photoMap}
                    allowEmpty
                    emptyOptionLabel={t.boli.allKisans}
                    options={kisansWithBolis.map((k) => ({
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
              </div>

              {/* Searchable Boli / J-Form Selector */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {pt.boli} *
                </label>
                {formBolis.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {pt.noBoliWarning}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={boliSearch}
                        onChange={(e) => setBoliSearch(e.target.value)}
                        placeholder={pt.searchBoli}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <select
                      required
                      value={payBoliId}
                      onChange={(e) => handleBoliChangeInModal(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                    >
                      {formBolis.map(({boli, jf, partyKisan, mainKisan, net, paid, balance}) => (
                        <option key={boli.id} value={boli.id}>
                          {jf?.jform_no || '—'} · {formatPartyLabel(partyKisan, mainKisan, lang)} ·{' '}
                          {formatDateIN(boli.date)} · {t.crops[boli.crop_code]} · {pt.balance}:{' '}
                          {formatINR(balance)} / {formatINR(net)} ({pt.alreadyPaid}: {formatINR(paid)})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                {selectedModalBoli && (
                  <div className="mt-2 space-y-2.5 rounded-xl border border-[#166534]/30 bg-emerald-50/60 p-3.5">
                    <div className="grid grid-cols-1 gap-2 border-b border-emerald-200/70 pb-2.5 sm:grid-cols-2">
                      <div className="flex items-start gap-2.5">
                        <KisanAvatar
                          name={
                            selectedModalParties.partyKisan?.name ||
                            selectedModalParties.mainKisan?.name ||
                            '—'
                          }
                          photoUrl={
                            photoMap.get(selectedModalParties.partyKisan?.id || '') ||
                            photoMap.get(selectedModalParties.mainKisan?.id || '')
                          }
                          subtitle={selectedModalParties.mainKisan?.village}
                          size="md"
                          lang={lang}
                        />
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-slate-600">{pt.payeeParty}</div>
                          <div className="text-sm font-bold text-slate-900">
                            {formatPartyLabel(
                              selectedModalParties.partyKisan,
                              selectedModalParties.mainKisan,
                              lang
                            )}
                          </div>
                          {isLinkedParty(selectedModalParties.partyKisan) && (
                            <div className="text-[11px] font-medium text-amber-800">
                              {pt.mainKisanRollup}: {selectedModalParties.mainKisan?.name || '—'}
                            </div>
                          )}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-600">{pt.bankDetails}</div>
                        <div className="font-mono-num text-xs font-semibold text-slate-900">
                          {t.kisan.bankAccount}:{' '}
                          {selectedModalParties.partyKisan?.bank_account || '—'}
                        </div>
                        <div className="font-mono-num text-xs text-slate-700">
                          {t.kisan.ifsc}: {selectedModalParties.partyKisan?.ifsc || '—'} ·{' '}
                          {t.kisan.mobile}: {selectedModalParties.partyKisan?.mobile || '—'}
                        </div>
                        {formatMaskedAadhaar(
                          selectedModalParties.partyKisan?.aadhaar_no ||
                            selectedModalParties.mainKisan?.aadhaar_no
                        ) && (
                          <div className="font-mono-num mt-0.5 text-xs text-slate-700">
                            {t.kisan.aadhaarLabelShort}:{' '}
                            {formatMaskedAadhaar(
                              selectedModalParties.partyKisan?.aadhaar_no ||
                                selectedModalParties.mainKisan?.aadhaar_no
                            )}
                          </div>
                        )}
                        {formatBankAndBranch(selectedModalParties.partyKisan) && (
                          <div className="mt-0.5 text-xs font-medium text-slate-700">
                            {formatBankAndBranch(selectedModalParties.partyKisan)}
                            {selectedModalParties.partyKisan?.bank_city
                              ? `, ${selectedModalParties.partyKisan.bank_city}`
                              : ''}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      <div>
                        <div className="text-[11px] font-medium text-slate-600">{pt.jformNo}</div>
                        <div className="font-mono-num text-sm font-bold text-[#166534]">
                          {selectedModalJform?.jform_no || '—'}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-600">{pt.netForKisan}</div>
                        <div className="font-mono-num text-sm font-bold text-slate-900">
                          {formatINR(selectedModalFin.net)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-medium text-slate-600">{pt.alreadyPaid}</div>
                        <div className="font-mono-num text-sm font-bold text-slate-900">
                          {formatINR(selectedModalFin.paid)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] font-semibold text-[#166534]">{pt.balance}</div>
                        <div className="font-mono-num text-sm font-bold text-[#166534]">
                          {formatINR(selectedModalFin.balance)}
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Payment Mode */}
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {pt.mode} *
                </label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {PAYMENT_MODES.map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setPayMode(m)}
                      className={`min-h-[46px] rounded-xl border px-2.5 text-xs font-semibold transition-colors sm:text-sm ${
                        payMode === m
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {pt.modes[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {pt.amount} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base font-bold text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {pt.referenceNo}
                  </label>
                  <input
                    type="text"
                    value={payRef}
                    onChange={(e) => setPayRef(e.target.value)}
                    placeholder="UTR / Cheque / Ref No."
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {pt.remarks}
                </label>
                <input
                  type="text"
                  value={payRemarks}
                  onChange={(e) => setPayRemarks(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਜੇ-ਫਾਰਮ ਭੁਗਤਾਨ' : 'Payment against J-Form'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || !selectedModalBoli}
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
