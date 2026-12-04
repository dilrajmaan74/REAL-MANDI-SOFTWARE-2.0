import {migrateKisanAadhaarFields} from './aadhaar';
import {getDefaultBagWeightKg} from './bagUtils';
import {calculateKisanUdhaarLedger} from './interest';
import {isMainKisan} from './linkedParties';
import type {
  Aamad,
  Bardana,
  BaseRecord,
  Boli,
  Buyer,
  CropCode,
  Firm,
  FirmCropSetting,
  FirmSettings,
  Hisaab,
  IfscDetails,
  JForm,
  Kisan,
  KisanPayment,
  KisanPhotoRecord,
  LabourPayment,
  Lifting,
  RokerAccount,
  RokerDayClose,
  RokerVoucher,
  SeasonCarryForwardItem,
  SeasonRecord,
  TabName,
  Udhaar,
  Wapsi,
} from '../types/mandi';
import {estimateDataUrlBytes} from './photoUtils';

const DB_NAME = 'mandi_khata_db';
const DB_VERSION = 11;
const TABS: TabName[] = [
  'firms',
  'firm_settings',
  'firm_crop_settings',
  'kisan',
  'aamad',
  'bardana',
  'labour_groups',
  'labour_rates',
  'labour_work',
  'labour_payments',
  'buyers',
  'boli',
  'jforms',
  'kisan_payments',
  'udhaar',
  'wapsi',
  'transporters',
  'lifting',
  'hisaab',
  'roker_accounts',
  'roker_vouchers',
  'roker_day_close',
  'seasons',
];

const SEASON_SCOPED_TABS = new Set<TabName>([
  'aamad',
  'bardana',
  'labour_work',
  'labour_payments',
  'boli',
  'jforms',
  'kisan_payments',
  'udhaar',
  'wapsi',
  'lifting',
  'hisaab',
  'roker_vouchers',
  'roker_day_close',
]);

const PREFS_STORE = 'prefs';
const PHOTOS_STORE = 'photos';
const DEFAULT_CROPS: CropCode[] = ['kanak', 'jhona', 'makki'];
const DEFAULT_GOVT_AGENCIES: Array<{key: string; name: string}> = [
  {key: 'pungrain', name: 'Pungrain'},
  {key: 'markfed', name: 'Markfed'},
  {key: 'punsup', name: 'Punsup'},
  {key: 'pswc', name: 'PSWC'},
  {key: 'fci', name: 'FCI'},
];

let dbPromise: Promise<IDBDatabase> | null = null;
let linkedMigrationPromise: Promise<void> | null = null;
const selectedSeasonByFirm = new Map<string, string>();
let readOnlyListener: ((seasonYear: string) => void) | null = null;

function setReadOnlyListener(listener: ((seasonYear: string) => void) | null) {
  readOnlyListener = listener;
}

function openDB(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const database = req.result;
      for (const tab of TABS) {
        if (!database.objectStoreNames.contains(tab)) {
          const store = database.createObjectStore(tab, {keyPath: 'id'});
          store.createIndex('firm_id', 'firm_id', {unique: false});
        }
      }
      if (!database.objectStoreNames.contains(PREFS_STORE)) {
        database.createObjectStore(PREFS_STORE, {keyPath: 'key'});
      }
      if (!database.objectStoreNames.contains(PHOTOS_STORE)) {
        const photoStore = database.createObjectStore(PHOTOS_STORE, {keyPath: 'kisan_id'});
        photoStore.createIndex('firm_id', 'firm_id', {unique: false});
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('Failed to open IndexedDB'));
  });
  return dbPromise;
}

