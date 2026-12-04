import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {AamadView} from './components/AamadView';
import {AppLayout} from './components/AppLayout';
import {BackupSeasonView} from './components/BackupSeasonView';
import {BalanceBagsView} from './components/BalanceBagsView';
import {BardanaView} from './components/BardanaView';
import {BoliView} from './components/BoliView';
import {DashboardView} from './components/DashboardView';
import {FirmModal} from './components/FirmModal';
import {FirmSettingsView} from './components/FirmSettingsView';
import {HisaabView} from './components/HisaabView';
import {KisanView} from './components/KisanView';
import {LabourView} from './components/LabourView';
import {LiftingView} from './components/LiftingView';
import {PaymentView} from './components/PaymentView';
import {QuickAamadView} from './components/QuickAamadView';
import {QuickBoliView} from './components/QuickBoliView';
import {ReportsView} from './components/ReportsView';
import {RokerView} from './components/RokerView';
import {UdhaarReminderView} from './components/UdhaarReminderView';
import {UdhaarView} from './components/UdhaarView';
import {CropProvider} from './lib/cropContext';
import {db} from './lib/db';
import {TEXT} from './lib/i18n';
import type {
  Firm,
  FirmCropSetting,
  FirmSettings,
  Lang,
  ModuleKey,
  SeasonRecord,
} from './types/mandi';

