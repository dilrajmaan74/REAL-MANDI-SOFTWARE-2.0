import React, {useCallback, useEffect, useState} from 'react';
import {
  AlertTriangle,
  ArchiveRestore,
  Calendar,
  CheckCircle2,
  Download,
  Image as ImageIcon,
  Lock,
  ShieldCheck,
  Smartphone,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import {usePWAInstall} from '../hooks/usePWAInstall';
import {computeNextSeasonYear, db, type BackupValidationResult, type SeasonCloseChecklist} from '../lib/db';
import {formatDateIN, formatINR} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {formatStorageBytes} from '../lib/photoUtils';
import type {Firm, Lang, SeasonRecord} from '../types/mandi';

interface BackupSeasonViewProps {
  lang: Lang;
  activeFirm: Firm;
  activeSeasonYear: string;
  seasons: SeasonRecord[];
  lastBackupAt: string | null;
  onBackupDone: () => Promise<void>;
  onBackupImported: () => Promise<void>;
  onSeasonChanged: () => Promise<void>;
}

type BackupTab = 'backup' | 'season' | 'android';

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function getDaysSince(iso: string | null): number | null {
  if (!iso) return null;
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return null;
  return Math.max(0, Math.floor((Date.now() - dt.getTime()) / 86400000));
}

export const BackupSeasonView: React.FC<BackupSeasonViewProps> = ({
  lang,
  activeFirm,
  activeSeasonYear,
  seasons,
  lastBackupAt,
  onBackupDone,
  onBackupImported,
  onSeasonChanged,
}) => {
  const t = TEXT[lang];
  const bt = t.backupPage;
  const st = t.seasonUi;
  const todayISO = getTodayISO();

  const [activeTab, setActiveTab] = useState<BackupTab>('backup');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Backup Export / Import state
  const [exporting, setExporting] = useState(false);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [pendingJsonText, setPendingJsonText] = useState<string | null>(null);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [importMode, setImportMode] = useState<'merge' | 'replace'>('merge');
  const [importing, setImporting] = useState(false);
  const [includePhotosExport, setIncludePhotosExport] = useState(true);
  const [includePhotosImport, setIncludePhotosImport] = useState(true);
  const [photoStats, setPhotoStats] = useState<{count: number; totalBytes: number}>({
    count: 0,
    totalBytes: 0,
  });

  // Season Close state
  const [ownerConfirmed, setOwnerConfirmed] = useState(false);
  const [closeDate, setCloseDate] = useState(todayISO);
  const [nextSeasonYear, setNextSeasonYear] = useState(() =>
    computeNextSeasonYear(activeSeasonYear)
  );
  const [nextStartDate, setNextStartDate] = useState(todayISO);
  const [checklist, setChecklist] = useState<SeasonCloseChecklist | null>(null);
  const [loadingChecklist, setLoadingChecklist] = useState(false);
  const [closingSeason, setClosingSeason] = useState(false);
  const [reopeningYear, setReopeningYear] = useState<string | null>(null);

  const {isInstallable, isInstalled, isIOS, install} = usePWAInstall();

  const currentSeasonObj = seasons.find((s) => s.season_year === activeSeasonYear) || null;
  const daysSinceBackup = getDaysSince(lastBackupAt);
  const backupStale = daysSinceBackup === null || daysSinceBackup > 7;

  useEffect(() => {
    setNextSeasonYear(computeNextSeasonYear(activeSeasonYear));
  }, [activeSeasonYear]);

  const loadChecklist = useCallback(async () => {
    setLoadingChecklist(true);
    try {
      const res = await db.getSeasonCloseChecklist(activeFirm.id, activeSeasonYear, closeDate);
      setChecklist(res);
    } finally {
      setLoadingChecklist(false);
    }
  }, [activeFirm.id, activeSeasonYear, closeDate]);

  const loadPhotoStats = useCallback(async () => {
    const stats = await db.getPhotoStats();
    setPhotoStats(stats);
  }, []);

  useEffect(() => {
    loadPhotoStats();
  }, [loadPhotoStats]);

  useEffect(() => {
    if (activeTab === 'season') {
      loadChecklist();
    }
  }, [activeTab, loadChecklist]);

  const triggerJsonDownload = (jsonText: string, dateStr = todayISO) => {
    const blob = new Blob([jsonText], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mandi-backup-${dateStr}.json`;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  const handleExportBackup = async () => {
    setError(null);
    setNotice(null);
    setExporting(true);
    try {
      const json = await db.exportBackup({includePhotos: includePhotosExport});
      triggerJsonDownload(json, todayISO);
      await onBackupDone();
      setNotice(bt.exportSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed');
    } finally {
      setExporting(false);
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setNotice(null);
    try {
      const text = await file.text();
      const result = db.validateBackup(text);
      setSelectedFileName(file.name);
      setValidation(result);
      setPendingJsonText(result.valid ? text : null);
    } catch (err) {
      setSelectedFileName(file.name);
      setValidation({
        valid: false,
        error: err instanceof Error ? err.message : 'Could not read file',
      });
      setPendingJsonText(null);
    }
  };

  const clearSelectedFile = () => {
    setSelectedFileName(null);
    setPendingJsonText(null);
    setValidation(null);
  };

  const handleConfirmImport = async () => {
    if (!pendingJsonText || !validation?.valid) return;
    setError(null);
    setNotice(null);
    setImporting(true);
    try {
      await db.importBackup(pendingJsonText, importMode, {
        includePhotos: includePhotosImport,
      });
      clearSelectedFile();
      await loadPhotoStats();
      await onBackupImported();
      setNotice(bt.importDoneSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed');
    } finally {
      setImporting(false);
    }
  };

  const handleCloseSeason = async () => {
    setError(null);
    setNotice(null);
    if (!ownerConfirmed) {
      setError(bt.ownerRequiredMsg);
      return;
    }
    setClosingSeason(true);
    try {
      // Auto-download JSON backup before closing season
      const json = await db.exportBackup();
      triggerJsonDownload(json, todayISO);
      await onBackupDone();

      await db.closeSeason({
        firmId: activeFirm.id,
        seasonYear: activeSeasonYear,
        closeDate,
        nextSeasonYear,
        nextStartDate,
      });

      setOwnerConfirmed(false);
      await onSeasonChanged();
      setNotice(bt.seasonClosedSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close season');
    } finally {
      setClosingSeason(false);
    }
  };

  const handleReopenSeason = async (seasonYearToReopen: string) => {
    setError(null);
    setNotice(null);
    if (!ownerConfirmed) {
      setError(bt.ownerRequiredMsg);
      return;
    }
    setReopeningYear(seasonYearToReopen);
    try {
      await db.reopenSeason({
        firmId: activeFirm.id,
        seasonYear: seasonYearToReopen,
      });
      setOwnerConfirmed(false);
      await onSeasonChanged();
      setNotice(bt.seasonReopenedSuccess);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reopen season');
    } finally {
      setReopeningYear(null);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">{bt.title}</h1>
          <p className="mt-0.5 text-sm text-slate-500">
            {activeFirm.name} · {st.seasonLabel}: {activeSeasonYear}
          </p>
        </div>

        {/* Last Backup Status Pill */}
        <div
          className={`inline-flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold ${
            backupStale
              ? 'border-amber-300 bg-amber-50 text-amber-900'
              : 'border-emerald-200 bg-emerald-50 text-[#166534]'
          }`}
        >
          {backupStale ? (
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
          ) : (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-[#166534]" />
          )}
          <span>
            {bt.lastBackupLabel}:{' '}
            {lastBackupAt
              ? `${formatDateIN(lastBackupAt)} (${daysSinceBackup ?? 0} ${bt.daysAgo})`
              : bt.neverBackedUp}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl border border-slate-200 bg-white p-1.5">
        {(
          [
            {id: 'backup', label: bt.tabBackup, icon: ArchiveRestore},
            {id: 'season', label: bt.tabSeasonClose, icon: Calendar},
            {id: 'android', label: bt.tabAndroidInstall, icon: Smartphone},
          ] as const
        ).map(({id, label, icon: Icon}) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setActiveTab(id);
                setError(null);
                setNotice(null);
              }}
              className={`flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#166534] text-white'
                  : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </button>
          );
        })}
      </div>

      {error && (
        <div className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#166534]" />
          <span>{notice}</span>
        </div>
      )}

      {/* TAB 1: BACKUP & RESTORE */}
      {activeTab === 'backup' && (
        <div className="space-y-5">
          {/* Photo Storage Card */}
          <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#166534]">
                <ImageIcon className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm font-bold text-slate-900">{bt.photoStorageTitle}</div>
                <div className="font-mono-num text-xs text-slate-500">
                  {photoStats.count} {bt.photoStorageCount}
                </div>
              </div>
            </div>
            <div className="font-mono-num rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-base font-bold text-[#166534]">
              {formatStorageBytes(photoStats.totalBytes)}
            </div>
          </section>

          {/* Export Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="max-w-xl">
                <h2 className="text-lg font-bold text-slate-900">{bt.exportCardTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{bt.exportCardDesc}</p>
                <div className="mt-2.5 flex flex-wrap items-center gap-3">
                  <div className="inline-block rounded-lg bg-slate-100 px-2.5 py-1 font-mono text-xs font-semibold text-slate-700">
                    mandi-backup-{todayISO}.json
                  </div>
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                    <input
                      type="checkbox"
                      checked={includePhotosExport}
                      onChange={(e) => setIncludePhotosExport(e.target.checked)}
                      className="h-4 w-4 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                    />
                    <span>{bt.includePhotosExportLabel}</span>
                  </label>
                </div>
              </div>

              <button
                type="button"
                onClick={handleExportBackup}
                disabled={exporting}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                <span>{exporting ? '...' : bt.exportBtn}</span>
              </button>
            </div>
          </section>

          {/* Import Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{bt.importCardTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{bt.importCardDesc}</p>
              </div>
              {!selectedFileName && (
                <label className="inline-flex min-h-[46px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#166534] bg-emerald-50/70 px-4 py-2 text-sm font-semibold text-[#166534] hover:bg-emerald-100 whitespace-nowrap shrink-0">
                  <Upload className="h-4 w-4" />
                  <span>{bt.chooseJsonFile}</span>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleFilePick}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {selectedFileName && validation && (
              <div className="mt-5 space-y-4 rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    {validation.valid ? (
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#166534]" />
                    ) : (
                      <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
                    )}
                    <div>
                      <div className="text-sm font-bold text-slate-900">{selectedFileName}</div>
                      <div
                        className={`mt-0.5 text-xs font-semibold ${
                          validation.valid ? 'text-[#166534]' : 'text-red-700'
                        }`}
                      >
                        {validation.valid
                          ? bt.validationSuccess
                          : `${bt.validationFailed}: ${validation.error}`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <X className="h-3.5 w-3.5" />
                    <span>{bt.clearSelectedFile}</span>
                  </button>
                </div>

                {validation.valid && validation.summary && (
                  <>
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-xs text-slate-500">{bt.firmsCountLabel}</div>
                        <div className="font-mono-num mt-1 text-lg font-bold text-slate-900">
                          {validation.summary.firmsCount}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-xs text-slate-500">{bt.totalRecordsLabel}</div>
                        <div className="font-mono-num mt-1 text-lg font-bold text-slate-900">
                          {validation.summary.totalRecords}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-xs text-slate-500">{bt.photosInBackupLabel}</div>
                        <div className="font-mono-num mt-1 text-sm font-bold text-slate-900">
                          {validation.summary.photosCount} ·{' '}
                          {formatStorageBytes(validation.summary.photosBytes)}
                        </div>
                      </div>
                      <div className="rounded-xl border border-slate-200 bg-white p-3">
                        <div className="text-xs text-slate-500">{bt.exportedAtLabel}</div>
                        <div className="font-mono-num mt-1 text-sm font-bold text-slate-900">
                          {validation.summary.exportedAt
                            ? formatDateIN(validation.summary.exportedAt)
                            : '—'}
                        </div>
                      </div>
                    </div>

                    <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-800">
                      <input
                        type="checkbox"
                        checked={includePhotosImport}
                        onChange={(e) => setIncludePhotosImport(e.target.checked)}
                        className="h-4 w-4 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                      />
                      <span>{bt.includePhotosImportLabel}</span>
                    </label>

                    {/* Choose Merge or Replace */}
                    <div>
                      <div className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-600">
                        {bt.importModeLabel}
                      </div>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setImportMode('merge')}
                          className={`rounded-xl border p-4 text-left transition-colors ${
                            importMode === 'merge'
                              ? 'border-[#166534] bg-emerald-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-sm font-bold text-slate-900">{bt.mergeTitle}</div>
                          <div className="mt-1 text-xs text-slate-600">{bt.mergeDesc}</div>
                        </button>

                        <button
                          type="button"
                          onClick={() => setImportMode('replace')}
                          className={`rounded-xl border p-4 text-left transition-colors ${
                            importMode === 'replace'
                              ? 'border-red-600 bg-red-50/70'
                              : 'border-slate-200 bg-white hover:bg-slate-50'
                          }`}
                        >
                          <div className="text-sm font-bold text-slate-900">{bt.replaceTitle}</div>
                          <div className="mt-1 text-xs text-slate-600">{bt.replaceDesc}</div>
                        </button>
                      </div>
                    </div>

                    <div className="flex flex-wrap justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={clearSelectedFile}
                        className="min-h-[46px] rounded-xl border border-slate-300 bg-white px-5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {t.cancel}
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmImport}
                        disabled={importing}
                        className={`min-h-[46px] rounded-xl px-6 text-sm font-semibold text-white transition-colors disabled:opacity-60 ${
                          importMode === 'replace'
                            ? 'bg-red-700 hover:bg-red-800'
                            : 'bg-[#166534] hover:bg-[#14532d]'
                        }`}
                      >
                        {importing ? bt.importingBtn : bt.confirmImportBtn}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: SEASON CLOSE (PER FIRM, OWNER ONLY) */}
      {activeTab === 'season' && (
        <div className="space-y-5">
          {/* Owner Authorization Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <label className="flex cursor-pointer items-start gap-3">
                <input
                  type="checkbox"
                  checked={ownerConfirmed}
                  onChange={(e) => setOwnerConfirmed(e.target.checked)}
                  className="mt-0.5 h-5 w-5 rounded border-slate-300 text-[#166534] focus:ring-[#166534]"
                />
                <span className="text-sm font-semibold text-slate-900">
                  {bt.ownerConfirmLabel}
                </span>
              </label>
              <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-bold text-slate-700 whitespace-nowrap shrink-0">
                <ShieldCheck className="h-4 w-4 text-[#166534]" />
                <span>{bt.ownerOnlyBadge}</span>
              </span>
            </div>
          </section>

          {/* Seasons List */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-base font-bold text-slate-900">{bt.seasonsListTitle}</h2>
            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {seasons.map((s) => {
                const isClosed = s.status === 'closed';
                const isSelected = s.season_year === activeSeasonYear;
                return (
                  <div
                    key={s.id}
                    className={`flex flex-col justify-between rounded-xl border p-4 ${
                      isSelected
                        ? 'border-[#166534] bg-emerald-50/40'
                        : 'border-slate-200 bg-slate-50/40'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-num text-base font-bold text-slate-900">
                          {s.season_year}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-bold ${
                            isClosed
                              ? 'bg-amber-100 text-amber-900'
                              : 'bg-emerald-100 text-[#166534]'
                          }`}
                        >
                          {isClosed ? (
                            <Lock className="h-3 w-3" />
                          ) : (
                            <Unlock className="h-3 w-3" />
                          )}
                          <span>{isClosed ? st.closedBadge : st.activeBadge}</span>
                        </span>
                      </div>
                      <div className="mt-1.5 text-xs text-slate-600">
                        {formatDateIN(s.start_date)}
                        {s.end_date ? ` → ${formatDateIN(s.end_date)}` : ''}
                      </div>
                    </div>

                    {isClosed && (
                      <button
                        type="button"
                        onClick={() => handleReopenSeason(s.season_year)}
                        disabled={reopeningYear !== null}
                        className="mt-3 inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
                      >
                        <Unlock className="h-3.5 w-3.5 text-[#166534]" />
                        <span>
                          {reopeningYear === s.season_year
                            ? bt.reopeningBtn
                            : bt.reopenSeasonBtn}
                        </span>
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </section>

          {/* Active Season Close Checklist & Execution */}
          {currentSeasonObj?.status !== 'closed' && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  {bt.checklistTitle} · {activeSeasonYear}
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">{bt.checklistSubtitle}</p>
              </div>

              {loadingChecklist || !checklist ? (
                <div className="py-8 text-center text-sm text-slate-500">...</div>
              ) : (
                <>
                  {/* 4 Checklist Cards */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {[
                      {
                        label: bt.chkHisaab,
                        detail: `${bt.chkHisaabDetail} (${checklist.draftHisaabCount} + ${checklist.unsettledKisanCount})`,
                        count: checklist.unfinalizedHisaabsCount,
                        extra: '',
                      },
                      {
                        label: bt.chkPayments,
                        detail: bt.chkPaymentsDetail,
                        count: checklist.pendingPaymentBoliCount,
                        extra: formatINR(checklist.pendingPaymentAmount),
                      },
                      {
                        label: bt.chkLifting,
                        detail: bt.chkLiftingDetail,
                        count: checklist.pendingLiftingBoliCount,
                        extra: `${checklist.pendingLiftingQtl.toFixed(2)} Qtl (${checklist.pendingLiftingBags})`,
                      },
                      {
                        label: bt.chkDayClose,
                        detail: bt.chkDayCloseDetail,
                        count: checklist.openDayCloseCount,
                        extra: checklist.openDayCloseDates
                          .slice(0, 3)
                          .map((d) => formatDateIN(d))
                          .join(', '),
                      },
                    ].map((item, idx) => {
                      const hasWarn = item.count > 0;
                      return (
                        <div
                          key={idx}
                          className={`rounded-xl border p-4 ${
                            hasWarn
                              ? 'border-amber-200 bg-amber-50/60'
                              : 'border-emerald-200 bg-emerald-50/50'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-bold text-slate-900">{item.label}</div>
                              <div className="mt-0.5 text-xs text-slate-600">{item.detail}</div>
                              {hasWarn && item.extra && (
                                <div className="font-mono-num mt-1.5 text-xs font-semibold text-amber-900">
                                  {item.extra}
                                </div>
                              )}
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-bold shrink-0 ${
                                hasWarn
                                  ? 'bg-amber-200/80 text-amber-950'
                                  : 'bg-emerald-200/70 text-[#166534]'
                              }`}
                            >
                              {hasWarn ? (
                                <>
                                  <AlertTriangle className="h-3.5 w-3.5" />
                                  <span>
                                    {bt.statusWarn} ({item.count})
                                  </span>
                                </>
                              ) : (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5" />
                                  <span>{bt.statusClear}</span>
                                </>
                              )}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                    {bt.warnProceedNote}
                  </div>

                  {/* Close Parameters */}
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        {bt.closeDateLabel}
                      </label>
                      <input
                        type="date"
                        value={closeDate}
                        onChange={(e) => {
                          setCloseDate(e.target.value);
                          setNextStartDate(e.target.value);
                        }}
                        className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        {bt.nextSeasonLabel}
                      </label>
                      <input
                        type="text"
                        value={nextSeasonYear}
                        onChange={(e) => setNextSeasonYear(e.target.value)}
                        className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm font-semibold text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                        {bt.nextStartDateLabel}
                      </label>
                      <input
                        type="date"
                        value={nextStartDate}
                        onChange={(e) => setNextStartDate(e.target.value)}
                        className="font-mono-num min-h-[46px] w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                  </div>

                  {/* Kisan Carry-Forward Preview */}
                  <div>
                    <div className="mb-1 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
                      <h3 className="text-sm font-bold text-slate-900">{bt.carryForwardTitle}</h3>
                      <span className="text-xs text-slate-500">{bt.noInterestNote}</span>
                    </div>

                    {checklist.kisanCarryForwardPreview.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                        {bt.carryForwardEmpty}
                      </div>
                    ) : (
                      <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200">
                        <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
                          <thead>
                            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                              <th className="px-3 py-2.5">{t.kisan.name}</th>
                              <th className="px-3 py-2.5 text-right">{t.kisan.openingBalance}</th>
                              <th className="px-3 py-2.5 text-right">{bt.openingInterestCol}</th>
                              <th className="px-3 py-2.5 text-right">{t.udhaar.totalDue}</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {checklist.kisanCarryForwardPreview.map((row) => (
                              <tr key={row.kisan.id}>
                                <td className="px-3 py-2.5">
                                  <span className="font-mono-num mr-1.5 font-semibold text-[#166534]">
                                    {row.kisan.code}
                                  </span>
                                  <span className="font-semibold text-slate-900">
                                    {row.kisan.name}
                                  </span>
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-right font-semibold text-slate-900">
                                  {formatINR(row.principalDue)}
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-right font-semibold text-amber-800">
                                  {formatINR(row.interestDue)}
                                </td>
                                <td className="font-mono-num px-3 py-2.5 text-right font-bold text-[#166534]">
                                  {formatINR(row.totalDue)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end pt-2">
                    <button
                      type="button"
                      onClick={handleCloseSeason}
                      disabled={closingSeason}
                      className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#14532d] disabled:opacity-60"
                    >
                      <Lock className="h-4 w-4" />
                      <span>{closingSeason ? bt.closingBtn : bt.closeSeasonBtn}</span>
                    </button>
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      )}

      {/* TAB 3: ANDROID APP INSTALL + HTTPS GUIDE */}
      {activeTab === 'android' && (
        <div className="space-y-5">
          {/* Install Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{bt.androidTitle}</h2>
                <p className="mt-1 text-sm text-slate-500">{bt.androidSubtitle}</p>
              </div>

              {isInstalled ? (
                <span className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-sm font-bold text-[#166534] whitespace-nowrap shrink-0">
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{bt.alreadyInstalledBadge}</span>
                </span>
              ) : isInstallable ? (
                <button
                  type="button"
                  onClick={install}
                  className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d] whitespace-nowrap shrink-0"
                >
                  <Download className="h-4 w-4" />
                  <span>{bt.installNowBtn}</span>
                </button>
              ) : null}
            </div>

            {isInstalled ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm text-emerald-900">
                {bt.installedDesc}
              </div>
            ) : (
              <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="text-sm font-bold text-slate-900">{bt.chromeManualTitle}</div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 sm:text-sm">
                    {bt.chromeManualSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                  <div className="text-sm font-bold text-slate-900">
                    {isIOS ? t.iosGuideTitle : bt.iosManualTitle}
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 sm:text-sm">
                    {bt.iosManualSteps.map((step, i) => (
                      <li key={i}>{step}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-slate-600">
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">short_name: ਮੰਡੀ ਖਾਤਾ</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">icons: 192×192, 512×512</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">display: standalone</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">theme: #166534</span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1">Offline SW: Active</span>
            </div>
          </section>

          {/* HTTPS Deploy Guide */}
          <section className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="text-lg font-bold text-slate-900">{bt.httpsGuideTitle}</h2>
            <ol className="mt-3 space-y-2.5 text-sm text-slate-700">
              {bt.httpsGuideSteps.map((step, i) => (
                <li
                  key={i}
                  className="rounded-xl border border-slate-200 bg-slate-50/50 px-4 py-3"
                >
                  {step}
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </div>
  );
};