async function runLinkedPartiesMigration(): Promise<void> {
  const database = await openDB();
  const tx = database.transaction(
    [
      'kisan',
      'boli',
      'jforms',
      'kisan_payments',
      'aamad',
      'bardana',
      'firm_crop_settings',
      'firms',
      'buyers',
    ],
    'readwrite'
  );
  const kisanStore = tx.objectStore('kisan');
  const boliStore = tx.objectStore('boli');
  const jformStore = tx.objectStore('jforms');
  const payStore = tx.objectStore('kisan_payments');
  const aamadStore = tx.objectStore('aamad');
  const bardanaStore = tx.objectStore('bardana');
  const cropSettingStore = tx.objectStore('firm_crop_settings');
  const firmStore = tx.objectStore('firms');
  const buyerStore = tx.objectStore('buyers');

  const [kisans, bolis, jforms, payments, aamads, bardanas, cropSettings, firms, buyers] =
    await Promise.all([
      reqToPromise(kisanStore.getAll()) as Promise<Kisan[]>,
      reqToPromise(boliStore.getAll()) as Promise<Boli[]>,
      reqToPromise(jformStore.getAll()) as Promise<JForm[]>,
      reqToPromise(payStore.getAll()) as Promise<KisanPayment[]>,
      reqToPromise(aamadStore.getAll()) as Promise<Aamad[]>,
      reqToPromise(bardanaStore.getAll()) as Promise<Bardana[]>,
      reqToPromise(cropSettingStore.getAll()) as Promise<FirmCropSetting[]>,
      reqToPromise(firmStore.getAll()) as Promise<Firm[]>,
      reqToPromise(buyerStore.getAll()) as Promise<Buyer[]>,
    ]);

  const kisanMap = new Map<string, Kisan>();
  for (const k of kisans) {
    const inferredKind =
      k.kind === 'linked' || (k.main_kisan_id && k.main_kisan_id.trim().length > 0)
        ? 'linked'
        : 'main';
    const kindChanged = k.kind !== inferredKind;
    const baseK: Kisan = kindChanged ? {...k, kind: inferredKind} : k;
    const {next: nextK, changed: aadhaarChanged} = migrateKisanAadhaarFields(
      baseK as unknown as Record<string, unknown>
    );
    const typedNextK = nextK as unknown as Kisan;
    kisanMap.set(typedNextK.id, typedNextK);
    if (kindChanged || aadhaarChanged) {
      kisanStore.put(typedNextK);
    }
  }

  const resolveMain = (id: string): string => {
    const k = kisanMap.get(id);
    if (k && k.kind === 'linked' && k.main_kisan_id) {
      return k.main_kisan_id;
    }
    return id;
  };

  const boliMap = new Map<string, Boli>();
  for (const b of bolis) {
    const partyId = b.party_kisan_id || b.kisan_id;
    const mainId = resolveMain(partyId) || b.kisan_id;
    const needsUpdate = b.party_kisan_id !== partyId || b.kisan_id !== mainId;
    const nextB: Boli = needsUpdate ? {...b, kisan_id: mainId, party_kisan_id: partyId} : b;
    boliMap.set(nextB.id, nextB);
    if (needsUpdate) {
      boliStore.put(nextB);
    }
  }

  const jformMap = new Map<string, JForm>();
  for (const jf of jforms) {
    const linkedBoli = jf.boli_id ? boliMap.get(jf.boli_id) : undefined;
    const partyId = jf.party_kisan_id || linkedBoli?.party_kisan_id || jf.kisan_id;
    const mainId = resolveMain(partyId) || linkedBoli?.kisan_id || jf.kisan_id;
    const needsUpdate = jf.party_kisan_id !== partyId || jf.kisan_id !== mainId;
    const nextJf: JForm = needsUpdate ? {...jf, kisan_id: mainId, party_kisan_id: partyId} : jf;
    jformMap.set(nextJf.id, nextJf);
    if (needsUpdate) {
      jformStore.put(nextJf);
    }
  }

  for (const p of payments) {
    const linkedJf = p.jform_id ? jformMap.get(p.jform_id) : undefined;
    const linkedBoli = p.boli_id ? boliMap.get(p.boli_id) : undefined;
    const payeeId =
      p.payee_kisan_id || linkedJf?.party_kisan_id || linkedBoli?.party_kisan_id || p.kisan_id;
    const mainId =
      resolveMain(payeeId) || linkedJf?.kisan_id || linkedBoli?.kisan_id || p.kisan_id;
    const needsUpdate = p.payee_kisan_id !== payeeId || p.kisan_id !== mainId;
    if (needsUpdate) {
      payStore.put({...p, kisan_id: mainId, payee_kisan_id: payeeId});
    }
  }

  for (const a of aamads) {
    if (typeof a.old_bags !== 'number' || typeof a.new_bags !== 'number') {
      const oldBags =
        typeof a.old_bags === 'number' ? Math.max(0, Math.round(a.old_bags)) : 0;
      const newBags =
        typeof a.new_bags === 'number'
          ? Math.max(0, Math.round(a.new_bags))
          : Math.max(0, Math.round(Number(a.bags) || 0));
      aamadStore.put({
        ...a,
        old_bags: oldBags,
        new_bags: newBags,
        bags: oldBags + newBags,
      });
    }
  }

  for (const bd of bardanas) {
    if (bd.bag_type !== 'old' && bd.bag_type !== 'new') {
      bardanaStore.put({...bd, bag_type: 'new'});
    }
  }

  for (const cs of cropSettings) {
    if (cs.bag_weight_kg === undefined) {
      cropSettingStore.put({
        ...cs,
        bag_weight_kg: getDefaultBagWeightKg(cs.crop_code),
      });
    }
  }

  const buyerNow = new Date().toISOString();
  for (const firm of firms) {
    if (!firm || firm.is_deleted) continue;
    const firmBuyers = buyers.filter((b) => b.firm_id === firm.id);
    for (const agency of DEFAULT_GOVT_AGENCIES) {
      const defaultId = `buyer_${firm.id}_${agency.key}`;
      const exists = firmBuyers.some(
        (b) =>
          b.id === defaultId ||
          (!b.is_deleted && b.name.trim().toLowerCase() === agency.name.toLowerCase())
      );
      if (!exists) {
        const rec: Buyer = {
          id: defaultId,
          firm_id: firm.id,
          name: agency.name,
          type: 'govt_agency',
          mobile: '',
          is_active: true,
          created_at: buyerNow,
          updated_at: buyerNow,
          is_deleted: false,
        };
        buyerStore.put(rec);
        firmBuyers.push(rec);
      }
    }
  }

  await txDone(tx);
}

function ensureLinkedPartiesMigrated(): Promise<void> {
  if (!linkedMigrationPromise) {
    linkedMigrationPromise = runLinkedPartiesMigration().catch((err) => {
      linkedMigrationPromise = null;
      throw err;
    });
  }
  return linkedMigrationPromise;
}

function reqToPromise<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB request failed'));
  });
}

function txDone(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction failed'));
    tx.onabort = () => reject(tx.error || new Error('IndexedDB transaction aborted'));
  });
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function defaultSeasonStartDate(seasonYear: string): string {
  const m = /^(\d{4})/.exec((seasonYear || '').trim());
  const yr = m ? m[1] : String(new Date().getFullYear());
  return `${yr}-04-01`;
}

export function computeNextSeasonYear(currentYear: string): string {
  const clean = (currentYear || '').trim();
  const rangeMatch = /^(\d{4})-(\d{2})$/.exec(clean);
  if (rangeMatch) {
    const startY = Number(rangeMatch[1]) + 1;
    const endTwo = String((Number(rangeMatch[2]) + 1) % 100).padStart(2, '0');
    return `${startY}-${endTwo}`;
  }
  const singleMatch = /^(\d{4})$/.exec(clean);
  if (singleMatch) {
    return String(Number(singleMatch[1]) + 1);
  }
  return clean ? `${clean}-next` : `${new Date().getFullYear()}-${String((new Date().getFullYear() + 1) % 100).padStart(2, '0')}`;
}

async function getPref<T>(key: string, fallback: T): Promise<T> {
  const database = await openDB();
  const tx = database.transaction(PREFS_STORE, 'readonly');
  const row = (await reqToPromise(tx.objectStore(PREFS_STORE).get(key))) as
    | {key: string; value: T}
    | undefined;
  await txDone(tx);
  return row ? row.value : fallback;
}

async function setPref<T>(key: string, value: T): Promise<void> {
  const database = await openDB();
  const tx = database.transaction(PREFS_STORE, 'readwrite');
  tx.objectStore(PREFS_STORE).put({key, value});
  await txDone(tx);
}