export default function App() {
  const [ready, setReady] = useState(false);
  const [lang, setLang] = useState<Lang>('pa');
  const [firms, setFirms] = useState<Firm[]>([]);
  const [activeFirmId, setActiveFirmId] = useState<string | null>(null);
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');

  const [settings, setSettings] = useState<FirmSettings | null>(null);
  const [cropSettings, setCropSettings] = useState<FirmCropSetting[]>([]);
  const [seasons, setSeasons] = useState<SeasonRecord[]>([]);
  const [activeSeasonYear, setActiveSeasonYear] = useState<string>('2026-27');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [dataRevision, setDataRevision] = useState(0);
  const [readOnlyWarning, setReadOnlyWarning] = useState<string | null>(null);

  const [firmModalOpen, setFirmModalOpen] = useState(false);
  const [editingFirm, setEditingFirm] = useState<Firm | null>(null);

  const toggleLang = async () => {
    const next: Lang = lang === 'pa' ? 'en' : 'pa';
    setLang(next);
    await db.setPref('lang', next);
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    db.setReadOnlyListener((closedYear) => {
      setReadOnlyWarning(`${closedYear}: ${TEXT[lang].seasonUi.readOnlyBlocked}`);
    });
    return () => db.setReadOnlyListener(null);
  }, [lang]);

  const loadFirms = useCallback(async () => {
    const list = await db.ensureInitialFirm();
    setFirms(list);
    const savedActive = await db.getPref<string | null>('active_firm_id', null);
    const chosen =
      savedActive && list.some((f) => f.id === savedActive) ? savedActive : list[0].id;
    setActiveFirmId(chosen);
    await db.setPref('active_firm_id', chosen);
    return chosen;
  }, []);

  const loadActiveFirmData = useCallback(async (firmId: string) => {
    const [settingsRows, cropRows, seasonList, selectedSeason, backupDate] = await Promise.all([
      db.list<FirmSettings>('firm_settings', firmId),
      db.list<FirmCropSetting>('firm_crop_settings', firmId),
      db.ensureSeasons(firmId),
      db.getSelectedSeason(firmId),
      db.getLastBackupDate(),
    ]);
    setSettings(settingsRows[0] || null);
    setCropSettings(cropRows);
    setSeasons(seasonList);
    setActiveSeasonYear(selectedSeason);
    setLastBackupAt(backupDate);
  }, []);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const savedLang = await db.getPref<Lang>('lang', 'pa');
      if (mounted) setLang(savedLang === 'en' ? 'en' : 'pa');
      const chosenFirmId = await loadFirms();
      await loadActiveFirmData(chosenFirmId);
      if (mounted) setReady(true);
    })();
    return () => {
      mounted = false;
    };
  }, [loadFirms, loadActiveFirmData]);

  const handleSelectFirm = async (firmId: string) => {
    setReadOnlyWarning(null);
    setActiveFirmId(firmId);
    await db.setPref('active_firm_id', firmId);
    await loadActiveFirmData(firmId);
    setDataRevision((v) => v + 1);
  };

  const handleSelectSeason = async (seasonYear: string) => {
    if (!activeFirmId) return;
    setReadOnlyWarning(null);
    await db.setSelectedSeason(activeFirmId, seasonYear);
    setActiveSeasonYear(seasonYear);
    setDataRevision((v) => v + 1);
  };

  const handleFirmSaved = async (savedFirm: Firm) => {
    setFirmModalOpen(false);
    setEditingFirm(null);
    const list = await db.list<Firm>('firms');
    setFirms(list);
    await handleSelectFirm(savedFirm.id);
  };

  const handleBackupImported = async () => {
    const chosenFirmId = await loadFirms();
    await loadActiveFirmData(chosenFirmId);
    setDataRevision((v) => v + 1);
  };

  const handleBackupDone = async () => {
    const dt = await db.getLastBackupDate();
    setLastBackupAt(dt);
  };

  const handleSeasonChanged = async () => {
    if (!activeFirmId) return;
    setReadOnlyWarning(null);
    await loadActiveFirmData(activeFirmId);
    setDataRevision((v) => v + 1);
  };

  const backupBannerType = useMemo<'never' | 'overdue' | null>(() => {
    if (!lastBackupAt) return 'never';
    const dt = new Date(lastBackupAt);
    if (Number.isNaN(dt.getTime())) return 'never';
    const days = Math.floor((Date.now() - dt.getTime()) / 86400000);
    return days > 7 ? 'overdue' : null;
  }, [lastBackupAt]);

  const effectiveSettings = useMemo<FirmSettings | null>(() => {
    if (!settings) return null;
    return {
      ...settings,
      season_year: activeSeasonYear || settings.season_year,
    };
  }, [settings, activeSeasonYear]);

  if (!ready) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="h-8 w-8 animate-spin rounded-full border-3 border-slate-200 border-t-[#166534]" />
      </div>
    );
  }

  const activeFirm = firms.find((f) => f.id === activeFirmId) || firms[0];
  const viewKey = `${activeFirm.id}_${activeSeasonYear}_${dataRevision}`;

  return (
    <CropProvider activeFirmId={activeFirm.id}>
      <AppLayout
        lang={lang}
        onToggleLang={toggleLang}
        firms={firms}
        activeFirm={activeFirm}
        seasons={seasons}
        activeSeasonYear={activeSeasonYear}
        onSelectSeason={handleSelectSeason}
        backupBannerType={backupBannerType}
        onQuickBackup={() => setActiveModule('backup')}
        readOnlyWarning={readOnlyWarning}
        onDismissReadOnlyWarning={() => setReadOnlyWarning(null)}
        activeModule={activeModule}
        onSelectModule={setActiveModule}
        onSelectFirm={handleSelectFirm}
        onAddFirm={() => {
          setEditingFirm(null);
          setFirmModalOpen(true);
        }}
      >
        <React.Fragment key={viewKey}>
          {activeModule === 'kisan' ? (
            <KisanView lang={lang} activeFirm={activeFirm} settings={effectiveSettings} />
          ) : activeModule === 'aamad' ? (
            <AamadView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
            />
          ) : activeModule === 'quick_aamad' ? (
            <QuickAamadView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
            />
          ) : activeModule === 'bardana' ? (
            <BardanaView lang={lang} activeFirm={activeFirm} />
          ) : activeModule === 'labour' ? (
            <LabourView lang={lang} activeFirm={activeFirm} cropSettings={cropSettings} />
          ) : activeModule === 'boli' || activeModule === 'jform' ? (
            <BoliView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
              initialTab={activeModule === 'jform' ? 'jform' : 'boli'}
            />
          ) : activeModule === 'quick_boli' ? (
            <QuickBoliView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
            />
          ) : activeModule === 'balance_bags' ? (
            <BalanceBagsView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
            />
          ) : activeModule === 'payment' ? (
            <PaymentView lang={lang} activeFirm={activeFirm} settings={effectiveSettings} />
          ) : activeModule === 'udhaar' ? (
            <UdhaarView lang={lang} activeFirm={activeFirm} settings={effectiveSettings} />
          ) : activeModule === 'reminders' ? (
            <UdhaarReminderView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
            />
          ) : activeModule === 'lifting' ? (
            <LiftingView lang={lang} activeFirm={activeFirm} />
          ) : activeModule === 'hisaab' ? (
            <HisaabView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              onNavigateToPayment={() => setActiveModule('payment')}
            />
          ) : activeModule === 'roker' ? (
            <RokerView
              lang={lang}
              activeFirm={activeFirm}
              onNavigate={setActiveModule}
            />
          ) : activeModule === 'backup' ? (
            <BackupSeasonView
              lang={lang}
              activeFirm={activeFirm}
              activeSeasonYear={activeSeasonYear}
              seasons={seasons}
              lastBackupAt={lastBackupAt}
              onBackupDone={handleBackupDone}
              onBackupImported={handleBackupImported}
              onSeasonChanged={handleSeasonChanged}
            />
          ) : activeModule === 'settings' ? (
            <FirmSettingsView
              lang={lang}
              activeFirm={activeFirm}
              firms={firms}
              settings={settings}
              cropSettings={cropSettings}
              onSelectFirm={handleSelectFirm}
              onAddFirm={() => {
                setEditingFirm(null);
                setFirmModalOpen(true);
              }}
              onEditFirm={(firm) => {
                setEditingFirm(firm);
                setFirmModalOpen(true);
              }}
              onSettingsUpdated={() => loadActiveFirmData(activeFirm.id)}
              onBackupImported={handleBackupImported}
            />
          ) : activeModule === 'reports' ? (
            <ReportsView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
            />
          ) : (
            <DashboardView
              lang={lang}
              activeFirm={activeFirm}
              settings={effectiveSettings}
              cropSettings={cropSettings}
              onNavigate={setActiveModule}
            />
          )}
        </React.Fragment>
      </AppLayout>

      {firmModalOpen && (
        <FirmModal
          lang={lang}
          initialFirm={editingFirm}
          onClose={() => {
            setFirmModalOpen(false);
            setEditingFirm(null);
          }}
          onSaved={handleFirmSaved}
        />
      )}
    </CropProvider>
  );
}
