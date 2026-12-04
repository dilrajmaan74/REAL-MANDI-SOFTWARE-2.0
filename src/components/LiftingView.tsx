import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  CheckCircle2,
  Edit3,
  PackageOpen,
  Plus,
  Search,
  Trash2,
  Truck,
  X,
  XCircle,
} from 'lucide-react';
import {useCrop} from '../lib/cropContext';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {formatPartyLabel, isLinkedParty, resolvePartyAndMain} from '../lib/linkedParties';
import type {
  Aamad,
  Boli,
  BoliLiftingStatus,
  Buyer,
  CropCode,
  Firm,
  JForm,
  Kisan,
  Lang,
  Lifting,
  TransportPaidBy,
  TransportPaymentStatus,
  Transporter,
} from '../types/mandi';

interface LiftingViewProps {
  lang: Lang;
  activeFirm: Firm;
}

type LiftingTab = 'pending' | 'history' | 'transporters';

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

function deriveLiftingStatus(soldQtl: number, liftedQtl: number): BoliLiftingStatus {
  if (liftedQtl <= 0.009) return 'not_lifted';
  if (soldQtl > 0 && liftedQtl + 0.01 < soldQtl) return 'partly_lifted';
  return 'lifted';
}

export const LiftingView: React.FC<LiftingViewProps> = ({lang, activeFirm}) => {
  const t = TEXT[lang];
  const lt = t.lifting;
  const {crop, isSingleCrop, singleCrop} = useCrop();
  const cropBadgeLabel = singleCrop ? t.crops[singleCrop] : t.cropSelector.allCrops;
  const todayISO = getTodayISO();

  const [activeTab, setActiveTab] = useState<LiftingTab>('pending');
  const [loading, setLoading] = useState(true);

  const [liftingList, setLiftingList] = useState<Lifting[]>([]);
  const [transporters, setTransporters] = useState<Transporter[]>([]);
  const [boliList, setBoliList] = useState<Boli[]>([]);
  const [jforms, setJforms] = useState<JForm[]>([]);
  const [buyers, setBuyers] = useState<Buyer[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [aamadList, setAamadList] = useState<Aamad[]>([]);

  // Filters
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [cropFilter, setCropFilter] = useState<CropCode | 'all'>('all');
  const [agencyFilter, setAgencyFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<BoliLiftingStatus | 'all'>('all');

  // Lifting Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingLifting, setEditingLifting] = useState<Lifting | null>(null);
  const [liftDate, setLiftDate] = useState(todayISO);
  const [boliSearch, setBoliSearch] = useState('');
  const [liftBoliId, setLiftBoliId] = useState('');
  const [truckNo, setTruckNo] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverMobile, setDriverMobile] = useState('');
  const [liftBags, setLiftBags] = useState('');
  const [liftWeightQtl, setLiftWeightQtl] = useState('');
  const [destination, setDestination] = useState('');
  const [gatePassNo, setGatePassNo] = useState('');
  const [shortageQtl, setShortageQtl] = useState('');
  const [liftRemarks, setLiftRemarks] = useState('');
  const [transporterId, setTransporterId] = useState('');
  const [transporterName, setTransporterName] = useState('');
  const [transportAmount, setTransportAmount] = useState('');
  const [transportPaidBy, setTransportPaidBy] = useState<TransportPaidBy>('buyer');
  const [transportPayStatus, setTransportPayStatus] =
    useState<TransportPaymentStatus>('unpaid');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Transporter Modal state
  const [transporterModalOpen, setTransporterModalOpen] = useState(false);
  const [editingTransporter, setEditingTransporter] = useState<Transporter | null>(null);
  const [trName, setTrName] = useState('');
  const [trMobile, setTrMobile] = useState('');
  const [trSaving, setTrSaving] = useState(false);
  const [trError, setTrError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [
        liftRows,
        trRows,
        boliRows,
        jformRows,
        buyerRows,
        kisanRows,
        aamadRows,
      ] = await Promise.all([
        db.list<Lifting>('lifting', activeFirm.id),
        db.list<Transporter>('transporters', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
        db.list<JForm>('jforms', activeFirm.id),
        db.list<Buyer>('buyers', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
        db.list<Aamad>('aamad', activeFirm.id),
      ]);

      setLiftingList(
        [...liftRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setTransporters(trRows);
      setBoliList(
        [...boliRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setJforms(jformRows);
      setBuyers(buyerRows);
      setKisans(kisanRows);
      setAamadList(aamadRows);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const buyerMap = useMemo(() => new Map(buyers.map((b) => [b.id, b])), [buyers]);
  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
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
  const scopedLiftings = useMemo(
    () => (isSingleCrop ? liftingList.filter((l) => l.crop_code === crop) : liftingList),
    [liftingList, crop, isSingleCrop]
  );

  // Sync boli.lifting_status in db.ts after save / soft-delete
  const syncBoliLiftingStatuses = useCallback(
    async (affectedBoliIds: string[]) => {
      const uniqueIds = Array.from(new Set(affectedBoliIds.filter(Boolean)));
      if (uniqueIds.length === 0) return;

      const [latestLiftings, latestBolis] = await Promise.all([
        db.list<Lifting>('lifting', activeFirm.id),
        db.list<Boli>('boli', activeFirm.id),
      ]);

      for (const bid of uniqueIds) {
        const boli = latestBolis.find((b) => b.id === bid);
        if (!boli) continue;

        const liftedQtl = round2(
          latestLiftings
            .filter((l) => l.boli_id === bid)
            .reduce((sum, l) => sum + (Number(l.weight_qtl) || 0), 0)
        );
        const nextStatus = deriveLiftingStatus(Number(boli.weight_qtl) || 0, liftedQtl);
        if (boli.lifting_status !== nextStatus) {
          await db.save<Boli>('boli', {
            id: boli.id,
            firm_id: activeFirm.id,
            lifting_status: nextStatus,
          });
        }
      }
    },
    [activeFirm.id]
  );

  const getBoliLiftingMetrics = useCallback(
    (boli: Boli, excludeLiftingId?: string) => {
      let liftedBags = 0;
      let liftedQtl = 0;
      for (const l of liftingList) {
        if (l.boli_id === boli.id && l.id !== excludeLiftingId) {
          liftedBags += Number(l.bags) || 0;
          liftedQtl += Number(l.weight_qtl) || 0;
        }
      }
      const soldBags = Number(boli.bags) || 0;
      const soldQtl = round2(Number(boli.weight_qtl) || 0);
      liftedQtl = round2(liftedQtl);
      const balanceBags = Math.max(0, soldBags - liftedBags);
      const balanceQtl = Math.max(0, round2(soldQtl - liftedQtl));
      const status = deriveLiftingStatus(soldQtl, liftedQtl);
      return {
        soldBags,
        soldQtl,
        liftedBags,
        liftedQtl,
        balanceBags,
        balanceQtl,
        status,
      };
    },
    [liftingList]
  );

  // Today's lifting card stats
  const todayStats = useMemo(() => {
    let trucks = 0;
    let bags = 0;
    let qtl = 0;
    for (const l of scopedLiftings) {
      if (l.date === todayISO) {
        trucks += 1;
        bags += Number(l.bags) || 0;
        qtl += Number(l.weight_qtl) || 0;
      }
    }
    return {
      trucks,
      bags,
      qtl: round2(qtl),
    };
  }, [scopedLiftings, todayISO]);

  // Enriched Bolis for pending tracking
  const enrichedBolis = useMemo(() => {
    return scopedBolis.map((boli) => {
      const metrics = getBoliLiftingMetrics(boli);
      const jf = jformByBoliMap.get(boli.id);
      const buyer = buyerMap.get(boli.buyer_id);
      const {mainKisan, partyKisan} = resolvePartyAndMain(
        kisanMap,
        boli.kisan_id,
        boli.party_kisan_id
      );
      const slip = aamadMap.get(boli.aamad_id);
      return {boli, jf, buyer, kisan: mainKisan, partyKisan, slip, ...metrics};
    });
  }, [scopedBolis, getBoliLiftingMetrics, jformByBoliMap, buyerMap, kisanMap, aamadMap]);

  const totalPendingAll = useMemo(() => {
    let bags = 0;
    let qtl = 0;
    for (const row of enrichedBolis) {
      bags += row.balanceBags;
      qtl += row.balanceQtl;
    }
    return {bags, qtl: round2(qtl)};
  }, [enrichedBolis]);

  const filteredBoliRows = useMemo(() => {
    return enrichedBolis.filter(({boli, status}) => {
      if (fromDate && boli.date < fromDate) return false;
      if (toDate && boli.date > toDate) return false;
      if (effectiveCropFilter !== 'all' && boli.crop_code !== effectiveCropFilter) return false;
      if (agencyFilter !== 'all' && boli.buyer_id !== agencyFilter) return false;
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      return true;
    });
  }, [enrichedBolis, fromDate, toDate, effectiveCropFilter, agencyFilter, statusFilter]);

  const filteredPendingTotal = useMemo(() => {
    let bags = 0;
    let qtl = 0;
    for (const row of filteredBoliRows) {
      bags += row.balanceBags;
      qtl += row.balanceQtl;
    }
    return {bags, qtl: round2(qtl)};
  }, [filteredBoliRows]);

  // Agency-wise aggregation from filtered Boli rows
  const agencyWisePending = useMemo(() => {
    const map = new Map<
      string,
      {
        buyerId: string;
        buyer?: Buyer;
        soldBags: number;
        soldQtl: number;
        liftedBags: number;
        liftedQtl: number;
        balanceBags: number;
        balanceQtl: number;
        firstPendingBoliId: string;
      }
    >();

    for (const row of filteredBoliRows) {
      const cur = map.get(row.boli.buyer_id) || {
        buyerId: row.boli.buyer_id,
        buyer: row.buyer,
        soldBags: 0,
        soldQtl: 0,
        liftedBags: 0,
        liftedQtl: 0,
        balanceBags: 0,
        balanceQtl: 0,
        firstPendingBoliId: '',
      };
      cur.soldBags += row.soldBags;
      cur.soldQtl = round2(cur.soldQtl + row.soldQtl);
      cur.liftedBags += row.liftedBags;
      cur.liftedQtl = round2(cur.liftedQtl + row.liftedQtl);
      cur.balanceBags += row.balanceBags;
      cur.balanceQtl = round2(cur.balanceQtl + row.balanceQtl);
      if (!cur.firstPendingBoliId && (row.balanceQtl > 0.009 || row.balanceBags > 0)) {
        cur.firstPendingBoliId = row.boli.id;
      }
      map.set(row.boli.buyer_id, cur);
    }

    return Array.from(map.values()).sort((a, b) => b.balanceQtl - a.balanceQtl);
  }, [filteredBoliRows]);

  const statusByBoliId = useMemo(
    () => new Map(enrichedBolis.map((r) => [r.boli.id, r.status])),
    [enrichedBolis]
  );

  // Filtered lifting register entries
  const filteredLiftings = useMemo(() => {
    return scopedLiftings.filter((l) => {
      if (fromDate && l.date < fromDate) return false;
      if (toDate && l.date > toDate) return false;
      if (effectiveCropFilter !== 'all' && l.crop_code !== effectiveCropFilter) return false;
      if (agencyFilter !== 'all' && l.buyer_id !== agencyFilter) return false;
      if (statusFilter !== 'all') {
        const st = statusByBoliId.get(l.boli_id) || 'not_lifted';
        if (st !== statusFilter) return false;
      }
      return true;
    });
  }, [
    scopedLiftings,
    fromDate,
    toDate,
    effectiveCropFilter,
    agencyFilter,
    statusFilter,
    statusByBoliId,
  ]);

  const hasFilters =
    Boolean(fromDate) ||
    Boolean(toDate) ||
    (!isSingleCrop && cropFilter !== 'all') ||
    agencyFilter !== 'all' ||
    statusFilter !== 'all';

  // Selectable Bolis inside Lifting modal
  const formBolis = useMemo(() => {
    const q = boliSearch.trim().toLowerCase();
    return scopedBolis
      .map((boli) => {
        const metrics = getBoliLiftingMetrics(boli, editingLifting?.id);
        const jf = jformByBoliMap.get(boli.id);
        const buyer = buyerMap.get(boli.buyer_id);
        const {mainKisan, partyKisan} = resolvePartyAndMain(
          kisanMap,
          boli.kisan_id,
          boli.party_kisan_id
        );
        const slip = aamadMap.get(boli.aamad_id);
        return {boli, jf, buyer, kisan: mainKisan, partyKisan, slip, ...metrics};
      })
      .filter(({boli, jf, buyer, kisan, partyKisan, slip, balanceQtl, balanceBags}) => {
        const isEditedBoli = editingLifting?.boli_id === boli.id;
        if (!isEditedBoli && balanceQtl <= 0.009 && balanceBags <= 0) {
          return false;
        }
        if (!q) return true;
        return (
          (jf?.jform_no.toLowerCase().includes(q) ?? false) ||
          (buyer?.name.toLowerCase().includes(q) ?? false) ||
          (kisan?.name.toLowerCase().includes(q) ?? false) ||
          (partyKisan?.name.toLowerCase().includes(q) ?? false) ||
          (slip?.slip_no.toLowerCase().includes(q) ?? false) ||
          t.crops[boli.crop_code].toLowerCase().includes(q) ||
          boli.date.includes(q)
        );
      });
  }, [
    scopedBolis,
    boliSearch,
    editingLifting,
    getBoliLiftingMetrics,
    jformByBoliMap,
    buyerMap,
    kisanMap,
    aamadMap,
    t.crops,
  ]);

  const activeTransporters = useMemo(
    () => transporters.filter((tr) => tr.is_active),
    [transporters]
  );

  const openAddLifting = (preBoliId?: string) => {
    setError(null);
    setEditingLifting(null);
    setLiftDate(todayISO);
    setBoliSearch('');
    setTruckNo('');
    setDriverName('');
    setDriverMobile('');
    setDestination('');
    setGatePassNo('');
    setShortageQtl('');
    setLiftRemarks('');
    setTransporterId('');
    setTransporterName('');
    setTransportAmount('');
    setTransportPaidBy('buyer');
    setTransportPayStatus('unpaid');

    let chosenBoli = preBoliId ? boliMap.get(preBoliId) : undefined;
    if (!chosenBoli) {
      chosenBoli = scopedBolis.find((b) => {
        const m = getBoliLiftingMetrics(b);
        return m.balanceQtl > 0.009 || m.balanceBags > 0;
      });
    }

    if (chosenBoli) {
      const m = getBoliLiftingMetrics(chosenBoli);
      setLiftBoliId(chosenBoli.id);
      setLiftBags(m.balanceBags > 0 ? String(m.balanceBags) : '');
      setLiftWeightQtl(m.balanceQtl > 0 ? String(m.balanceQtl) : '');
    } else {
      setLiftBoliId('');
      setLiftBags('');
      setLiftWeightQtl('');
    }
    setModalOpen(true);
  };

  const openEditLifting = (row: Lifting) => {
    setError(null);
    setEditingLifting(row);
    setLiftDate(row.date);
    setBoliSearch('');
    setLiftBoliId(row.boli_id);
    setTruckNo(row.truck_no || '');
    setDriverName(row.driver_name || '');
    setDriverMobile(row.driver_mobile || '');
    setLiftBags(row.bags ? String(row.bags) : '');
    setLiftWeightQtl(row.weight_qtl ? String(row.weight_qtl) : '');
    setDestination(row.destination || '');
    setGatePassNo(row.gate_pass_no || '');
    setShortageQtl(row.shortage_qtl ? String(row.shortage_qtl) : '');
    setLiftRemarks(row.remarks || '');
    setTransporterId(row.transporter_id || '');
    setTransporterName(row.transporter_name || '');
    setTransportAmount(row.transport_amount ? String(row.transport_amount) : '');
    setTransportPaidBy(row.transport_paid_by || 'buyer');
    setTransportPayStatus(row.transport_payment_status || 'unpaid');
    setModalOpen(true);
  };

  const handleSelectBoliInModal = (nextBoliId: string) => {
    setLiftBoliId(nextBoliId);
    const boli = boliMap.get(nextBoliId);
    if (boli && !editingLifting) {
      const m = getBoliLiftingMetrics(boli);
      setLiftBags(m.balanceBags > 0 ? String(m.balanceBags) : '');
      setLiftWeightQtl(m.balanceQtl > 0 ? String(m.balanceQtl) : '');
    }
  };

  const handleSelectTransporterInModal = (nextTrId: string) => {
    setTransporterId(nextTrId);
    if (nextTrId) {
      const tr = transporters.find((item) => item.id === nextTrId);
      if (tr) {
        setTransporterName(tr.name);
      }
    }
  };

  const selectedModalBoli = liftBoliId ? boliMap.get(liftBoliId) : undefined;
  const selectedModalJform = selectedModalBoli
    ? jformByBoliMap.get(selectedModalBoli.id)
    : undefined;
  const selectedModalBuyer = selectedModalBoli
    ? buyerMap.get(selectedModalBoli.buyer_id)
    : undefined;
  const {mainKisan: selectedModalKisan, partyKisan: selectedModalParty} = selectedModalBoli
    ? resolvePartyAndMain(
        kisanMap,
        selectedModalBoli.kisan_id,
        selectedModalBoli.party_kisan_id
      )
    : {mainKisan: undefined, partyKisan: undefined};
  const selectedModalMetrics = selectedModalBoli
    ? getBoliLiftingMetrics(selectedModalBoli, editingLifting?.id)
    : {
        soldBags: 0,
        soldQtl: 0,
        liftedBags: 0,
        liftedQtl: 0,
        balanceBags: 0,
        balanceQtl: 0,
        status: 'not_lifted' as BoliLiftingStatus,
      };

  const numericLiftWeight = round2(Math.max(0, Number(liftWeightQtl) || 0));
  const exceedsBoliBalance =
    Boolean(selectedModalBoli) &&
    selectedModalMetrics.soldQtl > 0 &&
    numericLiftWeight > selectedModalMetrics.balanceQtl + 0.01;

  const handleSaveLifting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedModalBoli) {
      setError(lt.noBoliWarning);
      return;
    }

    const bagsNum = Math.max(0, Math.round(Number(liftBags) || 0));
    const qtlNum = round2(Math.max(0, Number(liftWeightQtl) || 0));
    if (qtlNum <= 0 && bagsNum <= 0) {
      setError(
        lang === 'pa'
          ? 'ਬੋਰੀਆਂ ਜਾਂ ਵਜ਼ਨ (ਕੁਇੰਟਲ) 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।'
          : 'Enter bags or weight (Qtl) greater than 0.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const prevBoliId = editingLifting?.boli_id;
      await db.save<Lifting>('lifting', {
        id: editingLifting?.id,
        firm_id: activeFirm.id,
        date: liftDate || todayISO,
        boli_id: selectedModalBoli.id,
        jform_no: selectedModalJform?.jform_no || '',
        buyer_id: selectedModalBoli.buyer_id,
        kisan_id: selectedModalBoli.kisan_id,
        crop_code: selectedModalBoli.crop_code,
        truck_no: truckNo.trim().toUpperCase(),
        driver_name: driverName.trim(),
        driver_mobile: driverMobile.trim(),
        bags: bagsNum,
        weight_qtl: qtlNum,
        destination: destination.trim(),
        gate_pass_no: gatePassNo.trim(),
        shortage_qtl: round2(Math.max(0, Number(shortageQtl) || 0)),
        remarks: liftRemarks.trim(),
        transporter_id: transporterId,
        transporter_name: transporterName.trim(),
        transport_amount: round2(Math.max(0, Number(transportAmount) || 0)),
        transport_paid_by: transportPaidBy,
        transport_payment_status: transportPayStatus,
      });

      await syncBoliLiftingStatuses([prevBoliId || '', selectedModalBoli.id]);
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save lifting entry');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteLifting = async (row: Lifting) => {
    await db.remove('lifting', row.id);
    await syncBoliLiftingStatuses([row.boli_id]);
    await loadData();
  };

  // Transporter master CRUD
  const openAddTransporter = () => {
    setTrError(null);
    setEditingTransporter(null);
    setTrName('');
    setTrMobile('');
    setTransporterModalOpen(true);
  };

  const openEditTransporter = (tr: Transporter) => {
    setTrError(null);
    setEditingTransporter(tr);
    setTrName(tr.name);
    setTrMobile(tr.mobile || '');
    setTransporterModalOpen(true);
  };

  const handleSaveTransporter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trName.trim()) {
      setTrError(
        lang === 'pa' ? 'ਟਰਾਂਸਪੋਰਟਰ ਦਾ ਨਾਮ ਦਰਜ ਕਰੋ।' : 'Please enter transporter name.'
      );
      return;
    }
    setTrSaving(true);
    setTrError(null);
    try {
      await db.save<Transporter>('transporters', {
        id: editingTransporter?.id,
        firm_id: activeFirm.id,
        name: trName.trim(),
        mobile: trMobile.trim(),
        is_active: editingTransporter ? editingTransporter.is_active : true,
      });
      setTransporterModalOpen(false);
      await loadData();
    } catch (err) {
      setTrError(err instanceof Error ? err.message : 'Failed to save transporter');
    } finally {
      setTrSaving(false);
    }
  };

  const handleToggleTransporterActive = async (tr: Transporter) => {
    await db.save<Transporter>('transporters', {
      id: tr.id,
      firm_id: activeFirm.id,
      is_active: !tr.is_active,
    });
    await loadData();
  };

  const handleDeleteTransporter = async (tr: Transporter) => {
    await db.remove('transporters', tr.id);
    await loadData();
  };

  const renderStatusLabel = (st: BoliLiftingStatus) => {
    if (st === 'lifted') return lt.lifted;
    if (st === 'partly_lifted') return lt.partlyLifted;
    return lt.notLifted;
  };

  const renderStatusColor = (st: BoliLiftingStatus) => {
    if (st === 'lifted') return 'text-[#166534]';
    if (st === 'partly_lifted') return 'text-amber-700';
    return 'text-red-700';
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{lt.title}</h1>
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
          {activeTab === 'transporters' && (
            <button
              type="button"
              onClick={openAddTransporter}
              className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-[#166534] bg-white px-4 py-3 text-sm font-semibold text-[#166534] transition-colors hover:bg-emerald-50 whitespace-nowrap shrink-0"
            >
              <Plus className="h-5 w-5" />
              <span>{lt.addTransporter}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => openAddLifting()}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
          >
            <Plus className="h-5 w-5" />
            <span>{lt.addLifting}</span>
          </button>
        </div>
      </div>

      {/* Top Cards: Total Pending Lifting + Today's Lifting */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Total Pending Card */}
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#166534]">{lt.totalPendingCard}</span>
            <PackageOpen className="h-4 w-4 text-[#166534]" />
          </div>
          <div className="mt-2 flex flex-wrap items-baseline gap-4">
            <div>
              <span className="font-mono-num text-3xl font-bold text-slate-900">
                {(hasFilters ? filteredPendingTotal.qtl : totalPendingAll.qtl).toFixed(2)}
              </span>
              <span className="ml-1.5 text-sm font-semibold text-slate-600">{lt.todayQtl}</span>
            </div>
            <div>
              <span className="font-mono-num text-2xl font-bold text-[#166534]">
                {hasFilters ? filteredPendingTotal.bags : totalPendingAll.bags}
              </span>
              <span className="ml-1.5 text-sm font-semibold text-slate-600">{lt.todayBags}</span>
            </div>
          </div>
          {hasFilters && (
            <div className="mt-1.5 text-xs text-slate-600">
              {lang === 'pa' ? 'ਕੁੱਲ ਫਰਮ ਬਕਾਇਆ' : 'Firm Total'}:{' '}
              <span className="font-mono-num font-semibold">
                {totalPendingAll.qtl.toFixed(2)} {lt.todayQtl} · {totalPendingAll.bags}{' '}
                {lt.todayBags}
              </span>
            </div>
          )}
        </div>

        {/* Today's Lifting Card (Trucks, Bags, Qtl) */}
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-600">{lt.todayLiftingCard}</span>
            <Truck className="h-4 w-4 text-[#166534]" />
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2.5">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{lt.todayTrucks}</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-slate-900">
                {todayStats.trucks}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{lt.todayBags}</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-slate-900">
                {todayStats.bags}
              </div>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2.5">
              <div className="text-[11px] font-medium text-slate-500">{lt.todayQtl}</div>
              <div className="font-mono-num mt-0.5 text-xl font-bold text-[#166534]">
                {todayStats.qtl.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-slate-200 bg-slate-100 p-1.5">
        {(
          [
            {key: 'pending', label: lt.tabPending},
            {key: 'history', label: lt.tabHistory},
            {key: 'transporters', label: lt.tabTransporters},
          ] as Array<{key: LiftingTab; label: string}>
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

      {/* Filters Bar (for Pending & History tabs) */}
      {activeTab !== 'transporters' && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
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
              <label className="mb-1 block text-xs font-medium text-slate-500">{lt.crop}</label>
              <select
                disabled={isSingleCrop}
                value={effectiveCropFilter}
                onChange={(e) => setCropFilter(e.target.value as CropCode | 'all')}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none disabled:bg-slate-100 disabled:text-slate-600"
              >
                <option value="all">{lt.allCrops}</option>
                {(['kanak', 'jhona', 'makki'] as CropCode[]).map((c) => (
                  <option key={c} value={c}>
                    {t.crops[c]}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{lt.agency}</label>
              <select
                value={agencyFilter}
                onChange={(e) => setAgencyFilter(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
              >
                <option value="all">{lt.allAgencies}</option>
                {buyers.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium text-slate-500">{lt.status}</label>
              <div className="flex gap-2">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as BoliLiftingStatus | 'all')}
                  className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-800 focus:border-[#166534] focus:outline-none"
                >
                  <option value="all">{lt.allStatus}</option>
                  <option value="not_lifted">{lt.notLifted}</option>
                  <option value="partly_lifted">{lt.partlyLifted}</option>
                  <option value="lifted">{lt.lifted}</option>
                </select>
                {hasFilters && (
                  <button
                    type="button"
                    onClick={() => {
                      setFromDate('');
                      setToDate('');
                      setCropFilter('all');
                      setAgencyFilter('all');
                      setStatusFilter('all');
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

      {/* TAB 1: PENDING LIST (Agency-wise & Boli-wise) */}
      {activeTab === 'pending' && (
        <div className="space-y-5">
          {!loading && filteredBoliRows.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <Truck className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{lt.emptyPending}</p>
            </div>
          ) : (
            <>
              {/* Agency-wise Pending Balance */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">{lt.agencyWisePending}</h2>

                {/* Mobile Cards */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {agencyWisePending.map((row) => (
                    <div
                      key={row.buyerId}
                      className="rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="truncate text-sm font-bold text-slate-900">
                            {row.buyer?.name || '—'}
                          </div>
                          <div className="text-xs text-slate-500">
                            {row.buyer?.type === 'govt_agency'
                              ? t.boli.govtAgency
                              : t.boli.privateBuyer}
                          </div>
                          <div className="font-mono-num mt-1 text-xs text-slate-600">
                            {lt.soldQty}: {row.soldBags} / {row.soldQtl.toFixed(2)} {lt.todayQtl} ·{' '}
                            {lt.alreadyLifted}: {row.liftedBags} / {row.liftedQtl.toFixed(2)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-base font-bold text-[#166534]">
                            {row.balanceQtl.toFixed(2)} {lt.todayQtl}
                          </div>
                          <div className="font-mono-num text-xs font-semibold text-slate-600">
                            {row.balanceBags} {lt.todayBags}
                          </div>
                          {(row.balanceQtl > 0.009 || row.balanceBags > 0) && (
                            <button
                              type="button"
                              onClick={() => openAddLifting(row.firstPendingBoliId)}
                              className="mt-1.5 min-h-[34px] rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white"
                            >
                              {lt.liftNow}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{lt.agency}</th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.soldQty} ({lt.bags})
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.soldQty} ({lt.todayQtl})
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.alreadyLifted} ({lt.bags})
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.alreadyLifted} ({lt.todayQtl})
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.balance} ({lt.bags})
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          {lt.balance} ({lt.todayQtl})
                        </th>
                        <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {agencyWisePending.map((row) => (
                        <tr key={row.buyerId} className="hover:bg-slate-50">
                          <td className="py-3 pr-3">
                            <div className="font-semibold text-slate-900">
                              {row.buyer?.name || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {row.buyer?.type === 'govt_agency'
                                ? t.boli.govtAgency
                                : t.boli.privateBuyer}
                            </div>
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-700">
                            {row.soldBags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                            {row.soldQtl.toFixed(2)}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                            {row.liftedBags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                            {row.liftedQtl.toFixed(2)}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right font-bold text-slate-900">
                            {row.balanceBags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                            {row.balanceQtl.toFixed(2)}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            {row.balanceQtl > 0.009 || row.balanceBags > 0 ? (
                              <button
                                type="button"
                                onClick={() => openAddLifting(row.firstPendingBoliId)}
                                className="min-h-[34px] rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d]"
                              >
                                {lt.liftNow}
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-[#166534]">
                                {lt.lifted}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>

              {/* Boli-wise Pending Balance */}
              <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
                <h2 className="text-base font-bold text-slate-900">{lt.boliWisePending}</h2>

                {/* Mobile Cards */}
                <div className="mt-3 space-y-2.5 md:hidden">
                  {filteredBoliRows.map(
                    ({
                      boli,
                      jf,
                      buyer,
                      kisan,
                      partyKisan,
                      soldBags,
                      soldQtl,
                      liftedBags,
                      liftedQtl,
                      balanceBags,
                      balanceQtl,
                      status,
                    }) => (
                      <div key={boli.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                        <div className="flex items-start justify-between gap-3">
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
                              {buyer?.name || '—'}
                            </div>
                            <div className="text-xs text-slate-600">
                              {t.crops[boli.crop_code]} ·{' '}
                              {partyKisan && isLinkedParty(partyKisan)
                                ? formatPartyLabel(partyKisan, kisan, lang)
                                : kisan?.name || '—'}
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-mono-num text-base font-bold text-[#166534]">
                              {balanceQtl.toFixed(2)} {lt.todayQtl}
                            </div>
                            <div className="font-mono-num text-xs font-semibold text-slate-600">
                              {balanceBags} {lt.todayBags}
                            </div>
                          </div>
                        </div>

                        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-xs text-slate-600">
                          <span className="font-mono-num">
                            {lt.soldQty}: {soldBags} / {soldQtl.toFixed(2)} · {lt.alreadyLifted}:{' '}
                            {liftedBags} / {liftedQtl.toFixed(2)}
                          </span>
                          {(balanceQtl > 0.009 || balanceBags > 0) && (
                            <button
                              type="button"
                              onClick={() => openAddLifting(boli.id)}
                              className="min-h-[34px] rounded-lg bg-[#166534] px-3 text-xs font-semibold text-white"
                            >
                              {lt.liftNow}
                            </button>
                          )}
                        </div>
                      </div>
                    )
                  )}
                </div>

                {/* Desktop Table */}
                <div className="mt-3 hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[960px] border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                        <th className="py-2.5 pr-3">{lt.jformNo}</th>
                        <th className="py-2.5 px-3">{lt.date}</th>
                        <th className="py-2.5 px-3">{lt.agency}</th>
                        <th className="py-2.5 px-3">{lt.kisan}</th>
                        <th className="py-2.5 px-3">{lt.crop}</th>
                        <th className="py-2.5 px-3 text-right">{lt.soldQty}</th>
                        <th className="py-2.5 px-3 text-right">{lt.alreadyLifted}</th>
                        <th className="py-2.5 px-3 text-right">{lt.balance}</th>
                        <th className="py-2.5 px-3">{lt.status}</th>
                        <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredBoliRows.map(
                        ({
                          boli,
                          jf,
                          buyer,
                          kisan,
                          partyKisan,
                          soldBags,
                          soldQtl,
                          liftedBags,
                          liftedQtl,
                          balanceBags,
                          balanceQtl,
                          status,
                        }) => (
                          <tr key={boli.id} className="hover:bg-slate-50">
                            <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                              {jf?.jform_no || '—'}
                            </td>
                            <td className="font-mono-num py-3 px-3 text-slate-700">
                              {formatDateIN(boli.date)}
                            </td>
                            <td className="py-3 px-3 font-semibold text-slate-900">
                              {buyer?.name || '—'}
                            </td>
                            <td className="py-3 px-3 text-slate-700">
                              <div className="font-semibold text-slate-900">
                                {partyKisan && isLinkedParty(partyKisan)
                                  ? formatPartyLabel(partyKisan, kisan, lang)
                                  : kisan?.name || '—'}
                              </div>
                              <div className="font-mono-num text-xs text-slate-500">
                                {kisan?.code || ''}
                              </div>
                            </td>
                            <td className="py-3 px-3 text-slate-800">{t.crops[boli.crop_code]}</td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-800">
                              <div>{soldQtl.toFixed(2)} {lt.todayQtl}</div>
                              <div className="text-xs text-slate-500">{soldBags} {lt.todayBags}</div>
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right text-slate-600">
                              <div>{liftedQtl.toFixed(2)} {lt.todayQtl}</div>
                              <div className="text-xs text-slate-500">{liftedBags} {lt.todayBags}</div>
                            </td>
                            <td className="font-mono-num py-3 px-3 text-right font-bold text-[#166534]">
                              <div>{balanceQtl.toFixed(2)} {lt.todayQtl}</div>
                              <div className="text-xs text-slate-700">{balanceBags} {lt.todayBags}</div>
                            </td>
                            <td className="py-3 px-3">
                              <span className={`text-xs font-semibold ${renderStatusColor(status)}`}>
                                {renderStatusLabel(status)}
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right">
                              {balanceQtl > 0.009 || balanceBags > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openAddLifting(boli.id)}
                                  className="min-h-[34px] rounded-lg bg-[#166534] px-3 py-1 text-xs font-semibold text-white hover:bg-[#14532d]"
                                >
                                  {lt.liftNow}
                                </button>
                              ) : (
                                <span className="text-xs text-slate-400">—</span>
                              )}
                            </td>
                          </tr>
                        )
                      )}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      )}

      {/* TAB 2: LIFTING REGISTER (HISTORY) */}
      {activeTab === 'history' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          {!loading && filteredLiftings.length === 0 ? (
            <div className="flex min-h-[240px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
                <Truck className="h-7 w-7" />
              </div>
              <p className="mt-4 text-base font-bold text-slate-900">{lt.emptyHistory}</p>
            </div>
          ) : (
            <>
              {/* Mobile History Cards */}
              <div className="space-y-3 md:hidden">
                {filteredLiftings.map((row) => {
                  const buyer = buyerMap.get(row.buyer_id);
                  const jf = jformByBoliMap.get(row.boli_id);
                  const jformLabel = jf?.jform_no || row.jform_no || '—';
                  const rowBoli = boliMap.get(row.boli_id);
                  const {mainKisan, partyKisan} = resolvePartyAndMain(
                    kisanMap,
                    rowBoli?.kisan_id || row.kisan_id,
                    rowBoli?.party_kisan_id
                  );
                  return (
                    <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono-num">{formatDateIN(row.date)}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-num font-bold text-[#166534]">
                              {jformLabel}
                            </span>
                            {row.gate_pass_no && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono-num">GP: {row.gate_pass_no}</span>
                              </>
                            )}
                          </div>
                          <h3 className="mt-1 truncate text-base font-bold text-slate-900">
                            {buyer?.name || '—'} · {t.crops[row.crop_code]}
                          </h3>
                          {partyKisan && (
                            <div className="text-xs font-medium text-slate-700">
                              {isLinkedParty(partyKisan)
                                ? formatPartyLabel(partyKisan, mainKisan, lang)
                                : mainKisan?.name || partyKisan.name}
                            </div>
                          )}
                          <div className="mt-0.5 text-xs text-slate-600">
                            <span className="font-mono-num font-semibold text-slate-800">
                              {row.truck_no || '—'}
                            </span>
                            {row.driver_name ? ` · ${row.driver_name}` : ''}
                            {row.driver_mobile ? ` (${row.driver_mobile})` : ''}
                          </div>
                          {row.destination && (
                            <div className="mt-0.5 text-xs text-slate-500">
                              {lt.destination}: {row.destination}
                            </div>
                          )}
                          {row.shortage_qtl > 0 && (
                            <div className="mt-0.5 text-xs font-medium text-amber-700">
                              {lt.shortageQtl}: {row.shortage_qtl.toFixed(2)} {lt.todayQtl}
                            </div>
                          )}
                          {(row.transporter_name || row.transport_amount > 0) && (
                            <div className="mt-1 text-xs text-slate-600">
                              {lt.transporter}: {row.transporter_name || '—'} ·{' '}
                              <span className="font-mono-num font-semibold">
                                {formatINR(row.transport_amount)}
                              </span>{' '}
                              (
                              {row.transport_paid_by === 'firm'
                                ? lt.paidByFirm
                                : lt.paidByBuyer}{' '}
                              ·{' '}
                              <span
                                className={
                                  row.transport_payment_status === 'paid'
                                    ? 'font-semibold text-[#166534]'
                                    : 'font-semibold text-amber-700'
                                }
                              >
                                {row.transport_payment_status === 'paid'
                                  ? lt.transportPaid
                                  : lt.transportUnpaid}
                              </span>
                              )
                            </div>
                          )}
                          {row.remarks && (
                            <div className="mt-1 text-xs text-slate-500">{row.remarks}</div>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-mono-num text-base font-bold text-[#166534]">
                            {Number(row.weight_qtl).toFixed(2)} {lt.todayQtl}
                          </div>
                          <div className="font-mono-num text-xs font-semibold text-slate-600">
                            {row.bags} {lt.todayBags}
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => openEditLifting(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{lt.editLifting}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteLifting(row)}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-red-200 bg-red-50/50 px-3 text-xs font-semibold text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>{t.kisan.deleteLabel}</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop History Table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[980px] border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                      <th className="py-2.5 pr-3">{lt.date}</th>
                      <th className="py-2.5 px-3">{lt.boli}</th>
                      <th className="py-2.5 px-3">{lt.truckNo} / {lt.driverName}</th>
                      <th className="py-2.5 px-3">{lt.destination} / {lt.gatePassNo}</th>
                      <th className="py-2.5 px-3 text-right">{lt.bags}</th>
                      <th className="py-2.5 px-3 text-right">{lt.weightQtl}</th>
                      <th className="py-2.5 px-3">{lt.transporter}</th>
                      <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredLiftings.map((row) => {
                      const buyer = buyerMap.get(row.buyer_id);
                      const jf = jformByBoliMap.get(row.boli_id);
                      const jformLabel = jf?.jform_no || row.jform_no || '—';
                      const rowBoli = boliMap.get(row.boli_id);
                      const {mainKisan, partyKisan} = resolvePartyAndMain(
                        kisanMap,
                        rowBoli?.kisan_id || row.kisan_id,
                        rowBoli?.party_kisan_id
                      );
                      return (
                        <tr key={row.id} className="hover:bg-slate-50">
                          <td className="font-mono-num py-3 pr-3 text-slate-700">
                            {formatDateIN(row.date)}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono-num font-bold text-[#166534]">
                              {jformLabel} · {t.crops[row.crop_code]}
                            </div>
                            <div className="text-xs font-medium text-slate-700">
                              {buyer?.name || '—'}
                            </div>
                            {partyKisan && (
                              <div className="text-xs text-slate-500">
                                {isLinkedParty(partyKisan)
                                  ? formatPartyLabel(partyKisan, mainKisan, lang)
                                  : mainKisan?.name || partyKisan.name}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            <div className="font-mono-num font-semibold text-slate-900">
                              {row.truck_no || '—'}
                            </div>
                            <div className="text-xs text-slate-500">
                              {row.driver_name || '—'}
                              {row.driver_mobile ? ` · ${row.driver_mobile}` : ''}
                            </div>
                          </td>
                          <td className="py-3 px-3">
                            <div className="text-slate-800">{row.destination || '—'}</div>
                            {row.gate_pass_no && (
                              <div className="font-mono-num text-xs text-slate-500">
                                GP: {row.gate_pass_no}
                              </div>
                            )}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-900">
                            {row.bags}
                          </td>
                          <td className="font-mono-num py-3 px-3 text-right">
                            <div className="font-bold text-[#166534]">
                              {Number(row.weight_qtl).toFixed(2)}
                            </div>
                            {row.shortage_qtl > 0 && (
                              <div className="text-xs text-amber-700">
                                -{row.shortage_qtl.toFixed(2)}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-3">
                            {row.transporter_name || row.transport_amount > 0 ? (
                              <div>
                                <div className="text-xs font-semibold text-slate-800">
                                  {row.transporter_name || '—'}
                                  {row.transport_amount > 0
                                    ? ` · ${formatINR(row.transport_amount)}`
                                    : ''}
                                </div>
                                <div className="text-xs text-slate-500">
                                  {row.transport_paid_by === 'firm'
                                    ? lt.paidByFirm
                                    : lt.paidByBuyer}{' '}
                                  ·{' '}
                                  <span
                                    className={
                                      row.transport_payment_status === 'paid'
                                        ? 'font-semibold text-[#166534]'
                                        : 'font-semibold text-amber-700'
                                    }
                                  >
                                    {row.transport_payment_status === 'paid'
                                      ? lt.transportPaid
                                      : lt.transportUnpaid}
                                  </span>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-400">—</span>
                            )}
                          </td>
                          <td className="py-3 pl-3 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditLifting(row)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                title={lt.editLifting}
                              >
                                <Edit3 className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteLifting(row)}
                                className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                title={t.kisan.deleteLabel}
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

      {/* TAB 3: TRANSPORTER MASTER */}
      {activeTab === 'transporters' && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold text-slate-900">{lt.tabTransporters}</h2>
            <button
              type="button"
              onClick={openAddTransporter}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#166534] px-3.5 text-xs font-semibold text-white hover:bg-[#14532d]"
            >
              <Plus className="h-4 w-4" />
              <span>{lt.addTransporter}</span>
            </button>
          </div>

          {!loading && transporters.length === 0 ? (
            <div className="flex min-h-[200px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 p-8 text-center">
              <Truck className="h-8 w-8 text-slate-400" />
              <p className="mt-3 text-sm font-semibold text-slate-700">{lt.emptyTransporters}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {transporters.map((tr) => (
                <div
                  key={tr.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/40 p-4"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">{tr.name}</h3>
                      <span
                        className={`text-xs font-semibold ${
                          tr.is_active ? 'text-[#166534]' : 'text-slate-400'
                        }`}
                      >
                        {tr.is_active ? t.active : t.inactive}
                      </span>
                    </div>
                    <div className="font-mono-num mt-1 text-sm text-slate-600">
                      {tr.mobile || '—'}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center gap-2 border-t border-slate-200 pt-3">
                    <button
                      type="button"
                      onClick={() => openEditTransporter(tr)}
                      className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      <span>{lt.editTransporter}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTransporterActive(tr)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-600 hover:bg-slate-50"
                      title={tr.is_active ? t.kisan.deactivate : t.kisan.activate}
                    >
                      {tr.is_active ? (
                        <XCircle className="h-4 w-4 text-amber-600" />
                      ) : (
                        <CheckCircle2 className="h-4 w-4 text-[#166534]" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteTransporter(tr)}
                      className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                      title={t.kisan.deleteLabel}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* LIFTING ADD / EDIT MODAL */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingLifting ? lt.editLifting : lt.addLifting}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {error}
              </div>
            )}

            <form onSubmit={handleSaveLifting} className="space-y-4">
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={liftDate}
                    onChange={(e) => setLiftDate(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.gatePassNo}
                  </label>
                  <input
                    type="text"
                    value={gatePassNo}
                    onChange={(e) => setGatePassNo(e.target.value)}
                    placeholder="GP-001"
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              {/* Searchable Boli / J-Form selector */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                <label className="block text-xs font-semibold text-slate-700">{lt.boli} *</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={boliSearch}
                    onChange={(e) => setBoliSearch(e.target.value)}
                    placeholder={lt.searchBoli}
                    className="min-h-[42px] w-full rounded-xl border border-slate-300 bg-white pl-9 pr-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
                <select
                  required
                  value={liftBoliId}
                  onChange={(e) => handleSelectBoliInModal(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none"
                >
                  <option value="">— {lt.boli} —</option>
                  {formBolis.map(({boli, jf, buyer, kisan, partyKisan, balanceBags, balanceQtl}) => (
                    <option key={boli.id} value={boli.id}>
                      {jf?.jform_no || '—'} ·{' '}
                      {partyKisan && isLinkedParty(partyKisan)
                        ? formatPartyLabel(partyKisan, kisan, lang)
                        : kisan?.name || '—'}{' '}
                      · {buyer?.name || '—'} · {t.crops[boli.crop_code]} · {lt.balance}:{' '}
                      {balanceBags} / {balanceQtl.toFixed(2)} {lt.todayQtl}
                    </option>
                  ))}
                </select>

                {selectedModalBoli && (
                  <div className="grid grid-cols-2 gap-2 rounded-xl border border-[#166534]/20 bg-white p-3 text-xs sm:grid-cols-3">
                    <div>
                      <span className="text-slate-500">{lt.jformNo}: </span>
                      <span className="font-mono-num font-bold text-[#166534]">
                        {selectedModalJform?.jform_no || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lt.agency}: </span>
                      <span className="font-semibold text-slate-900">
                        {selectedModalBuyer?.name || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lt.crop}: </span>
                      <span className="font-semibold text-slate-900">
                        {t.crops[selectedModalBoli.crop_code]}
                      </span>
                      {selectedModalParty
                        ? ` (${
                            isLinkedParty(selectedModalParty)
                              ? formatPartyLabel(selectedModalParty, selectedModalKisan, lang)
                              : selectedModalKisan?.name || selectedModalParty.name
                          })`
                        : selectedModalKisan
                          ? ` (${selectedModalKisan.name})`
                          : ''}
                    </div>
                    <div>
                      <span className="text-slate-500">{lt.soldQty}: </span>
                      <span className="font-mono-num font-semibold text-slate-800">
                        {selectedModalMetrics.soldBags} / {selectedModalMetrics.soldQtl.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lt.alreadyLifted}: </span>
                      <span className="font-mono-num font-semibold text-slate-800">
                        {selectedModalMetrics.liftedBags} /{' '}
                        {selectedModalMetrics.liftedQtl.toFixed(2)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500">{lt.balance}: </span>
                      <span className="font-mono-num font-bold text-[#166534]">
                        {selectedModalMetrics.balanceBags} /{' '}
                        {selectedModalMetrics.balanceQtl.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Truck, Driver, Bags, Weight */}
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.truckNo}
                  </label>
                  <input
                    type="text"
                    value={truckNo}
                    onChange={(e) => setTruckNo(e.target.value)}
                    placeholder="PB10AB1234"
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm uppercase text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.driverName}
                  </label>
                  <input
                    type="text"
                    value={driverName}
                    onChange={(e) => setDriverName(e.target.value)}
                    className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.driverMobile}
                  </label>
                  <input
                    type="tel"
                    value={driverMobile}
                    onChange={(e) => setDriverMobile(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.bags} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={liftBags}
                    onChange={(e) => setLiftBags(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.weightQtl} *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={liftWeightQtl}
                    onChange={(e) => setLiftWeightQtl(e.target.value)}
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                    {lt.shortageQtl}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={shortageQtl}
                    onChange={(e) => setShortageQtl(e.target.value)}
                    placeholder="0.00"
                    className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              {exceedsBoliBalance && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-xs font-semibold text-amber-800">
                  {lt.exceedWarning} ({selectedModalMetrics.balanceQtl.toFixed(2)} {lt.todayQtl})
                </div>
              )}

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {lt.destination}
                </label>
                <input
                  type="text"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              {/* Optional Transport Charges */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="text-xs font-bold text-slate-700">{lt.transportSection}</div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {lt.selectTransporter}
                    </label>
                    <select
                      value={transporterId}
                      onChange={(e) => handleSelectTransporterInModal(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    >
                      <option value="">— {lt.transporter} —</option>
                      {activeTransporters.map((tr) => (
                        <option key={tr.id} value={tr.id}>
                          {tr.name} {tr.mobile ? `(${tr.mobile})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {lt.transporterName}
                    </label>
                    <input
                      type="text"
                      value={transporterName}
                      onChange={(e) => {
                        setTransporterName(e.target.value);
                        if (!e.target.value.trim()) setTransporterId('');
                      }}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {lt.transportAmount}
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={transportAmount}
                      onChange={(e) => setTransportAmount(e.target.value)}
                      placeholder="0"
                      className="font-mono-num min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {lt.paidBy}
                    </label>
                    <select
                      value={transportPaidBy}
                      onChange={(e) => setTransportPaidBy(e.target.value as TransportPaidBy)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    >
                      <option value="buyer">{lt.paidByBuyer}</option>
                      <option value="firm">{lt.paidByFirm}</option>
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      {lt.paymentStatus}
                    </label>
                    <select
                      value={transportPayStatus}
                      onChange={(e) =>
                        setTransportPayStatus(e.target.value as TransportPaymentStatus)
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                    >
                      <option value="unpaid">{lt.transportUnpaid}</option>
                      <option value="paid">{lt.transportPaid}</option>
                    </select>
                  </div>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {lt.remarks}
                </label>
                <input
                  type="text"
                  value={liftRemarks}
                  onChange={(e) => setLiftRemarks(e.target.value)}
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
                  disabled={saving}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TRANSPORTER ADD / EDIT MODAL */}
      {transporterModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTransporter ? lt.editTransporter : lt.addTransporter}
              </h2>
              <button
                type="button"
                onClick={() => setTransporterModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {trError && (
              <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700">
                {trError}
              </div>
            )}

            <form onSubmit={handleSaveTransporter} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {lt.transporterName} *
                </label>
                <input
                  type="text"
                  required
                  value={trName}
                  onChange={(e) => setTrName(e.target.value)}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {lt.transporterMobile}
                </label>
                <input
                  type="tel"
                  value={trMobile}
                  onChange={(e) => setTrMobile(e.target.value)}
                  className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setTransporterModalOpen(false)}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={trSaving}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {trSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