async function _rawList<T extends BaseRecord>(
  tab: TabName,
  firmId?: string,
  includeDeleted = false
): Promise<T[]> {
  await ensureLinkedPartiesMigrated();
  const database = await openDB();
  const tx = database.transaction(tab, 'readonly');
  const store = tx.objectStore(tab);
  const all = (await reqToPromise(store.getAll())) as T[];
  await txDone(tx);

  return all
    .filter((row) => {
      if (!includeDeleted && row.is_deleted) return false;
      if (firmId && row.firm_id !== firmId) return false;
      return true;
    })
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

async function _rawSave<T extends BaseRecord>(
  tab: TabName,
  row: Partial<T> & {firm_id?: string}
): Promise<T> {
  const database = await openDB();
  const now = new Date().toISOString();
  const id = row.id?.trim() || newId();
  const firmId = tab === 'firms' ? row.firm_id?.trim() || id : row.firm_id?.trim() || '';

  if (!firmId) {
    throw new Error(`firm_id is required to save in ${tab}`);
  }

  const readTx = database.transaction(tab, 'readonly');
  const existing = (await reqToPromise(readTx.objectStore(tab).get(id))) as T | undefined;
  await txDone(readTx);

  let record = {
    ...existing,
    ...row,
    id,
    firm_id: firmId,
    created_at: existing?.created_at || row.created_at || now,
    updated_at: now,
    is_deleted: row.is_deleted ?? existing?.is_deleted ?? false,
  } as T;

  if (tab === 'kisan') {
    record = migrateKisanAadhaarFields(record as unknown as Record<string, unknown>).next as T;
  }

  const writeTx = database.transaction(tab, 'readwrite');
  writeTx.objectStore(tab).put(record);
  await txDone(writeTx);

  // When a brand-new firm is created, seed its default settings, crops, accounts, and season
  if (tab === 'firms' && !existing) {
    await _rawSave<FirmSettings>('firm_settings', {
      id: `settings_${id}`,
      firm_id: id,
      season_year: '2026-27',
      default_interest_rate_monthly: 1.5,
      udhaar_allocation_mode: 'interest_first',
      udhaar_free_days: 0,
    });
    for (const crop of DEFAULT_CROPS) {
      await _rawSave<FirmCropSetting>('firm_crop_settings', {
        id: `crop_${id}_${crop}`,
        firm_id: id,
        crop_code: crop,
        commission_per_quintal: 0,
        bag_weight_kg: getDefaultBagWeightKg(crop),
        is_active: true,
      });
    }
    await ensureRokerAccounts(id);
    await ensureSeasons(id);
    await ensureDefaultBuyers(id);
  }

  return record;
}

async function ensureSeasons(firmId: string): Promise<SeasonRecord[]> {
  const existing = await _rawList<SeasonRecord>('seasons', firmId, false);
  const settingsRows = await _rawList<FirmSettings>('firm_settings', firmId, false);
  const configuredYear = settingsRows[0]?.season_year?.trim() || '2026-27';

  const result = [...existing];
  if (result.length === 0) {
    const created = await _rawSave<SeasonRecord>('seasons', {
      id: `season_${firmId}_${configuredYear}`,
      firm_id: firmId,
      season_year: configuredYear,
      start_date: defaultSeasonStartDate(configuredYear),
      status: 'active',
    });
    result.push(created);
  } else if (!result.some((s) => s.season_year === configuredYear)) {
    const created = await _rawSave<SeasonRecord>('seasons', {
      id: `season_${firmId}_${configuredYear}`,
      firm_id: firmId,
      season_year: configuredYear,
      start_date: defaultSeasonStartDate(configuredYear),
      status: 'active',
    });
    result.push(created);
  }

  return result.sort((a, b) => {
    const cmp = (a.start_date || '').localeCompare(b.start_date || '');
    return cmp !== 0 ? cmp : a.created_at.localeCompare(b.created_at);
  });
}

async function getSelectedSeason(firmId: string): Promise<string> {
  const seasons = await ensureSeasons(firmId);
  let chosen = selectedSeasonByFirm.get(firmId);
  if (!chosen) {
    chosen = await getPref<string>(`selected_season_${firmId}`, '');
  }
  if (chosen && seasons.some((s) => s.season_year === chosen)) {
    selectedSeasonByFirm.set(firmId, chosen);
    return chosen;
  }
  const active =
    [...seasons].reverse().find((s) => s.status === 'active') || seasons[seasons.length - 1];
  const fallback = active?.season_year || '2026-27';
  selectedSeasonByFirm.set(firmId, fallback);
  return fallback;
}

async function setSelectedSeason(firmId: string, seasonYear: string): Promise<void> {
  selectedSeasonByFirm.set(firmId, seasonYear);
  await setPref(`selected_season_${firmId}`, seasonYear);
}

async function list<T extends BaseRecord>(
  tab: TabName,
  firmId?: string,
  options?: {includeDeleted?: boolean; seasonYear?: string | 'ALL'}
): Promise<T[]> {
  const rows = await _rawList<T>(tab, firmId, Boolean(options?.includeDeleted));
  if (!firmId || options?.seasonYear === 'ALL') {
    return rows;
  }

  if (SEASON_SCOPED_TABS.has(tab)) {
    const seasons = await ensureSeasons(firmId);
    const targetSeason = options?.seasonYear || (await getSelectedSeason(firmId));
    const earliestSeason = seasons[0]?.season_year || targetSeason;
    return rows.filter((r) => (r.season_year || earliestSeason) === targetSeason);
  }

  if (tab === 'kisan') {
    const seasons = await ensureSeasons(firmId);
    const targetSeason = options?.seasonYear || (await getSelectedSeason(firmId));
    const targetIdx = seasons.findIndex((s) => s.season_year === targetSeason);
    if (targetIdx >= 0 && seasons[targetIdx].status === 'closed') {
      // Project each Kisan's opening balance & opening interest back to what it was in targetSeason
      return rows.map((k) => {
        for (let i = targetIdx; i < seasons.length; i++) {
          const s = seasons[i];
          if (s.status !== 'closed' || !s.carry_forward_snapshot) continue;
          const snap = s.carry_forward_snapshot.find((item) => item.kisan_id === k.id);
          if (snap) {
            return {
              ...k,
              opening_balance: snap.prev_opening_balance,
              opening_interest_due: snap.prev_opening_interest_due,
              opening_balance_date: snap.prev_opening_balance_date || undefined,
            };
          }
        }
        return k;
      });
    }
  }

  return rows;
}

async function save<T extends BaseRecord>(
  tab: TabName,
  row: Partial<T> & {firm_id?: string},
  options?: {bypassSeasonLock?: boolean}
): Promise<T> {
  const database = await openDB();
  const id = row.id?.trim() || newId();
  const firmId = tab === 'firms' ? row.firm_id?.trim() || id : row.firm_id?.trim() || '';

  if (!firmId) {
    throw new Error(`firm_id is required to save in ${tab}`);
  }

  const readTx = database.transaction(tab, 'readonly');
  const existing = (await reqToPromise(readTx.objectStore(tab).get(id))) as T | undefined;
  await txDone(readTx);

  let effectiveRow: Partial<T> & {firm_id?: string} = {...row};

  if (!options?.bypassSeasonLock && (SEASON_SCOPED_TABS.has(tab) || tab === 'kisan')) {
    const seasons = await ensureSeasons(firmId);
    const targetSeason =
      SEASON_SCOPED_TABS.has(tab)
        ? row.season_year || existing?.season_year || (await getSelectedSeason(firmId))
        : await getSelectedSeason(firmId);
    const seasonRec = seasons.find((s) => s.season_year === targetSeason);
    if (seasonRec?.status === 'closed') {
      readOnlyListener?.(targetSeason);
      throw new Error(`Season ${targetSeason} is closed (read-only)`);
    }
    if (SEASON_SCOPED_TABS.has(tab) && !effectiveRow.season_year && !existing?.season_year) {
      effectiveRow = {...effectiveRow, season_year: targetSeason};
    }
  }

  return _rawSave<T>(tab, {...effectiveRow, id, firm_id: firmId});
}

async function remove(
  tab: TabName,
  id: string,
  options?: {bypassSeasonLock?: boolean}
): Promise<void> {
  const database = await openDB();
  const readTx = database.transaction(tab, 'readonly');
  const existing = (await reqToPromise(readTx.objectStore(tab).get(id))) as BaseRecord | undefined;
  await txDone(readTx);

  if (!existing) return;

  if (!options?.bypassSeasonLock && (SEASON_SCOPED_TABS.has(tab) || tab === 'kisan')) {
    const seasons = await ensureSeasons(existing.firm_id);
    const targetSeason =
      existing.season_year || (await getSelectedSeason(existing.firm_id));
    const seasonRec = seasons.find((s) => s.season_year === targetSeason);
    if (seasonRec?.status === 'closed') {
      readOnlyListener?.(targetSeason);
      throw new Error(`Season ${targetSeason} is closed (read-only)`);
    }
  }

  if (tab === 'buyers') {
    const refTx = database.transaction(['boli', 'lifting'], 'readonly');
    const [allBolis, allLiftings] = await Promise.all([
      reqToPromise(refTx.objectStore('boli').getAll()) as Promise<Boli[]>,
      reqToPromise(refTx.objectStore('lifting').getAll()) as Promise<Lifting[]>,
    ]);
    await txDone(refTx);
    const usedInBoli = allBolis.some(
      (b) => !b.is_deleted && b.firm_id === existing.firm_id && b.buyer_id === id
    );
    const usedInLifting = allLiftings.some(
      (l) => !l.is_deleted && l.firm_id === existing.firm_id && l.buyer_id === id
    );
    if (usedInBoli || usedInLifting) {
      throw new Error('Used buyer/agency cannot be deleted');
    }
  }

  const updated: BaseRecord = {
    ...existing,
    is_deleted: true,
    updated_at: new Date().toISOString(),
  };
  const writeTx = database.transaction(tab, 'readwrite');
  writeTx.objectStore(tab).put(updated);
  await txDone(writeTx);
}

async function ensureDefaultBuyers(firmId: string): Promise<void> {
  const database = await openDB();
  const tx = database.transaction('buyers', 'readwrite');
  const store = tx.objectStore('buyers');
  const all = (await reqToPromise(store.getAll())) as Buyer[];
  const firmBuyers = all.filter((b) => b.firm_id === firmId);
  const now = new Date().toISOString();
  for (const agency of DEFAULT_GOVT_AGENCIES) {
    const defaultId = `buyer_${firmId}_${agency.key}`;
    const exists = firmBuyers.some(
      (b) =>
        b.id === defaultId ||
        (!b.is_deleted && b.name.trim().toLowerCase() === agency.name.toLowerCase())
    );
    if (!exists) {
      const rec: Buyer = {
        id: defaultId,
        firm_id: firmId,
        name: agency.name,
        type: 'govt_agency',
        mobile: '',
        is_active: true,
        created_at: now,
        updated_at: now,
        is_deleted: false,
      };
      store.put(rec);
      firmBuyers.push(rec);
    }
  }
  await txDone(tx);
}

async function ensureRokerAccounts(firmId: string): Promise<RokerAccount[]> {
  const existing = await _rawList<RokerAccount>('roker_accounts', firmId, false);
  const result = [...existing];
  if (!existing.some((a) => a.account_type === 'cash')) {
    const cashAcc = await _rawSave<RokerAccount>('roker_accounts', {
      id: `acct_${firmId}_cash`,
      firm_id: firmId,
      name: 'ਨਕਦ (Cash)',
      account_type: 'cash',
      opening_balance: 0,
      is_active: true,
    });
    result.unshift(cashAcc);
  }
  if (!existing.some((a) => a.account_type === 'bank_upi')) {
    const bankAcc = await _rawSave<RokerAccount>('roker_accounts', {
      id: `acct_${firmId}_bank`,
      firm_id: firmId,
      name: 'ਬੈਂਕ / UPI',
      account_type: 'bank_upi',
      opening_balance: 0,
      is_active: true,
    });
    result.push(bankAcc);
  }
  return result;
}

async function ensureInitialFirm(): Promise<Firm[]> {
  const existing = await _rawList<Firm>('firms', undefined, false);
  if (existing.length > 0) return existing;

  const created = await _rawSave<Firm>('firms', {
    name: 'ਮੇਰੀ ਆੜ੍ਹਤ ਫਰਮ',
    address: '',
    mobile: '',
    license_no: '',
    logo_url: '',
  });
  return [created];
}

async function getLastBackupDate(): Promise<string | null> {
  return getPref<string | null>('last_backup_at', null);
}

async function setLastBackupDate(iso?: string): Promise<string> {
  const stamp = iso || new Date().toISOString();
  await setPref('last_backup_at', stamp);
  return stamp;
}

const IFSC_CACHE_PREF_KEY = 'ifsc_cache_v1';

async function getIfscCache(ifsc: string): Promise<IfscDetails | null> {
  const code = (ifsc || '').trim().toUpperCase();
  if (!code) return null;
  const cacheMap = await getPref<Record<string, IfscDetails>>(IFSC_CACHE_PREF_KEY, {});
  const entry = cacheMap[code];
  return entry && entry.bank_name ? entry : null;
}

async function setIfscCache(details: IfscDetails): Promise<void> {
  const code = (details.ifsc || '').trim().toUpperCase();
  if (!code || !details.bank_name) return;
  const cacheMap = await getPref<Record<string, IfscDetails>>(IFSC_CACHE_PREF_KEY, {});
  const nextMap: Record<string, IfscDetails> = {
    ...cacheMap,
    [code]: {
      ifsc: code,
      bank_name: details.bank_name,
      branch: details.branch || '',
      bank_city: details.bank_city || '',
      cached_at: new Date().toISOString(),
    },
  };
  await setPref(IFSC_CACHE_PREF_KEY, nextMap);
}

async function getPhoto(kisanId: string): Promise<KisanPhotoRecord | null> {
  if (!kisanId) return null;
  const database = await openDB();
  const tx = database.transaction(PHOTOS_STORE, 'readonly');
  const row = (await reqToPromise(tx.objectStore(PHOTOS_STORE).get(kisanId))) as
    | KisanPhotoRecord
    | undefined;
  await txDone(tx);
  return row && row.data_url ? row : null;
}

async function getPhotoMap(firmId?: string): Promise<Map<string, string>> {
  const database = await openDB();
  const tx = database.transaction(PHOTOS_STORE, 'readonly');
  const store = tx.objectStore(PHOTOS_STORE);
  const rows = (
    firmId
      ? await reqToPromise(store.index('firm_id').getAll(firmId))
      : await reqToPromise(store.getAll())
  ) as KisanPhotoRecord[];
  await txDone(tx);
  const map = new Map<string, string>();
  for (const r of rows) {
    if (r && r.kisan_id && r.data_url) {
      map.set(r.kisan_id, r.data_url);
    }
  }
  return map;
}

async function savePhoto(
  kisanId: string,
  firmId: string,
  dataUrl: string,
  meta?: {byteSize?: number; width?: number; height?: number}
): Promise<KisanPhotoRecord> {
  if (!kisanId || !firmId || !dataUrl) {
    throw new Error('kisanId, firmId, and dataUrl are required');
  }
  const database = await openDB();
  const record: KisanPhotoRecord = {
    kisan_id: kisanId,
    firm_id: firmId,
    data_url: dataUrl,
    byte_size: meta?.byteSize ?? estimateDataUrlBytes(dataUrl),
    width: meta?.width ?? 400,
    height: meta?.height ?? 400,
    updated_at: new Date().toISOString(),
  };
  const tx = database.transaction(PHOTOS_STORE, 'readwrite');
  tx.objectStore(PHOTOS_STORE).put(record);
  await txDone(tx);
  return record;
}

async function deletePhoto(kisanId: string): Promise<void> {
  if (!kisanId) return;
  const database = await openDB();
  const tx = database.transaction(PHOTOS_STORE, 'readwrite');
  tx.objectStore(PHOTOS_STORE).delete(kisanId);
  await txDone(tx);
}

async function getPhotoStats(firmId?: string): Promise<{count: number; totalBytes: number}> {
  const database = await openDB();
  const tx = database.transaction(PHOTOS_STORE, 'readonly');
  const store = tx.objectStore(PHOTOS_STORE);
  const rows = (
    firmId
      ? await reqToPromise(store.index('firm_id').getAll(firmId))
      : await reqToPromise(store.getAll())
  ) as KisanPhotoRecord[];
  await txDone(tx);
  let count = 0;
  let totalBytes = 0;
  for (const r of rows) {
    if (!r || !r.data_url) continue;
    count += 1;
    totalBytes += Number(r.byte_size) || estimateDataUrlBytes(r.data_url);
  }
  return {count, totalBytes};
}

export interface BackupValidationResult {
  valid: boolean;
  error?: string;
  summary?: {
    app: string;
    exportedAt?: string;
    firmsCount: number;
    totalRecords: number;
    photosCount: number;
    photosBytes: number;
    tabCounts: Record<TabName, number>;
  };
}

function emptyTabCounts(): Record<TabName, number> {
  const counts = {} as Record<TabName, number>;
  for (const t of TABS) counts[t] = 0;
  return counts;
}

function isValidBackupPhoto(item: unknown): item is KisanPhotoRecord {
  if (!item || typeof item !== 'object') return false;
  const r = item as Record<string, unknown>;
  return (
    typeof r.kisan_id === 'string' &&
    r.kisan_id.trim().length > 0 &&
    typeof r.firm_id === 'string' &&
    r.firm_id.trim().length > 0 &&
    typeof r.data_url === 'string' &&
    r.data_url.startsWith('data:image/')
  );
}

function validateBackup(jsonText: string): BackupValidationResult {
  try {
    const parsed = JSON.parse(jsonText) as {
      app?: unknown;
      exported_at?: unknown;
      tabs?: Partial<Record<TabName, unknown>>;
      photos?: unknown;
    };
    if (!parsed || typeof parsed !== 'object' || !parsed.tabs || typeof parsed.tabs !== 'object') {
      return {valid: false, error: 'Invalid backup structure: missing tabs object'};
    }

    const tabCounts = emptyTabCounts();
    let hasValidArray = false;
    let totalRecords = 0;

    for (const tab of TABS) {
      const arr = parsed.tabs[tab];
      if (arr === undefined) continue;
      if (!Array.isArray(arr)) {
        return {valid: false, error: `Invalid array in backup tab "${tab}"`};
      }
      hasValidArray = true;
      let validInTab = 0;
      for (const item of arr) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const hasFirm =
          tab === 'firms' || (typeof r.firm_id === 'string' && r.firm_id.trim().length > 0);
        if (hasFirm) {
          validInTab += 1;
        }
      }
      tabCounts[tab] = validInTab;
      totalRecords += validInTab;
    }

    if (!hasValidArray || totalRecords === 0 || tabCounts.firms === 0) {
      return {valid: false, error: 'Backup contains no valid firm records'};
    }

    let photosCount = 0;
    let photosBytes = 0;
    if (Array.isArray(parsed.photos)) {
      for (const item of parsed.photos) {
        if (isValidBackupPhoto(item)) {
          photosCount += 1;
          photosBytes += Number(item.byte_size) || estimateDataUrlBytes(item.data_url);
        }
      }
    }

    return {
      valid: true,
      summary: {
        app: typeof parsed.app === 'string' ? parsed.app : 'MandiKhata',
        exportedAt: typeof parsed.exported_at === 'string' ? parsed.exported_at : undefined,
        firmsCount: tabCounts.firms,
        totalRecords,
        photosCount,
        photosBytes,
        tabCounts,
      },
    };
  } catch (err) {
    return {
      valid: false,
      error: err instanceof Error ? err.message : 'Invalid JSON file',
    };
  }
}

