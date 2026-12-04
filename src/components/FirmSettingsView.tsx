import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  Building2,
  CheckCircle2,
  Download,
  Edit3,
  MessageCircle,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {getDefaultBagWeightKg} from '../lib/bagUtils';
import {db} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {
  DEFAULT_MESSAGE_TEMPLATES,
  DOC_TEMPLATE_KEYS,
  TEMPLATE_PLACEHOLDERS,
} from '../lib/templates';
import type {
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  LabourGroup,
  Lang,
  MessageTemplates,
  RokerAccount,
  UdhaarAllocationMode,
} from '../types/mandi';

interface FirmSettingsViewProps {
  lang: Lang;
  activeFirm: Firm;
  firms: Firm[];
  settings: FirmSettings | null;
  cropSettings: FirmCropSetting[];
  onSelectFirm: (firmId: string) => void;
  onAddFirm: () => void;
  onEditFirm: (firm: Firm) => void;
  onSettingsUpdated: () => Promise<void>;
  onBackupImported: () => Promise<void>;
}

const DEFAULT_CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];

export const FirmSettingsView: React.FC<FirmSettingsViewProps> = ({
  lang,
  activeFirm,
  firms,
  settings,
  cropSettings,
  onSelectFirm,
  onAddFirm,
  onEditFirm,
  onSettingsUpdated,
  onBackupImported,
}) => {
  const t = TEXT[lang];

  const [seasonYear, setSeasonYear] = useState(settings?.season_year || '2026-27');
  const [interestRate, setInterestRate] = useState(
    String(settings?.default_interest_rate_monthly ?? 1.5)
  );
  const [allocationMode, setAllocationMode] = useState<UdhaarAllocationMode>(
    settings?.udhaar_allocation_mode || 'interest_first'
  );
  const [freeDays, setFreeDays] = useState(String(settings?.udhaar_free_days ?? 0));
  const [showKisanPhotoOnSlips, setShowKisanPhotoOnSlips] = useState(
    Boolean(settings?.show_kisan_photo_on_slips)
  );
  const [rates, setRates] = useState<
    Record<CropCode, {commission: string; bagWeightKg: string; active: boolean}>
  >({
    kanak: {commission: '0', bagWeightKg: '50', active: true},
    jhona: {commission: '0', bagWeightKg: '37.5', active: true},
    makki: {commission: '0', bagWeightKg: '', active: true},
  });
  const [templates, setTemplates] = useState<MessageTemplates>({
    ...DEFAULT_MESSAGE_TEMPLATES,
  });

  const [saving, setSaving] = useState(false);
  const [savedBanner, setSavedBanner] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [firmSearch, setFirmSearch] = useState('');
  const [backupMessage, setBackupMessage] = useState<string | null>(null);

  // Roker Accounts state
  const [accounts, setAccounts] = useState<RokerAccount[]>([]);
  const [accModalOpen, setAccModalOpen] = useState(false);
  const [editingAcc, setEditingAcc] = useState<RokerAccount | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<'cash' | 'bank_upi'>('bank_upi');
  const [accOpening, setAccOpening] = useState('0');
  const [accSaving, setAccSaving] = useState(false);

  // Labour Groups state
  const [labourGroups, setLabourGroups] = useState<LabourGroup[]>([]);
  const [lgModalOpen, setLgModalOpen] = useState(false);
  const [editingLg, setEditingLg] = useState<LabourGroup | null>(null);
  const [lgName, setLgName] = useState('');
  const [lgRatePerBag, setLgRatePerBag] = useState('8');
  const [lgIsDefault, setLgIsDefault] = useState(false);
  const [lgIsActive, setLgIsActive] = useState(true);
  const [lgSaving, setLgSaving] = useState(false);

  const loadAccounts = useCallback(async () => {
    const [list, groupList] = await Promise.all([
      db.ensureRokerAccounts(activeFirm.id),
      db.list<LabourGroup>('labour_groups', activeFirm.id),
    ]);
    setAccounts(list);
    setLabourGroups(groupList);
  }, [activeFirm.id]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts]);

  useEffect(() => {
    setSeasonYear(settings?.season_year || '2026-27');
    setInterestRate(String(settings?.default_interest_rate_monthly ?? 1.5));
    setAllocationMode(settings?.udhaar_allocation_mode || 'interest_first');
    setFreeDays(String(settings?.udhaar_free_days ?? 0));
    setShowKisanPhotoOnSlips(Boolean(settings?.show_kisan_photo_on_slips));

    const nextRates: Record<
      CropCode,
      {commission: string; bagWeightKg: string; active: boolean}
    > = {
      kanak: {commission: '0', bagWeightKg: '50', active: true},
      jhona: {commission: '0', bagWeightKg: '37.5', active: true},
      makki: {commission: '0', bagWeightKg: '', active: true},
    };
    for (const row of cropSettings) {
      const bw =
        row.bag_weight_kg === undefined
          ? getDefaultBagWeightKg(row.crop_code)
          : row.bag_weight_kg;
      nextRates[row.crop_code] = {
        commission: String(row.commission_per_quintal ?? 0),
        bagWeightKg: bw !== null && bw > 0 ? String(bw) : '',
        active: row.is_active,
      };
    }
    setRates(nextRates);
    setTemplates({
      ...DEFAULT_MESSAGE_TEMPLATES,
      ...(settings?.message_templates || {}),
    });
  }, [activeFirm.id, settings, cropSettings]);

  const filteredFirms = useMemo(() => {
    const q = firmSearch.trim().toLowerCase();
    if (!q) return firms;
    return firms.filter(
      (f) =>
        f.name.toLowerCase().includes(q) ||
        f.license_no.toLowerCase().includes(q) ||
        f.mobile.toLowerCase().includes(q) ||
        f.address.toLowerCase().includes(q)
    );
  }, [firms, firmSearch]);

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedInterest = Math.max(0, Number(interestRate) || 0);
    setSaving(true);
    setSavedBanner(false);
    setError(null);

    try {
      await db.save<FirmSettings>('firm_settings', {
        id: settings?.id || `settings_${activeFirm.id}`,
        firm_id: activeFirm.id,
        season_year: seasonYear.trim() || '2026-27',
        default_interest_rate_monthly: parsedInterest,
        udhaar_allocation_mode: allocationMode,
        udhaar_free_days: Math.max(0, Math.round(Number(freeDays) || 0)),
        show_kisan_photo_on_slips: showKisanPhotoOnSlips,
        message_templates: templates,
      });

      for (const cropCode of DEFAULT_CROPS) {
        const existingCrop = cropSettings.find((c) => c.crop_code === cropCode);
        const rawBw = rates[cropCode].bagWeightKg.trim();
        const parsedBw = rawBw === '' ? null : Number(rawBw);
        await db.save<FirmCropSetting>('firm_crop_settings', {
          id: existingCrop?.id || `crop_${activeFirm.id}_${cropCode}`,
          firm_id: activeFirm.id,
          crop_code: cropCode,
          commission_per_quintal: Math.max(0, Number(rates[cropCode].commission) || 0),
          bag_weight_kg:
            parsedBw !== null && Number.isFinite(parsedBw) && parsedBw > 0 ? parsedBw : null,
          is_active: rates[cropCode].active,
        });
      }

      await onSettingsUpdated();
      setSavedBanner(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings');
    } finally {
      setSaving(false);
    }
  };

  const handleExportBackup = async () => {
    setError(null);
    setBackupMessage(null);
    try {
      const json = await db.exportBackup();
      const blob = new Blob([json], {type: 'application/json'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `mandikhata-backup-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    }
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBackupMessage(null);
    try {
      const text = await file.text();
      await db.importBackup(text);
      await onBackupImported();
      await loadAccounts();
      setBackupMessage(t.backupImported);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Invalid backup file');
    }
  };

  const openAddAccount = () => {
    setEditingAcc(null);
    setAccName('');
    setAccType('bank_upi');
    setAccOpening('0');
    setAccModalOpen(true);
  };

  const openEditAccount = (acc: RokerAccount) => {
    setEditingAcc(acc);
    setAccName(acc.name);
    setAccType(acc.account_type);
    setAccOpening(String(acc.opening_balance ?? 0));
    setAccModalOpen(true);
  };

  const handleSaveAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!accName.trim()) return;
    setAccSaving(true);
    try {
      await db.save<RokerAccount>('roker_accounts', {
        id: editingAcc?.id,
        firm_id: activeFirm.id,
        name: accName.trim(),
        account_type: editingAcc?.account_type === 'cash' ? 'cash' : accType,
        opening_balance: Number(accOpening) || 0,
        is_active: editingAcc ? editingAcc.is_active : true,
      });
      setAccModalOpen(false);
      await loadAccounts();
    } finally {
      setAccSaving(false);
    }
  };

  const handleDeleteAccount = async (acc: RokerAccount) => {
    if (acc.account_type === 'cash') return;
    await db.remove('roker_accounts', acc.id);
    await loadAccounts();
  };

  const openAddLabourGroup = () => {
    setEditingLg(null);
    setLgName('');
    setLgRatePerBag('8');
    setLgIsDefault(labourGroups.length === 0);
    setLgIsActive(true);
    setLgModalOpen(true);
  };

  const openEditLabourGroup = (group: LabourGroup) => {
    setEditingLg(group);
    setLgName(group.name);
    setLgRatePerBag(String(group.rate_per_bag ?? 0));
    setLgIsDefault(Boolean(group.is_default));
    setLgIsActive(group.is_active !== false);
    setLgModalOpen(true);
  };

  const handleSaveLabourGroup = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lgName.trim()) return;
    setLgSaving(true);
    try {
      const rateVal = Math.round((Math.max(0, Number(lgRatePerBag) || 0) + Number.EPSILON) * 100) / 100;
      if (lgIsDefault) {
        for (const existing of labourGroups) {
          if (existing.id !== editingLg?.id && existing.is_default) {
            await db.save<LabourGroup>('labour_groups', {
              id: existing.id,
              firm_id: activeFirm.id,
              is_default: false,
            });
          }
        }
      }
      await db.save<LabourGroup>('labour_groups', {
        id: editingLg?.id,
        firm_id: activeFirm.id,
        name: lgName.trim(),
        mobile: editingLg?.mobile || '',
        rate_per_bag: rateVal,
        is_default: lgIsDefault,
        is_active: lgIsActive,
      });
      setLgModalOpen(false);
      await loadAccounts();
    } finally {
      setLgSaving(false);
    }
  };

  const handleSetDefaultLabourGroup = async (group: LabourGroup) => {
    for (const existing of labourGroups) {
      if (existing.id !== group.id && existing.is_default) {
        await db.save<LabourGroup>('labour_groups', {
          id: existing.id,
          firm_id: activeFirm.id,
          is_default: false,
        });
      }
    }
    await db.save<LabourGroup>('labour_groups', {
      id: group.id,
      firm_id: activeFirm.id,
      is_default: true,
    });
    await loadAccounts();
  };

  const handleDeleteLabourGroup = async (group: LabourGroup) => {
    await db.remove('labour_groups', group.id);
    await loadAccounts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{t.nav.settings}</h1>
          <p className="mt-1 text-sm text-slate-500">
            {activeFirm.name}
            {activeFirm.license_no ? ` · ${activeFirm.license_no}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => onEditFirm(activeFirm)}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
        >
          <Edit3 className="h-4 w-4 text-[#166534]" />
          <span>{t.editFirm}</span>
        </button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {savedBanner && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-[#166534]" />
          <span>{t.saved}</span>
        </div>
      )}

      <form
        onSubmit={handleSaveSettings}
        className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">{t.seasonYear}</label>
            <input
              type="text"
              value={seasonYear}
              onChange={(e) => setSeasonYear(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              placeholder="2026-27"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.defaultInterest}
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              value={interestRate}
              onChange={(e) => setInterestRate(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              placeholder="1.50"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.udhaarAllocationMode}
            </label>
            <select
              value={allocationMode}
              onChange={(e) => setAllocationMode(e.target.value as UdhaarAllocationMode)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
            >
              <option value="interest_first">{t.interestFirst}</option>
              <option value="principal_first">{t.principalFirst}</option>
            </select>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.udhaarFreeDays}
            </label>
            <input
              type="number"
              step="1"
              min="0"
              value={freeDays}
              onChange={(e) => setFreeDays(e.target.value)}
              className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              placeholder="0"
            />
          </div>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
          <input
            type="checkbox"
            checked={showKisanPhotoOnSlips}
            onChange={(e) => setShowKisanPhotoOnSlips(e.target.checked)}
            className="mt-0.5 h-5 w-5 shrink-0 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
          />
          <div>
            <div className="text-sm font-semibold text-slate-900">{t.showPhotoOnSlipsLabel}</div>
            <div className="mt-0.5 text-xs text-slate-500">{t.showPhotoOnSlipsDesc}</div>
          </div>
        </label>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <h2 className="text-base font-bold text-slate-900">{t.cropCommissionTitle}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{t.bagWeightHint}</p>
          <div className="mt-3 divide-y divide-slate-100 rounded-xl border border-slate-200">
            {DEFAULT_CROPS.map((crop) => (
              <div
                key={crop}
                className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="flex items-center justify-between lg:justify-start lg:gap-4">
                  <span className="text-base font-semibold text-slate-900">{t.crops[crop]}</span>
                  <label className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 text-sm text-slate-600">
                    <input
                      type="checkbox"
                      checked={rates[crop].active}
                      onChange={(e) =>
                        setRates((prev) => ({
                          ...prev,
                          [crop]: {...prev[crop], active: e.target.checked},
                        }))
                      }
                      className="h-5 w-5 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                    />
                    <span>{t.active}</span>
                  </label>
                </div>

                <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:gap-4">
                  <div className="flex items-center gap-2 sm:w-52">
                    <span className="text-sm font-semibold text-slate-500">₹</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={rates[crop].commission}
                      onChange={(e) =>
                        setRates((prev) => ({
                          ...prev,
                          [crop]: {...prev[crop], commission: e.target.value},
                        }))
                      }
                      aria-label={`${t.crops[crop]} ${t.commissionPerQuintal}`}
                      className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-right text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                    />
                    <span className="text-xs text-slate-500 whitespace-nowrap">
                      / {lang === 'pa' ? 'ਕੁਇੰ.' : 'Qtl'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 sm:w-56">
                    <span className="text-xs font-medium text-slate-600 whitespace-nowrap">
                      {t.bagWeightKgLabel}:
                    </span>
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      value={rates[crop].bagWeightKg}
                      placeholder={t.bagWeightPlaceholder}
                      onChange={(e) =>
                        setRates((prev) => ({
                          ...prev,
                          [crop]: {...prev[crop], bagWeightKg: e.target.value},
                        }))
                      }
                      aria-label={`${t.crops[crop]} ${t.bagWeightKgLabel}`}
                      className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-right text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                    />
                    <span className="text-xs text-slate-500 whitespace-nowrap">kg</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 border-t border-slate-200 pt-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <MessageCircle className="h-4 w-4 text-[#166534]" />
                <h2 className="text-base font-bold text-slate-900">
                  {t.pdfShare.templatesTitle}
                </h2>
              </div>
              <p className="mt-0.5 text-xs text-slate-500">
                {t.pdfShare.templatesSubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setTemplates({...DEFAULT_MESSAGE_TEMPLATES})}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50 self-start sm:self-auto"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{t.pdfShare.resetDefaults}</span>
            </button>
          </div>

          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-600">
            <span className="font-semibold">{t.pdfShare.placeholdersLabel}:</span>
            {TEMPLATE_PLACEHOLDERS.map((ph) => (
              <code
                key={ph}
                className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#166534]"
              >
                {ph}
              </code>
            ))}
          </div>

          <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {DOC_TEMPLATE_KEYS.map((docKey) => (
              <div
                key={docKey}
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-3"
              >
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  {t.pdfShare.docLabels[docKey]}
                </label>
                <textarea
                  rows={2}
                  value={templates[docKey]}
                  onChange={(e) =>
                    setTemplates((prev) => ({
                      ...prev,
                      [docKey]: e.target.value,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="min-h-[48px] w-full rounded-xl bg-[#166534] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60 sm:w-auto"
          >
            {saving ? t.saving : t.save}
          </button>
        </div>
      </form>

      {/* Labour Groups (Quick Aamad Auto Labour) */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Users className="h-5 w-5 text-[#166534]" />
              <h2 className="text-lg font-bold text-slate-900">{t.labourGroups.title}</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              {t.labourGroups.subtitle} · {t.labourGroups.exampleHint}
            </p>
          </div>
          <button
            type="button"
            onClick={openAddLabourGroup}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t.labourGroups.addBtn}</span>
          </button>
        </div>

        {labourGroups.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-slate-50/50 p-6 text-center text-sm text-slate-500">
            {t.labourGroups.empty}
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {labourGroups.map((grp) => (
              <div
                key={grp.id}
                className={`flex flex-col justify-between rounded-xl border p-4 ${
                  grp.is_default
                    ? 'border-[#166534] bg-emerald-50/40'
                    : 'border-slate-200 bg-slate-50/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        grp.is_active !== false ? 'text-[#166534]' : 'text-slate-500'
                      }`}
                    >
                      {grp.is_active !== false ? t.active : t.inactive}
                    </span>
                    {grp.is_default && (
                      <span className="rounded-md border border-[#166534] bg-[#166534] px-2 py-0.5 text-[11px] font-bold text-white">
                        {t.labourGroups.defaultBadge}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 text-base font-bold text-slate-900">{grp.name}</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {t.labourGroups.ratePerBag}:{' '}
                    <span className="font-mono-num text-sm font-bold text-[#166534]">
                      {formatINR(Number(grp.rate_per_bag) || 0)}
                    </span>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-200 pt-3">
                  {!grp.is_default && (
                    <button
                      type="button"
                      onClick={() => handleSetDefaultLabourGroup(grp)}
                      className="min-h-[36px] rounded-lg border border-emerald-300 bg-white px-2.5 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
                    >
                      {t.labourGroups.setDefaultBtn}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => openEditLabourGroup(grp)}
                    className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    <span>{t.kisan.edit.split(' ')[0]}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteLabourGroup(grp)}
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

      {/* Cash & Bank / UPI Accounts */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Wallet className="h-5 w-5 text-[#166534]" />
            <h2 className="text-lg font-bold text-slate-900">{t.roker.accountsTitle}</h2>
          </div>
          <button
            type="button"
            onClick={openAddAccount}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>{t.roker.addAccount}</span>
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <div
              key={acc.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#166534]">
                    {acc.account_type === 'cash'
                      ? t.roker.cashAccount
                      : t.roker.bankUpiAccount}
                  </span>
                </div>
                <div className="mt-1 text-base font-bold text-slate-900">{acc.name}</div>
                <div className="mt-1 text-xs text-slate-500">
                  {t.roker.accountOpeningBalance}:{' '}
                  <span className="font-mono-num text-sm font-bold text-slate-900">
                    {formatINR(acc.opening_balance)}
                  </span>
                </div>
              </div>

              <div className="mt-3 flex items-center gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => openEditAccount(acc)}
                  className="inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>{t.roker.editAccount}</span>
                </button>
                {acc.account_type !== 'cash' && (
                  <button
                    type="button"
                    onClick={() => handleDeleteAccount(acc)}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-white text-red-600 hover:bg-red-50"
                    title={t.kisan.deleteLabel}
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Searchable Firms Directory Table */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="text-lg font-bold text-slate-900">{t.firmsDirectory}</h2>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="search"
                value={firmSearch}
                onChange={(e) => setFirmSearch(e.target.value)}
                placeholder={t.searchFirmsPlaceholder}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 sm:w-64 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              />
            </div>
            <button
              type="button"
              onClick={onAddFirm}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>{t.addFirm}</span>
            </button>
          </div>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                <th className="py-3 pr-4">{t.firmName}</th>
                <th className="py-3 px-3">{t.firmLicense}</th>
                <th className="py-3 px-3">{t.firmMobile}</th>
                <th className="py-3 px-3">{t.createdDate}</th>
                <th className="py-3 pl-3 text-right">{t.actions}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredFirms.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                    {t.noFirmsFound}
                  </td>
                </tr>
              ) : (
                filteredFirms.map((firm) => {
                  const isCurrent = firm.id === activeFirm.id;
                  return (
                    <tr
                      key={firm.id}
                      className={isCurrent ? 'bg-emerald-50/50' : 'hover:bg-slate-50'}
                    >
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          {firm.logo_url ? (
                            <img
                              src={firm.logo_url}
                              alt={firm.name}
                              referrerPolicy="no-referrer"
                              className="h-9 w-9 shrink-0 rounded-lg border border-slate-200 object-cover"
                            />
                          ) : (
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
                              <Building2 className="h-4 w-4" />
                            </div>
                          )}
                          <div>
                            <div className="font-semibold text-slate-900">{firm.name}</div>
                            {firm.address && (
                              <div className="text-xs text-slate-500">{firm.address}</div>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="font-mono-num py-3 px-3 text-slate-700">
                        {firm.license_no || '—'}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-slate-700">
                        {firm.mobile || '—'}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-slate-600">
                        {formatDateIN(firm.created_at)}
                      </td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          {!isCurrent && (
                            <button
                              type="button"
                              onClick={() => onSelectFirm(firm.id)}
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                            >
                              {t.switchFirm}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onEditFirm(firm)}
                            className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-emerald-50"
                          >
                            {t.editFirm}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* JSON Backup Export / Import */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">{t.backupTitle}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {t.defaultInterest}:{' '}
              <span className="font-mono-num font-semibold">{interestRate}%</span> ·{' '}
              {t.crops.kanak}:{' '}
              <span className="font-mono-num font-semibold">
                {formatINR(Number(rates.kanak.commission) || 0)}
              </span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Download className="h-4 w-4 text-[#166534]" />
              <span>{t.exportBackup}</span>
            </button>

            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#166534] px-4 py-2 text-sm font-semibold text-white hover:bg-[#14532d]">
              <Upload className="h-4 w-4" />
              <span>{t.importBackup}</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportBackup}
                className="sr-only"
              />
            </label>
          </div>
        </div>
        {backupMessage && (
          <p className="mt-3 text-sm font-medium text-[#166534]">{backupMessage}</p>
        )}
      </section>

      {/* Account Modal */}
      {accModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingAcc ? t.roker.editAccount : t.roker.addAccount}
              </h2>
              <button
                type="button"
                onClick={() => setAccModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveAccount} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.roker.accountName} *
                </label>
                <input
                  type="text"
                  required
                  value={accName}
                  onChange={(e) => setAccName(e.target.value)}
                  placeholder={t.roker.bankUpiAccount}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.roker.accountType}
                </label>
                <select
                  disabled={editingAcc?.account_type === 'cash'}
                  value={accType}
                  onChange={(e) => setAccType(e.target.value as 'cash' | 'bank_upi')}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-medium text-slate-900 focus:border-[#166534] focus:outline-none disabled:bg-slate-100"
                >
                  <option value="bank_upi">{t.roker.bankUpiAccount}</option>
                  {editingAcc?.account_type === 'cash' && (
                    <option value="cash">{t.roker.cashAccount}</option>
                  )}
                </select>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.roker.accountOpeningBalance}
                </label>
                <input
                  type="number"
                  step="0.01"
                  value={accOpening}
                  onChange={(e) => setAccOpening(e.target.value)}
                  className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setAccModalOpen(false)}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={accSaving}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {accSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Labour Group Modal */}
      {lgModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-5 shadow-xl sm:rounded-3xl sm:p-6">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {editingLg ? t.labourGroups.editTitle : t.labourGroups.addTitle}
              </h2>
              <button
                type="button"
                onClick={() => setLgModalOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveLabourGroup} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.labourGroups.groupName} *
                </label>
                <input
                  type="text"
                  required
                  value={lgName}
                  onChange={(e) => setLgName(e.target.value)}
                  placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: ਬਲਜੀਤ ਸਿੰਘ ਗਰੁੱਪ' : 'e.g. Baljit Singh Group'}
                  className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                  {t.labourGroups.ratePerBag} *
                </label>
                <input
                  type="number"
                  required
                  min="0"
                  step="0.01"
                  value={lgRatePerBag}
                  onChange={(e) => setLgRatePerBag(e.target.value)}
                  placeholder="8"
                  className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={lgIsDefault}
                  onChange={(e) => setLgIsDefault(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                />
                <span>{t.labourGroups.defaultFlag}</span>
              </label>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-3 rounded-xl border border-slate-200 px-3.5 py-2 text-sm font-medium text-slate-800">
                <input
                  type="checkbox"
                  checked={lgIsActive}
                  onChange={(e) => setLgIsActive(e.target.checked)}
                  className="h-5 w-5 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                />
                <span>{t.active}</span>
              </label>

              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setLgModalOpen(false)}
                  className="min-h-[48px] flex-1 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={lgSaving}
                  className="min-h-[48px] flex-1 rounded-xl bg-[#166534] text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {lgSaving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
