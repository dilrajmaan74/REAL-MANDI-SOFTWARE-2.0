import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Edit3,
  Loader2,
  Plus,
  Power,
  Search,
  Trash2,
  Unlink,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  createPartialAadhaarNote,
  formatAadhaarForEditForm,
  formatAadhaarInput,
  formatMaskedAadhaar,
  getPartialAadhaarLast4,
  validateAadhaarInput,
} from '../lib/aadhaar';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  formatBankAndBranch,
  isValidIfscFormat,
  lookupIfsc,
  normalizeIfscInput,
} from '../lib/ifsc';
import {
  getLinkedPartiesForMain,
  getMainKisans,
  getRelationLabel,
  LINKED_RELATIONS,
} from '../lib/linkedParties';
import {estimateDataUrlBytes} from '../lib/photoUtils';
import {KisanAvatar} from './KisanAvatar';
import {KisanPhotoField, type StagedKisanPhoto} from './KisanPhotoField';
import type {
  Boli,
  Firm,
  FirmSettings,
  JForm,
  Kisan,
  KisanPayment,
  Lang,
  LinkedRelation,
} from '../types/mandi';

interface KisanViewProps {
  lang: Lang;
  activeFirm: Firm;
  settings: FirmSettings | null;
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

function getNextLinkedCode(mainKisan: Kisan, allKisans: Kisan[]): string {
  const prefix = `${mainKisan.code}-P`;
  let maxNum = 0;
  for (const k of allKisans) {
    if (k.main_kisan_id === mainKisan.id || (k.code || '').startsWith(prefix)) {
      const match = /-P(\d+)$/i.exec(k.code || '');
      if (match) {
        const n = Number(match[1]);
        if (Number.isFinite(n) && n > maxNum) maxNum = n;
      } else {
        maxNum = Math.max(maxNum, 1);
      }
    }
  }
  return `${prefix}${maxNum + 1}`;
}

export const KisanView: React.FC<KisanViewProps> = ({lang, activeFirm, settings}) => {
  const t = TEXT[lang];
  const kt = t.kisan;
  const defaultInterest = Number(settings?.default_interest_rate_monthly ?? 1.5);

  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [photoMap, setPhotoMap] = useState<Map<string, string>>(() => new Map());
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [expandedMainIds, setExpandedMainIds] = useState<Record<string, boolean>>({});

  // Main Kisan modal
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Kisan | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [code, setCode] = useState('K001');
  const [name, setName] = useState('');
  const [fatherName, setFatherName] = useState('');
  const [village, setVillage] = useState('');
  const [mobile, setMobile] = useState('');
  const [aadhaarNo, setAadhaarNo] = useState('');
  const [aadhaarPartialLast4, setAadhaarPartialLast4] = useState('');
  const [bankAccount, setBankAccount] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [bankName, setBankName] = useState('');
  const [branch, setBranch] = useState('');
  const [bankCity, setBankCity] = useState('');
  const [ifscStatus, setIfscStatus] = useState<
    'idle' | 'loading' | 'found' | 'invalid_format' | 'not_found' | 'offline'
  >('idle');
  const ifscAbortRef = useRef<AbortController | null>(null);
  const [interestRate, setInterestRate] = useState(String(defaultInterest));
  const [creditLimit, setCreditLimit] = useState('0');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [isActive, setIsActive] = useState(true);
  const [stagedPhoto, setStagedPhoto] = useState<StagedKisanPhoto | null>(null);

  // Linked Party modal
  const [lpModalOpen, setLpModalOpen] = useState(false);
  const [lpMainKisan, setLpMainKisan] = useState<Kisan | null>(null);
  const [lpEditing, setLpEditing] = useState<Kisan | null>(null);
  const [lpName, setLpName] = useState('');
  const [lpFatherName, setLpFatherName] = useState('');
  const [lpVillage, setLpVillage] = useState('');
  const [lpMobile, setLpMobile] = useState('');
  const [lpAadhaar, setLpAadhaar] = useState('');
  const [lpAadhaarPartialLast4, setLpAadhaarPartialLast4] = useState('');
  const [lpBankAccount, setLpBankAccount] = useState('');
  const [lpIfsc, setLpIfsc] = useState('');
  const [lpBankName, setLpBankName] = useState('');
  const [lpBranch, setLpBranch] = useState('');
  const [lpBankCity, setLpBankCity] = useState('');
  const [lpIfscStatus, setLpIfscStatus] = useState<
    'idle' | 'loading' | 'found' | 'invalid_format' | 'not_found' | 'offline'
  >('idle');
  const lpIfscAbortRef = useRef<AbortController | null>(null);
  const [lpRelation, setLpRelation] = useState<LinkedRelation>('brother');
  const [lpRemarks, setLpRemarks] = useState('');
  const [lpSaving, setLpSaving] = useState(false);
  const [lpError, setLpError] = useState<string | null>(null);
  const [lpStagedPhoto, setLpStagedPhoto] = useState<StagedKisanPhoto | null>(null);

  // Unlink confirmation modal
  const [unlinkTarget, setUnlinkTarget] = useState<Kisan | null>(null);
  const [unlinkHasRecords, setUnlinkHasRecords] = useState(false);
  const [unlinkChecking, setUnlinkChecking] = useState(false);
  const [unlinking, setUnlinking] = useState(false);

  const loadKisans = useCallback(async () => {
    setLoading(true);
    try {
      const [rows, photos] = await Promise.all([
        db.list<Kisan>('kisan', activeFirm.id),
        db.getPhotoMap(activeFirm.id),
      ]);
      setKisans(rows);
      setPhotoMap(photos);
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadKisans();
  }, [loadKisans]);

  const mainKisans = useMemo(() => getMainKisans(kisans), [kisans]);

  const linkedByMainId = useMemo(() => {
    const map = new Map<string, Kisan[]>();
    for (const main of mainKisans) {
      map.set(main.id, getLinkedPartiesForMain(kisans, main.id));
    }
    return map;
  }, [kisans, mainKisans]);

  const toggleExpanded = (mainId: string) => {
    setExpandedMainIds((prev) => ({...prev, [mainId]: !prev[mainId]}));
  };

  useEffect(() => {
    return () => {
      ifscAbortRef.current?.abort();
      lpIfscAbortRef.current?.abort();
    };
  }, []);

  const runMainIfscLookup = useCallback(async (code: string) => {
    ifscAbortRef.current?.abort();
    if (code.length < 11) {
      setIfscStatus('idle');
      return;
    }
    if (!isValidIfscFormat(code)) {
      setBankName('');
      setBranch('');
      setBankCity('');
      setIfscStatus('invalid_format');
      return;
    }
    const controller = new AbortController();
    ifscAbortRef.current = controller;
    setIfscStatus('loading');
    try {
      const res = await lookupIfsc(code, controller.signal);
      if (controller.signal.aborted) return;
      if (res.status === 'found') {
        setBankName(res.data.bank_name);
        setBranch(res.data.branch);
        setBankCity(res.data.bank_city);
        setIfscStatus('found');
      } else if (res.status === 'not_found') {
        setBankName('');
        setBranch('');
        setBankCity('');
        setIfscStatus('not_found');
      } else if (res.status === 'invalid_format') {
        setBankName('');
        setBranch('');
        setBankCity('');
        setIfscStatus('invalid_format');
      } else {
        setIfscStatus('offline');
      }
    } catch {
      if (!controller.signal.aborted) {
        setIfscStatus('offline');
      }
    }
  }, []);

  const handleMainIfscChange = (raw: string) => {
    const code = normalizeIfscInput(raw);
    setIfsc(code);
    if (code.length < 11) {
      ifscAbortRef.current?.abort();
      setIfscStatus('idle');
      setBankName('');
      setBranch('');
      setBankCity('');
      return;
    }
    void runMainIfscLookup(code);
  };

  const runLpIfscLookup = useCallback(async (code: string) => {
    lpIfscAbortRef.current?.abort();
    if (code.length < 11) {
      setLpIfscStatus('idle');
      return;
    }
    if (!isValidIfscFormat(code)) {
      setLpBankName('');
      setLpBranch('');
      setLpBankCity('');
      setLpIfscStatus('invalid_format');
      return;
    }
    const controller = new AbortController();
    lpIfscAbortRef.current = controller;
    setLpIfscStatus('loading');
    try {
      const res = await lookupIfsc(code, controller.signal);
      if (controller.signal.aborted) return;
      if (res.status === 'found') {
        setLpBankName(res.data.bank_name);
        setLpBranch(res.data.branch);
        setLpBankCity(res.data.bank_city);
        setLpIfscStatus('found');
      } else if (res.status === 'not_found') {
        setLpBankName('');
        setLpBranch('');
        setLpBankCity('');
        setLpIfscStatus('not_found');
      } else if (res.status === 'invalid_format') {
        setLpBankName('');
        setLpBranch('');
        setLpBankCity('');
        setLpIfscStatus('invalid_format');
      } else {
        setLpIfscStatus('offline');
      }
    } catch {
      if (!controller.signal.aborted) {
        setLpIfscStatus('offline');
      }
    }
  }, []);

  const handleLpIfscChange = (raw: string) => {
    const code = normalizeIfscInput(raw);
    setLpIfsc(code);
    if (code.length < 11) {
      lpIfscAbortRef.current?.abort();
      setLpIfscStatus('idle');
      setLpBankName('');
      setLpBranch('');
      setLpBankCity('');
      return;
    }
    void runLpIfscLookup(code);
  };

  const openAddForm = async () => {
    ifscAbortRef.current?.abort();
    setError(null);
    setEditing(null);
    const allIncludingDeleted = await db.list<Kisan>('kisan', activeFirm.id, {
      includeDeleted: true,
    });
    setCode(getNextKisanCode(allIncludingDeleted));
    setName('');
    setFatherName('');
    setVillage('');
    setMobile('');
    setAadhaarNo('');
    setAadhaarPartialLast4('');
    setBankAccount('');
    setIfsc('');
    setBankName('');
    setBranch('');
    setBankCity('');
    setIfscStatus('idle');
    setInterestRate(String(defaultInterest));
    setCreditLimit('0');
    setOpeningBalance('0');
    setIsActive(true);
    setStagedPhoto(null);
    setFormOpen(true);
  };

  const openEditForm = (k: Kisan) => {
    ifscAbortRef.current?.abort();
    setError(null);
    setEditing(k);
    setCode(k.code);
    setName(k.name);
    setFatherName(k.father_name);
    setVillage(k.village);
    setMobile(k.mobile);
    setAadhaarNo(formatAadhaarForEditForm(k.aadhaar_no));
    setAadhaarPartialLast4(getPartialAadhaarLast4(k.aadhaar_no));
    setBankAccount(k.bank_account);
    const normIfsc = normalizeIfscInput(k.ifsc || '');
    setIfsc(normIfsc);
    setBankName(k.bank_name || '');
    setBranch(k.branch || '');
    setBankCity(k.bank_city || '');
    if (normIfsc.length === 11) {
      if (!isValidIfscFormat(normIfsc)) {
        setIfscStatus('invalid_format');
      } else if (k.bank_name) {
        setIfscStatus('found');
      } else {
        setIfscStatus('idle');
        void runMainIfscLookup(normIfsc);
      }
    } else if (k.bank_name || k.branch) {
      setIfscStatus('offline');
    } else {
      setIfscStatus('idle');
    }
    setInterestRate(String(k.interest_rate_monthly));
    setCreditLimit(String(k.credit_limit));
    setOpeningBalance(String(k.opening_balance));
    setIsActive(k.is_active);
    const existingUrl = photoMap.get(k.id);
    setStagedPhoto(
      existingUrl
        ? {
            dataUrl: existingUrl,
            byteSize: estimateDataUrlBytes(existingUrl),
            width: 400,
            height: 400,
          }
        : null
    );
    void db.getPhoto(k.id).then((rec) => {
      if (rec) {
        setStagedPhoto({
          dataUrl: rec.data_url,
          byteSize: rec.byte_size,
          width: rec.width,
          height: rec.height,
        });
      }
    });
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(lang === 'pa' ? 'ਕਿਸਾਨ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Kisan name is required.');
      return;
    }

    const aadhaarCheck = validateAadhaarInput(aadhaarNo);
    if (!aadhaarCheck.valid) {
      setError(kt.aadhaarInvalidErr);
      return;
    }
    const finalAadhaarNo = aadhaarCheck.digits
      ? aadhaarCheck.digits
      : aadhaarPartialLast4
        ? createPartialAadhaarNote(aadhaarPartialLast4)
        : '';

    const cleanIfsc = normalizeIfscInput(ifsc);
    if (cleanIfsc.length > 0 && !isValidIfscFormat(cleanIfsc)) {
      setError(kt.ifscInvalidFormat);
      return;
    }
    if (ifscStatus === 'not_found') {
      setError(kt.ifscNotFound);
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await db.save<Kisan>('kisan', {
        id: editing?.id,
        firm_id: activeFirm.id,
        kind: 'main',
        code: code.trim() || 'K001',
        name: trimmedName,
        father_name: fatherName.trim(),
        village: village.trim(),
        mobile: mobile.trim(),
        aadhaar_no: finalAadhaarNo,
        bank_account: bankAccount.trim(),
        ifsc: cleanIfsc,
        bank_name: bankName.trim(),
        branch: branch.trim(),
        bank_city: bankCity.trim(),
        interest_rate_monthly: Math.max(0, Number(interestRate) || 0),
        credit_limit: Math.max(0, Number(creditLimit) || 0),
        opening_balance: Number(openingBalance) || 0,
        is_active: isActive,
      });
      if (stagedPhoto) {
        await db.savePhoto(saved.id, activeFirm.id, stagedPhoto.dataUrl, {
          byteSize: stagedPhoto.byteSize,
          width: stagedPhoto.width,
          height: stagedPhoto.height,
        });
      } else if (editing) {
        await db.deletePhoto(saved.id);
      }
      setFormOpen(false);
      await loadKisans();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save kisan');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (k: Kisan) => {
    await db.save<Kisan>('kisan', {
      ...k,
      firm_id: activeFirm.id,
      is_active: !k.is_active,
    });
    await loadKisans();
  };

  const handleSoftDelete = async (k: Kisan) => {
    await db.remove('kisan', k.id);
    await loadKisans();
  };

  // --- Linked Party Modal Handlers ---
  const openAddLinkedParty = (main: Kisan) => {
    lpIfscAbortRef.current?.abort();
    setLpError(null);
    setLpMainKisan(main);
    setLpEditing(null);
    setLpName('');
    setLpFatherName(main.father_name || '');
    setLpVillage(main.village || '');
    setLpMobile('');
    setLpAadhaar('');
    setLpAadhaarPartialLast4('');
    setLpBankAccount('');
    setLpIfsc('');
    setLpBankName('');
    setLpBranch('');
    setLpBankCity('');
    setLpIfscStatus('idle');
    setLpRelation('brother');
    setLpRemarks('');
    setLpStagedPhoto(null);
    setExpandedMainIds((prev) => ({...prev, [main.id]: true}));
    setLpModalOpen(true);
  };

  const openEditLinkedParty = (main: Kisan, lp: Kisan) => {
    lpIfscAbortRef.current?.abort();
    setLpError(null);
    setLpMainKisan(main);
    setLpEditing(lp);
    setLpName(lp.name);
    setLpFatherName(lp.father_name);
    setLpVillage(lp.village);
    setLpMobile(lp.mobile);
    setLpAadhaar(formatAadhaarForEditForm(lp.aadhaar_no));
    setLpAadhaarPartialLast4(getPartialAadhaarLast4(lp.aadhaar_no));
    setLpBankAccount(lp.bank_account);
    const normIfsc = normalizeIfscInput(lp.ifsc || '');
    setLpIfsc(normIfsc);
    setLpBankName(lp.bank_name || '');
    setLpBranch(lp.branch || '');
    setLpBankCity(lp.bank_city || '');
    if (normIfsc.length === 11) {
      if (!isValidIfscFormat(normIfsc)) {
        setLpIfscStatus('invalid_format');
      } else if (lp.bank_name) {
        setLpIfscStatus('found');
      } else {
        setLpIfscStatus('idle');
        void runLpIfscLookup(normIfsc);
      }
    } else if (lp.bank_name || lp.branch) {
      setLpIfscStatus('offline');
    } else {
      setLpIfscStatus('idle');
    }
    setLpRelation(lp.relation || 'brother');
    setLpRemarks(lp.remarks || '');
    const existingUrl = photoMap.get(lp.id);
    setLpStagedPhoto(
      existingUrl
        ? {
            dataUrl: existingUrl,
            byteSize: estimateDataUrlBytes(existingUrl),
            width: 400,
            height: 400,
          }
        : null
    );
    void db.getPhoto(lp.id).then((rec) => {
      if (rec) {
        setLpStagedPhoto({
          dataUrl: rec.data_url,
          byteSize: rec.byte_size,
          width: rec.width,
          height: rec.height,
        });
      }
    });
    setLpModalOpen(true);
  };

  const handleSaveLinkedParty = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lpMainKisan) return;
    const trimmedName = lpName.trim();
    if (!trimmedName) {
      setLpError(lang === 'pa' ? 'ਪਾਰਟੀ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Party name is required.');
      return;
    }

    const aadhaarCheck = validateAadhaarInput(lpAadhaar);
    if (!aadhaarCheck.valid) {
      setLpError(kt.aadhaarInvalidErr);
      return;
    }
    const finalLpAadhaar = aadhaarCheck.digits
      ? aadhaarCheck.digits
      : lpAadhaarPartialLast4
        ? createPartialAadhaarNote(lpAadhaarPartialLast4)
        : '';

    const cleanIfsc = normalizeIfscInput(lpIfsc);
    if (cleanIfsc.length > 0 && !isValidIfscFormat(cleanIfsc)) {
      setLpError(kt.ifscInvalidFormat);
      return;
    }
    if (lpIfscStatus === 'not_found') {
      setLpError(kt.ifscNotFound);
      return;
    }

    setLpSaving(true);
    setLpError(null);
    try {
      const allIncludingDeleted = await db.list<Kisan>('kisan', activeFirm.id, {
        includeDeleted: true,
      });
      const partyCode = lpEditing?.code || getNextLinkedCode(lpMainKisan, allIncludingDeleted);

      const savedLp = await db.save<Kisan>('kisan', {
        id: lpEditing?.id,
        firm_id: activeFirm.id,
        kind: 'linked',
        main_kisan_id: lpMainKisan.id,
        relation: lpRelation,
        remarks: lpRemarks.trim(),
        code: partyCode,
        name: trimmedName,
        father_name: lpFatherName.trim(),
        village: lpVillage.trim(),
        mobile: lpMobile.trim(),
        aadhaar_no: finalLpAadhaar,
        bank_account: lpBankAccount.trim(),
        ifsc: cleanIfsc,
        bank_name: lpBankName.trim(),
        branch: lpBranch.trim(),
        bank_city: lpBankCity.trim(),
        interest_rate_monthly: 0,
        credit_limit: 0,
        opening_balance: 0,
        is_active: true,
      });
      if (lpStagedPhoto) {
        await db.savePhoto(savedLp.id, activeFirm.id, lpStagedPhoto.dataUrl, {
          byteSize: lpStagedPhoto.byteSize,
          width: lpStagedPhoto.width,
          height: lpStagedPhoto.height,
        });
      } else if (lpEditing) {
        await db.deletePhoto(savedLp.id);
      }
      setLpModalOpen(false);
      await loadKisans();
    } catch (err) {
      setLpError(err instanceof Error ? err.message : 'Failed to save linked party');
    } finally {
      setLpSaving(false);
    }
  };