async function exportBackup(options?: {includePhotos?: boolean}): Promise<string> {
  const includePhotos = options?.includePhotos ?? true;
  const tabsData = {} as Record<TabName, BaseRecord[]>;
  for (const tab of TABS) {
    tabsData[tab] = await _rawList<BaseRecord>(tab, undefined, true);
  }
  let photos: KisanPhotoRecord[] | undefined;
  if (includePhotos) {
    const database = await openDB();
    const tx = database.transaction(PHOTOS_STORE, 'readonly');
    const allPhotos = (await reqToPromise(tx.objectStore(PHOTOS_STORE).getAll())) as KisanPhotoRecord[];
    await txDone(tx);
    photos = allPhotos.filter((p) => p && p.kisan_id && p.data_url);
  }
  const now = new Date().toISOString();
  await setLastBackupDate(now);
  return JSON.stringify(
    {
      app: 'MandiKhata',
      version: 3,
      exported_at: now,
      tabs: tabsData,
      ...(includePhotos ? {photos: photos || []} : {}),
    },
    null,
    2
  );
}

async function importBackup(
  jsonText: string,
  mode: 'merge' | 'replace' = 'replace',
  options?: {includePhotos?: boolean}
): Promise<Record<TabName, number>> {
  const validation = validateBackup(jsonText);
  if (!validation.valid) {
    throw new Error(validation.error || 'Invalid backup file format');
  }

  const includePhotos = options?.includePhotos ?? true;
  const parsed = JSON.parse(jsonText) as {
    tabs: Partial<Record<TabName, unknown>>;
    photos?: unknown;
  };
  const database = await openDB();
  const counts = emptyTabCounts();
  const now = new Date().toISOString();

  const storeNames: string[] = includePhotos ? [...TABS, PHOTOS_STORE] : [...TABS];
  const tx = database.transaction(storeNames, 'readwrite');
  for (const tab of TABS) {
    const rawRows = parsed.tabs[tab];
    if (!Array.isArray(rawRows)) continue;

    const store = tx.objectStore(tab);
    if (mode === 'replace') {
      store.clear();
    }

    const existingMap = new Map<string, BaseRecord>();
    if (mode === 'merge') {
      const existingAll = (await reqToPromise(store.getAll())) as BaseRecord[];
      for (const ex of existingAll) {
        existingMap.set(ex.id, ex);
      }
    }

    for (const item of rawRows) {
      if (!item || typeof item !== 'object') continue;
      const r = item as Record<string, unknown>;
      const id = typeof r.id === 'string' && r.id.trim() ? r.id.trim() : newId();
      const firmId =
        tab === 'firms'
          ? typeof r.firm_id === 'string' && r.firm_id.trim()
            ? r.firm_id.trim()
            : id
          : typeof r.firm_id === 'string'
            ? r.firm_id.trim()
            : '';
      if (!firmId) continue;

      const normalized: BaseRecord & Record<string, unknown> = {
        ...r,
        id,
        firm_id: firmId,
        created_at: typeof r.created_at === 'string' ? r.created_at : now,
        updated_at: typeof r.updated_at === 'string' ? r.updated_at : now,
        is_deleted: Boolean(r.is_deleted),
      };

      if (mode === 'merge') {
        const cur = existingMap.get(id);
        if (cur && cur.updated_at > normalized.updated_at) {
          continue;
        }
      }

      store.put(normalized);
      counts[tab] += 1;
    }
  }

  if (includePhotos) {
    const photoStore = tx.objectStore(PHOTOS_STORE);
    if (mode === 'replace') {
      photoStore.clear();
    }
    const existingPhotos = new Map<string, KisanPhotoRecord>();
    if (mode === 'merge') {
      const allEx = (await reqToPromise(photoStore.getAll())) as KisanPhotoRecord[];
      for (const ex of allEx) {
        existingPhotos.set(ex.kisan_id, ex);
      }
    }
    if (Array.isArray(parsed.photos)) {
      for (const item of parsed.photos) {
        if (!isValidBackupPhoto(item)) continue;
        const normalizedPhoto: KisanPhotoRecord = {
          kisan_id: item.kisan_id.trim(),
          firm_id: item.firm_id.trim(),
          data_url: item.data_url,
          byte_size: Number(item.byte_size) || estimateDataUrlBytes(item.data_url),
          width: Number(item.width) || 400,
          height: Number(item.height) || 400,
          updated_at: typeof item.updated_at === 'string' ? item.updated_at : now,
        };
        if (mode === 'merge') {
          const cur = existingPhotos.get(normalizedPhoto.kisan_id);
          if (cur && cur.updated_at > normalizedPhoto.updated_at) {
            continue;
          }
        }
        photoStore.put(normalizedPhoto);
      }
    }
  }

  await txDone(tx);
  selectedSeasonByFirm.clear();
  linkedMigrationPromise = null;
  await ensureLinkedPartiesMigrated();
  return counts;
}

export interface SeasonCloseChecklist {
  seasonYear: string;
  draftHisaabCount: number;
  unsettledKisanCount: number;
  unfinalizedHisaabsCount: number;
  pendingPaymentBoliCount: number;
  pendingPaymentAmount: number;
  pendingLiftingBoliCount: number;
  pendingLiftingQtl: number;
  pendingLiftingBags: number;
  openDayCloseCount: number;
  openDayCloseDates: string[];
  aamadCount: number;
  boliCount: number;
  kisanCarryForwardPreview: Array<{
    kisan: Kisan;
    principalDue: number;
    interestDue: number;
    totalDue: number;
  }>;
}

async function getSeasonCloseChecklist(
  firmId: string,
  seasonYear: string,
  asOnDate: string
): Promise<SeasonCloseChecklist> {
  const [
    kisans,
    aamad,
    boli,
    payments,
    lifting,
    hisaab,
    udhaar,
    wapsi,
    labourPayments,
    rokerVouchers,
    dayCloses,
    settingsRows,
  ] = await Promise.all([
    list<Kisan>('kisan', firmId, {seasonYear}),
    list<Aamad>('aamad', firmId, {seasonYear}),
    list<Boli>('boli', firmId, {seasonYear}),
    list<KisanPayment>('kisan_payments', firmId, {seasonYear}),
    list<Lifting>('lifting', firmId, {seasonYear}),
    list<Hisaab>('hisaab', firmId, {seasonYear}),
    list<Udhaar>('udhaar', firmId, {seasonYear}),
    list<Wapsi>('wapsi', firmId, {seasonYear}),
    list<LabourPayment>('labour_payments', firmId, {seasonYear}),
    list<RokerVoucher>('roker_vouchers', firmId, {seasonYear}),
    list<RokerDayClose>('roker_day_close', firmId, {seasonYear}),
    _rawList<FirmSettings>('firm_settings', firmId, false),
  ]);

  const draftHisaabCount = hisaab.filter((h) => h.status === 'draft').length;
  const finalizedKisanIds = new Set(
    hisaab.filter((h) => h.status === 'final').map((h) => h.kisan_id)
  );
  const boliKisanIds = new Set(boli.map((b) => b.kisan_id));
  let unsettledKisanCount = 0;
  for (const kid of boliKisanIds) {
    if (!finalizedKisanIds.has(kid)) unsettledKisanCount += 1;
  }

  const paidByBoli = new Map<string, number>();
  for (const p of payments) {
    paidByBoli.set(p.boli_id, round2((paidByBoli.get(p.boli_id) || 0) + (Number(p.amount) || 0)));
  }
  let pendingPaymentBoliCount = 0;
  let pendingPaymentAmount = 0;
  for (const b of boli) {
    const paid = paidByBoli.get(b.id) || 0;
    const bal = round2((Number(b.net_for_kisan) || 0) - paid);
    if (bal > 0.01) {
      pendingPaymentBoliCount += 1;
      pendingPaymentAmount = round2(pendingPaymentAmount + bal);
    }
  }

  const liftedByBoli = new Map<string, {qtl: number; bags: number}>();
  for (const l of lifting) {
    const cur = liftedByBoli.get(l.boli_id) || {qtl: 0, bags: 0};
    cur.qtl = round2(cur.qtl + (Number(l.weight_qtl) || 0));
    cur.bags += Number(l.bags) || 0;
    liftedByBoli.set(l.boli_id, cur);
  }
  let pendingLiftingBoliCount = 0;
  let pendingLiftingQtl = 0;
  let pendingLiftingBags = 0;
  for (const b of boli) {
    const lifted = liftedByBoli.get(b.id) || {qtl: 0, bags: 0};
    const remQtl = round2((Number(b.weight_qtl) || 0) - lifted.qtl);
    const remBags = Math.max(0, (Number(b.bags) || 0) - lifted.bags);
    if (remQtl > 0.01) {
      pendingLiftingBoliCount += 1;
      pendingLiftingQtl = round2(pendingLiftingQtl + remQtl);
      pendingLiftingBags += remBags;
    }
  }

  const activeDates = new Set<string>();
  for (const p of payments) if (p.date) activeDates.add(p.date);
  for (const lp of labourPayments) if (lp.date) activeDates.add(lp.date);
  for (const w of wapsi) if (w.mode !== 'fasal_adjust' && w.date) activeDates.add(w.date);
  for (const u of udhaar) {
    if ((u.type === 'cash' || u.type === 'upi' || u.type === 'bank') && u.date) {
      activeDates.add(u.date);
    }
  }
  for (const l of lifting) {
    if (l.transport_paid_by === 'firm' && l.transport_payment_status === 'paid' && l.date) {
      activeDates.add(l.date);
    }
  }
  for (const v of rokerVouchers) if (v.date) activeDates.add(v.date);

  const lockedDates = new Set(dayCloses.filter((d) => d.is_locked).map((d) => d.date));
  const openDayCloseDates = Array.from(activeDates)
    .filter((d) => !lockedDates.has(d))
    .sort((a, b) => b.localeCompare(a));

  const settings = settingsRows[0];
  const allocationMode = settings?.udhaar_allocation_mode || 'interest_first';
  const freeDays = Math.max(0, Math.round(Number(settings?.udhaar_free_days ?? 0)));
  const defaultRateMonthly = Number(settings?.default_interest_rate_monthly ?? 1.5);

  const mainKisans = kisans.filter(isMainKisan);

  const kisanCarryForwardPreview = mainKisans
    .map((kisan) => {
      const ledger = calculateKisanUdhaarLedger({
        kisan,
        udhaarEntries: udhaar,
        wapsiEntries: wapsi,
        asOnDate,
        allocationMode,
        freeDays,
        defaultRateMonthly,
      });
      return {
        kisan,
        principalDue: ledger.principalDue,
        interestDue: ledger.interestDue,
        totalDue: ledger.totalDue,
      };
    })
    .filter((item) => item.totalDue > 0.01)
    .sort((a, b) => b.totalDue - a.totalDue);

  return {
    seasonYear,
    draftHisaabCount,
    unsettledKisanCount,
    unfinalizedHisaabsCount: draftHisaabCount + unsettledKisanCount,
    pendingPaymentBoliCount,
    pendingPaymentAmount,
    pendingLiftingBoliCount,
    pendingLiftingQtl,
    pendingLiftingBags,
    openDayCloseCount: openDayCloseDates.length,
    openDayCloseDates,
    aamadCount: aamad.length,
    boliCount: boli.length,
    kisanCarryForwardPreview,
  };
}