  const requestUnlinkParty = async (lp: Kisan) => {
    setUnlinkTarget(lp);
    setUnlinkHasRecords(false);
    setUnlinkChecking(true);
    try {
      const [boliRows, jformRows, payRows] = await Promise.all([
        db.list<Boli>('boli', activeFirm.id, {seasonYear: 'ALL'}),
        db.list<JForm>('jforms', activeFirm.id, {seasonYear: 'ALL'}),
        db.list<KisanPayment>('kisan_payments', activeFirm.id, {seasonYear: 'ALL'}),
      ]);
      const hasRecords =
        boliRows.some((b) => b.party_kisan_id === lp.id || b.kisan_id === lp.id) ||
        jformRows.some((jf) => jf.party_kisan_id === lp.id || jf.kisan_id === lp.id) ||
        payRows.some((p) => p.payee_kisan_id === lp.id || p.kisan_id === lp.id);
      setUnlinkHasRecords(hasRecords);
    } finally {
      setUnlinkChecking(false);
    }
  };

  const confirmUnlinkParty = async () => {
    if (!unlinkTarget) return;
    setUnlinking(true);
    try {
      await db.remove('kisan', unlinkTarget.id);
      setUnlinkTarget(null);
      await loadKisans();
    } finally {
      setUnlinking(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mainKisans.filter((k) => {
      if (statusFilter === 'active' && !k.is_active) return false;
      if (statusFilter === 'inactive' && k.is_active) return false;
      if (!q) return true;
      const matchesMain =
        k.name.toLowerCase().includes(q) ||
        k.village.toLowerCase().includes(q) ||
        k.mobile.toLowerCase().includes(q) ||
        k.code.toLowerCase().includes(q);
      if (matchesMain) return true;
      const lps = linkedByMainId.get(k.id) || [];
      return lps.some(
        (lp) =>
          lp.name.toLowerCase().includes(q) ||
          lp.mobile.toLowerCase().includes(q) ||
          lp.village.toLowerCase().includes(q)
      );
    });
  }, [mainKisans, linkedByMainId, search, statusFilter]);

  const renderLinkedPartiesSection = (main: Kisan, linkedParties: Kisan[]) => (
    <div className="mt-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-bold text-slate-700">
          {kt.linkedParties} ({linkedParties.length})
        </div>
        <button
          type="button"
          onClick={() => openAddLinkedParty(main)}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-[#166534] bg-white px-2.5 py-1 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{kt.addLinkedParty.replace(/^\+\s*/, '')}</span>
        </button>
      </div>

      {linkedParties.length === 0 ? (
        <div className="mt-2 text-xs text-slate-500">{kt.noLinkedParties}</div>
      ) : (
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {linkedParties.map((lp) => (
            <div
              key={lp.id}
              className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white p-2.5"
            >
              <div className="flex min-w-0 items-start gap-2.5">
                <KisanAvatar
                  name={lp.name}
                  photoUrl={photoMap.get(lp.id)}
                  subtitle={`${getRelationLabel(lp.relation, lang)} · ${main.name}`}
                  size="sm"
                  lang={lang}
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-bold text-slate-900">{lp.name}</span>
                    <span className="rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-[#166534]">
                      {getRelationLabel(lp.relation, lang)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs text-slate-600">
                    {lp.father_name ? `${lp.father_name}` : ''}
                    {lp.father_name && lp.village ? ' · ' : ''}
                    {lp.village || ''}
                    {lp.mobile ? ` · ${lp.mobile}` : ''}
                  </div>
                  {(() => {
                    const maskedLpAadhaar = formatMaskedAadhaar(lp.aadhaar_no);
                    if (!lp.bank_account && !lp.ifsc && !maskedLpAadhaar && !lp.bank_name) {
                      return null;
                    }
                    return (
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        <div className="font-mono-num">
                          {lp.bank_account ? `A/c ${lp.bank_account}` : ''}
                          {lp.ifsc ? ` (${lp.ifsc})` : ''}
                          {maskedLpAadhaar ? ` · ${maskedLpAadhaar}` : ''}
                        </div>
                        {formatBankAndBranch(lp) && (
                          <div className="text-slate-600">{formatBankAndBranch(lp)}</div>
                        )}
                      </div>
                    );
                  })()}
                  {lp.remarks && <div className="mt-0.5 text-[11px] text-slate-500">{lp.remarks}</div>}
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditLinkedParty(main, lp)}
                  title={kt.editLinkedParty}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-[#166534] hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => requestUnlinkParty(lp)}
                  title={kt.unlinkParty}
                  className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-red-700 hover:bg-red-50"
                >
                  <Unlink className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{kt.title}</h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {t.cropSelector.allCrops}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {activeFirm.name} · {kt.countLabel}:{' '}
            <span className="font-mono-num font-semibold text-slate-700">{mainKisans.length}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
        >
          <UserPlus className="h-5 w-5" />
          <span>{kt.add}</span>
        </button>
      </div>

      {/* Search & Status Filter */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={kt.searchPlaceholder}
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
          />
        </div>

        <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 shrink-0">
          {(['all', 'active', 'inactive'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setStatusFilter(tab)}
              className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                statusFilter === tab
                  ? 'bg-white text-[#166534] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab === 'all' ? kt.all : tab === 'active' ? kt.activeOnly : kt.inactiveOnly}
            </button>
          ))}
        </div>
      </div>

      {/* Empty State */}
      {!loading && filtered.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
            <Users className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">{kt.emptyTitle}</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">{kt.emptyDesc}</p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d]"
          >
            <Plus className="h-4 w-4" />
            <span>{kt.add}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Mobile-Friendly Card List */}
          <div className="space-y-3 md:hidden">
            {filtered.map((k) => {
              const linkedParties = linkedByMainId.get(k.id) || [];
              return (
                <div
                  key={k.id}
                  className={`rounded-2xl border bg-white p-4 ${
                    k.is_active ? 'border-slate-200' : 'border-slate-200 bg-slate-50/70 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <KisanAvatar
                        name={k.name}
                        photoUrl={photoMap.get(k.id)}
                        subtitle={`${k.code}${k.village ? ` · ${k.village}` : ''}`}
                        size="md"
                        lang={lang}
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-num font-bold text-[#166534]">{k.code}</span>
                          <span aria-hidden="true">·</span>
                          <span>{k.is_active ? t.active : t.inactive}</span>
                        </div>
                        <h3 className="mt-0.5 truncate text-base font-bold text-slate-900">{k.name}</h3>
                        <div className="mt-0.5 text-xs text-slate-600">
                          {k.father_name ? `${k.father_name}` : ''}
                          {k.father_name && k.village ? ' · ' : ''}
                          {k.village || ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-mono-num text-sm font-bold text-slate-900">
                        {formatINR(k.opening_balance)}
                      </div>
                      <div className="font-mono-num text-xs text-slate-500">
                        {k.interest_rate_monthly}% / mo
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600">
                    {k.mobile && <span className="font-mono-num">{k.mobile}</span>}
                    {formatMaskedAadhaar(k.aadhaar_no) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">{formatMaskedAadhaar(k.aadhaar_no)}</span>
                      </>
                    )}
                    {k.credit_limit > 0 && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-num">
                          {kt.creditLimit}: {formatINR(k.credit_limit, false)}
                        </span>
                      </>
                    )}
                    {formatBankAndBranch(k) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-slate-700">{formatBankAndBranch(k)}</span>
                      </>
                    )}
                  </div>

                  {renderLinkedPartiesSection(k, linkedParties)}

                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => openEditForm(k)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Edit3 className="h-4 w-4 text-[#166534]" />
                      <span>{kt.edit.split(' ')[0]}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleActive(k)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Power className="h-4 w-4" />
                      <span>{k.is_active ? kt.deactivate : kt.activate}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSoftDelete(k)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    >
                      <Trash2 className="h-4 w-4" />
                      <span>{kt.deleteLabel}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Searchable Table */}
          <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                    <th className="py-3.5 pl-5 pr-3">{kt.code}</th>
                    <th className="py-3.5 px-3">{kt.name}</th>
                    <th className="py-3.5 px-3">{kt.village}</th>
                    <th className="py-3.5 px-3">{kt.mobile}</th>
                    <th className="py-3.5 px-3 text-right">{kt.interestMonthly}</th>
                    <th className="py-3.5 px-3 text-right">{kt.openingBalance}</th>
                    <th className="py-3.5 px-3">{kt.linkedParties}</th>
                    <th className="py-3.5 px-3">{kt.status}</th>
                    <th className="py-3.5 pl-3 pr-5 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filtered.map((k) => {
                    const linkedParties = linkedByMainId.get(k.id) || [];
                    const isExpanded = Boolean(expandedMainIds[k.id] || linkedParties.length > 0 && search.trim());
                    return (
                      <React.Fragment key={k.id}>
                        <tr
                          className={`hover:bg-slate-50 ${k.is_active ? '' : 'bg-slate-50/60 opacity-75'}`}
                        >
                          <td className="font-mono-num py-3.5 pl-5 pr-3 font-bold text-[#166534]">
                            {k.code}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-2.5">
                              <KisanAvatar
                                name={k.name}
                                photoUrl={photoMap.get(k.id)}
                                subtitle={`${k.code}${k.village ? ` · ${k.village}` : ''}`}
                                size="sm"
                                lang={lang}
                              />
                              <div className="min-w-0">
                                <div className="font-semibold text-slate-900">{k.name}</div>
                                <div className="text-xs text-slate-500">
                                  {k.father_name || '—'}
                                  {formatMaskedAadhaar(k.aadhaar_no)
                                    ? ` · ${formatMaskedAadhaar(k.aadhaar_no)}`
                                    : ''}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-slate-700">{k.village || '—'}</td>
                          <td className="font-mono-num py-3.5 px-3 text-slate-700">
                            {k.mobile || '—'}
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right text-slate-700">
                            {Number(k.interest_rate_monthly).toFixed(2)}%
                          </td>
                          <td className="font-mono-num py-3.5 px-3 text-right font-semibold text-slate-900">
                            {formatINR(k.opening_balance)}
                          </td>
                          <td className="py-3.5 px-3">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => toggleExpanded(k.id)}
                                className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                              >
                                <Users className="h-3.5 w-3.5 text-[#166534]" />
                                <span className="font-mono-num">{linkedParties.length}</span>
                                {isExpanded ? (
                                  <ChevronUp className="h-3.5 w-3.5 text-slate-500" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5 text-slate-500" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() => openAddLinkedParty(k)}
                                title={kt.addLinkedParty}
                                className="flex h-[34px] w-[34px] items-center justify-center rounded-lg border border-[#166534]/40 bg-emerald-50 text-[#166534] hover:bg-emerald-100"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`text-xs font-semibold ${
                                k.is_active ? 'text-[#166534]' : 'text-slate-500'
                              }`}
                            >
                              {k.is_active ? t.active : t.inactive}
                            </span>
                            <div className="font-mono-num text-[11px] text-slate-400">
                              {formatDateIN(k.created_at)}
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditForm(k)}
                                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                              >
                                {kt.edit.split(' ')[0]}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleActive(k)}
                                className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                              >
                                {k.is_active ? kt.deactivate : kt.activate}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleSoftDelete(k)}
                                aria-label={kt.deleteLabel}
                                className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                        {isExpanded && (
                          <tr className="bg-slate-50/50">
                            <td colSpan={9} className="px-5 pb-4 pt-1">
                              {renderLinkedPartiesSection(k, linkedParties)}
                            </td>
                          </tr>
                        )}
                      </React.Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Add / Edit Main Kisan Modal Form */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editing ? kt.edit : kt.add}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {activeFirm.name} · <span className="font-mono-num font-bold">{code}</span>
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
              <KisanPhotoField
                lang={lang}
                name={name || code}
                value={stagedPhoto}
                onChange={setStagedPhoto}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.code}
                  </label>
                  <input
                    type="text"
                    readOnly
                    value={code}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-200 bg-slate-50 px-4 text-base font-bold text-[#166534]"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.name} *
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={lang === 'pa' ? 'ਹਰਜੀਤ ਸਿੰਘ' : 'Harjit Singh'}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.fatherName}
                  </label>
                  <input
                    type="text"
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder={lang === 'pa' ? 'ਬਲਦੇਵ ਸਿੰਘ' : 'Baldev Singh'}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.village}
                  </label>
                  <input
                    type="text"
                    value={village}
                    onChange={(e) => setVillage(e.target.value)}
                    placeholder={lang === 'pa' ? 'ਭਦੌੜ' : 'Bhadaur'}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.mobile}
                  </label>
                  <input
                    type="tel"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="9876543210"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.aadhaarNo}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={aadhaarNo}
                    onChange={(e) => setAadhaarNo(formatAadhaarInput(e.target.value))}
                    placeholder="1234 5678 9012"
                    className={`font-mono-num min-h-[48px] w-full rounded-xl border px-4 text-base text-slate-900 focus:outline-none focus:ring-2 ${
                      aadhaarNo.trim() && !validateAadhaarInput(aadhaarNo).valid
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                        : 'border-slate-300 focus:border-[#166534] focus:ring-[#166534]/20'
                    }`}
                  />
                  {aadhaarNo.trim() && !validateAadhaarInput(aadhaarNo).valid && (
                    <p className="mt-1 text-xs font-medium text-red-700">
                      {kt.aadhaarInvalidErr}
                    </p>
                  )}
                  {!aadhaarNo.trim() && aadhaarPartialLast4 && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                      <span>
                        {kt.aadhaarPartialNoteHint}{' '}
                        <span className="font-mono-num font-semibold">
                          XXXX XXXX {aadhaarPartialLast4}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setAadhaarPartialLast4('')}
                        className="shrink-0 font-semibold text-amber-800 underline hover:text-amber-950"
                      >
                        {kt.aadhaarClearNoteBtn}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankAccount}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={bankAccount}
                    onChange={(e) => setBankAccount(e.target.value)}
                    placeholder="50100123456789"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.ifsc}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={11}
                      value={ifsc}
                      onChange={(e) => handleMainIfscChange(e.target.value)}
                      placeholder="SBIN0001234"
                      className={`font-mono-num min-h-[48px] w-full rounded-xl border px-4 pr-10 text-base uppercase text-slate-900 focus:outline-none focus:ring-2 ${
                        ifscStatus === 'invalid_format' || ifscStatus === 'not_found'
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#166534] focus:ring-[#166534]/20'
                      }`}
                    />
                    {ifscStatus === 'loading' && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#166534]" />
                    )}
                  </div>
                  {ifscStatus === 'loading' && (
                    <p className="mt-1 text-xs text-slate-500">{kt.ifscLookingUp}</p>
                  )}
                  {ifscStatus === 'invalid_format' && (
                    <p className="mt-1 text-xs font-medium text-red-600">{kt.ifscInvalidFormat}</p>
                  )}
                  {ifscStatus === 'not_found' && (
                    <p className="mt-1 text-xs font-medium text-red-600">{kt.ifscNotFound}</p>
                  )}
                  {ifscStatus === 'offline' && (
                    <p className="mt-1 text-xs font-medium text-amber-700">{kt.ifscOfflineManual}</p>
                  )}
                  {ifscStatus === 'found' && bankName && (
                    <p className="mt-1 text-xs font-medium text-[#166534]">{kt.ifscAutoFilledHint}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankName}
                  </label>
                  <input
                    type="text"
                    readOnly={ifscStatus !== 'offline'}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      ifscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.branch}
                  </label>
                  <input
                    type="text"
                    readOnly={ifscStatus !== 'offline'}
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      ifscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankCity}
                  </label>
                  <input
                    type="text"
                    readOnly={ifscStatus !== 'offline'}
                    value={bankCity}
                    onChange={(e) => setBankCity(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      ifscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.interestMonthly}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={interestRate}
                    onChange={(e) => setInterestRate(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.creditLimit}
                  </label>
                  <input
                    type="number"
                    step="100"
                    min="0"
                    value={creditLimit}
                    onChange={(e) => setCreditLimit(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.openingBalance}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(e.target.value)}
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>
              </div>

              <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                />
                <CheckCircle2 className="h-4 w-4 text-[#166534]" />
                <span>{t.active}</span>
              </label>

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
                  disabled={saving}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Linked Party Modal */}
      {lpModalOpen && lpMainKisan && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {lpEditing ? kt.editLinkedParty : kt.addLinkedParty.replace(/^\+\s*/, '')}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  {kt.mainKisanLabel}:{' '}
                  <span className="font-bold text-[#166534]">
                    {lpMainKisan.code} · {lpMainKisan.name}
                  </span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLpModalOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {lpError && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {lpError}
              </div>
            )}

            <form onSubmit={handleSaveLinkedParty} className="mt-5 space-y-4">
              <KisanPhotoField
                lang={lang}
                name={lpName || lpMainKisan.name}
                value={lpStagedPhoto}
                onChange={setLpStagedPhoto}
              />

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.name} *
                  </label>
                  <input
                    type="text"
                    required
                    value={lpName}
                    onChange={(e) => setLpName(e.target.value)}
                    placeholder={lang === 'pa' ? 'ਗੁਰਪ੍ਰੀਤ ਸਿੰਘ' : 'Gurpreet Singh'}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.relation} *
                  </label>
                  <select
                    value={lpRelation}
                    onChange={(e) => setLpRelation(e.target.value as LinkedRelation)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                  >
                    {LINKED_RELATIONS.map((rel) => (
                      <option key={rel} value={rel}>
                        {kt.relations[rel]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.fatherName}
                  </label>
                  <input
                    type="text"
                    value={lpFatherName}
                    onChange={(e) => setLpFatherName(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.village}
                  </label>
                  <input
                    type="text"
                    value={lpVillage}
                    onChange={(e) => setLpVillage(e.target.value)}
                    className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.mobile}
                  </label>
                  <input
                    type="tel"
                    value={lpMobile}
                    onChange={(e) => setLpMobile(e.target.value)}
                    placeholder="9876543210"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.aadhaarNo}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    maxLength={14}
                    value={lpAadhaar}
                    onChange={(e) => setLpAadhaar(formatAadhaarInput(e.target.value))}
                    placeholder="1234 5678 9012"
                    className={`font-mono-num min-h-[48px] w-full rounded-xl border px-4 text-base text-slate-900 focus:outline-none focus:ring-2 ${
                      lpAadhaar.trim() && !validateAadhaarInput(lpAadhaar).valid
                        ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                        : 'border-slate-300 focus:border-[#166534] focus:ring-[#166534]/20'
                    }`}
                  />
                  {lpAadhaar.trim() && !validateAadhaarInput(lpAadhaar).valid && (
                    <p className="mt-1 text-xs font-medium text-red-700">
                      {kt.aadhaarInvalidErr}
                    </p>
                  )}
                  {!lpAadhaar.trim() && lpAadhaarPartialLast4 && (
                    <div className="mt-1.5 flex items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-900">
                      <span>
                        {kt.aadhaarPartialNoteHint}{' '}
                        <span className="font-mono-num font-semibold">
                          XXXX XXXX {lpAadhaarPartialLast4}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => setLpAadhaarPartialLast4('')}
                        className="shrink-0 font-semibold text-amber-800 underline hover:text-amber-950"
                      >
                        {kt.aadhaarClearNoteBtn}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankAccount}
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={lpBankAccount}
                    onChange={(e) => setLpBankAccount(e.target.value)}
                    placeholder="50100123456789"
                    className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.ifsc}
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      maxLength={11}
                      value={lpIfsc}
                      onChange={(e) => handleLpIfscChange(e.target.value)}
                      placeholder="SBIN0001234"
                      className={`font-mono-num min-h-[48px] w-full rounded-xl border px-4 pr-10 text-base uppercase text-slate-900 focus:outline-none focus:ring-2 ${
                        lpIfscStatus === 'invalid_format' || lpIfscStatus === 'not_found'
                          ? 'border-red-400 focus:border-red-500 focus:ring-red-200'
                          : 'border-slate-300 focus:border-[#166534] focus:ring-[#166534]/20'
                      }`}
                    />
                    {lpIfscStatus === 'loading' && (
                      <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-[#166534]" />
                    )}
                  </div>
                  {lpIfscStatus === 'loading' && (
                    <p className="mt-1 text-xs text-slate-500">{kt.ifscLookingUp}</p>
                  )}
                  {lpIfscStatus === 'invalid_format' && (
                    <p className="mt-1 text-xs font-medium text-red-600">{kt.ifscInvalidFormat}</p>
                  )}
                  {lpIfscStatus === 'not_found' && (
                    <p className="mt-1 text-xs font-medium text-red-600">{kt.ifscNotFound}</p>
                  )}
                  {lpIfscStatus === 'offline' && (
                    <p className="mt-1 text-xs font-medium text-amber-700">{kt.ifscOfflineManual}</p>
                  )}
                  {lpIfscStatus === 'found' && lpBankName && (
                    <p className="mt-1 text-xs font-medium text-[#166534]">{kt.ifscAutoFilledHint}</p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankName}
                  </label>
                  <input
                    type="text"
                    readOnly={lpIfscStatus !== 'offline'}
                    value={lpBankName}
                    onChange={(e) => setLpBankName(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      lpIfscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.branch}
                  </label>
                  <input
                    type="text"
                    readOnly={lpIfscStatus !== 'offline'}
                    value={lpBranch}
                    onChange={(e) => setLpBranch(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      lpIfscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-sm font-medium text-slate-700">
                    {kt.bankCity}
                  </label>
                  <input
                    type="text"
                    readOnly={lpIfscStatus !== 'offline'}
                    value={lpBankCity}
                    onChange={(e) => setLpBankCity(e.target.value)}
                    placeholder="—"
                    className={`min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-sm focus:outline-none ${
                      lpIfscStatus === 'offline'
                        ? 'bg-white text-slate-900 focus:border-[#166534] focus:ring-2 focus:ring-[#166534]/20'
                        : 'bg-slate-50 text-slate-700'
                    }`}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {kt.remarks}
                </label>
                <input
                  type="text"
                  value={lpRemarks}
                  onChange={(e) => setLpRemarks(e.target.value)}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setLpModalOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={lpSaving}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {lpSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Unlink Modal */}
      {unlinkTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-5 shadow-xl">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-lg font-bold text-slate-900">{kt.unlinkConfirmTitle}</h3>
                <p className="mt-1 text-sm font-semibold text-slate-800">
                  {unlinkTarget.name} ({getRelationLabel(unlinkTarget.relation, lang)})
                </p>
                <p className="mt-2 text-sm text-slate-600">
                  {unlinkChecking
                    ? '...'
                    : unlinkHasRecords
                      ? kt.unlinkConfirmHasRecords
                      : kt.unlinkConfirmPlain}
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setUnlinkTarget(null)}
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                disabled={unlinking || unlinkChecking}
                onClick={confirmUnlinkParty}
                className="min-h-[44px] rounded-xl bg-red-700 px-4 py-2 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
              >
                {kt.confirmUnlinkBtn}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