async function closeSeason(params: {
  firmId: string;
  seasonYear: string;
  closeDate: string;
  nextSeasonYear: string;
  nextStartDate: string;
}): Promise<{closedSeason: SeasonRecord; nextSeason: SeasonRecord}> {
  const {firmId, seasonYear, closeDate, nextSeasonYear, nextStartDate} = params;
  const cleanNext = nextSeasonYear.trim();
  if (!cleanNext || cleanNext === seasonYear) {
    throw new Error('Next season year must be different from closing season');
  }

  const seasons = await ensureSeasons(firmId);
  const current = seasons.find((s) => s.season_year === seasonYear);
  if (!current) {
    throw new Error('Season not found');
  }
  if (current.status === 'closed') {
    throw new Error('Season is already closed');
  }

  const [kisans, udhaar, wapsi, settingsRows] = await Promise.all([
    list<Kisan>('kisan', firmId, {seasonYear}),
    list<Udhaar>('udhaar', firmId, {seasonYear}),
    list<Wapsi>('wapsi', firmId, {seasonYear}),
    _rawList<FirmSettings>('firm_settings', firmId, false),
  ]);

  const settings = settingsRows[0];
  const allocationMode = settings?.udhaar_allocation_mode || 'interest_first';
  const freeDays = Math.max(0, Math.round(Number(settings?.udhaar_free_days ?? 0)));
  const defaultRateMonthly = Number(settings?.default_interest_rate_monthly ?? 1.5);

  const snapshot: SeasonCarryForwardItem[] = [];
  for (const k of kisans.filter(isMainKisan)) {
    const ledger = calculateKisanUdhaarLedger({
      kisan: k,
      udhaarEntries: udhaar,
      wapsiEntries: wapsi,
      asOnDate: closeDate,
      allocationMode,
      freeDays,
      defaultRateMonthly,
    });

    snapshot.push({
      kisan_id: k.id,
      prev_opening_balance: Number(k.opening_balance) || 0,
      prev_opening_interest_due: Number(k.opening_interest_due) || 0,
      prev_opening_balance_date: k.opening_balance_date || '',
      new_opening_balance: ledger.principalDue,
      new_opening_interest_due: ledger.interestDue,
      new_opening_balance_date: nextStartDate,
    });

    await _rawSave<Kisan>('kisan', {
      ...k,
      opening_balance: ledger.principalDue,
      opening_interest_due: ledger.interestDue,
      opening_balance_date: nextStartDate,
    });
  }

  const closedSeason = await _rawSave<SeasonRecord>('seasons', {
    ...current,
    status: 'closed',
    end_date: closeDate,
    closed_at: new Date().toISOString(),
    carry_forward_snapshot: snapshot,
  });

  const existingNext = seasons.find((s) => s.season_year === cleanNext);
  const nextSeason = await _rawSave<SeasonRecord>('seasons', {
    id: existingNext?.id || `season_${firmId}_${cleanNext}`,
    firm_id: firmId,
    season_year: cleanNext,
    start_date: nextStartDate,
    status: 'active',
  });

  if (settings) {
    await _rawSave<FirmSettings>('firm_settings', {
      ...settings,
      season_year: cleanNext,
    });
  }
  await setSelectedSeason(firmId, cleanNext);

  return {closedSeason, nextSeason};
}

async function reopenSeason(params: {
  firmId: string;
  seasonYear: string;
}): Promise<SeasonRecord> {
  const {firmId, seasonYear} = params;
  const seasons = await ensureSeasons(firmId);
  const idx = seasons.findIndex((s) => s.season_year === seasonYear);
  if (idx < 0) {
    throw new Error('Season not found');
  }
  const target = seasons[idx];
  if (target.status !== 'closed') {
    return target;
  }

  const laterSeasons = seasons.slice(idx + 1);
  for (const later of laterSeasons) {
    if (later.status === 'closed') {
      throw new Error(`Reopen ${later.season_year} first before reopening ${seasonYear}`);
    }
    for (const tab of SEASON_SCOPED_TABS) {
      const laterRows = await _rawList<BaseRecord>(tab, firmId, false);
      if (laterRows.some((r) => r.season_year === later.season_year)) {
        throw new Error(
          `Cannot reopen ${seasonYear} because ${later.season_year} already has entries`
        );
      }
    }
  }

  if (target.carry_forward_snapshot?.length) {
    const liveKisans = await _rawList<Kisan>('kisan', firmId, false);
    const liveMap = new Map(liveKisans.map((k) => [k.id, k]));
    for (const snap of target.carry_forward_snapshot) {
      const k = liveMap.get(snap.kisan_id);
      if (!k) continue;
      await _rawSave<Kisan>('kisan', {
        ...k,
        opening_balance: snap.prev_opening_balance,
        opening_interest_due: snap.prev_opening_interest_due,
        opening_balance_date: snap.prev_opening_balance_date || undefined,
      });
    }
  }

  for (const later of laterSeasons) {
    await _rawSave<SeasonRecord>('seasons', {
      ...later,
      is_deleted: true,
    });
  }

  const reopened = await _rawSave<SeasonRecord>('seasons', {
    ...target,
    status: 'active',
    end_date: undefined,
    reopened_at: new Date().toISOString(),
    carry_forward_snapshot: undefined,
  });

  const settingsRows = await _rawList<FirmSettings>('firm_settings', firmId, false);
  if (settingsRows[0]) {
    await _rawSave<FirmSettings>('firm_settings', {
      ...settingsRows[0],
      season_year: seasonYear,
    });
  }
  await setSelectedSeason(firmId, seasonYear);

  return reopened;
}

export const db = {
  list,
  save,
  remove,
  getPref,
  setPref,
  getPhoto,
  getPhotoMap,
  savePhoto,
  deletePhoto,
  getPhotoStats,
  ensureInitialFirm,
  ensureDefaultBuyers,
  ensureRokerAccounts,
  ensureSeasons,
  getSelectedSeason,
  setSelectedSeason,
  setReadOnlyListener,
  validateBackup,
  exportBackup,
  importBackup,
  getLastBackupDate,
  setLastBackupDate,
  getIfscCache,
  setIfscCache,
  getSeasonCloseChecklist,
  closeSeason,
  reopenSeason,
};
