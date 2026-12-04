import {getCropBagWeightKg} from './bagUtils';
import {getLinkedPartiesForMain, getMainKisans, isLinkedParty} from './linkedParties';
import type {
  Aamad,
  AamadStatus,
  Boli,
  Buyer,
  CropCode,
  FirmCropSetting,
  JForm,
  Kisan,
  LinkedRelation,
} from '../types/mandi';

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function toIntBags(val: unknown): number {
  const n = Math.round(Number(val) || 0);
  return n < 0 ? 0 : n;
}

export function normalizeISODate(d?: string | null): string {
  return (d || '').trim().slice(0, 10);
}

export function getLocalTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export interface BagsSplit {
  oldBags: number;
  newBags: number;
  totalBags: number;
}

/**
 * Rule 2: aamad_bags = old_bags + new_bags (if missing, bags)
 */
export function getSlipAamadBags(
  aamad: Pick<Aamad, 'bags' | 'old_bags' | 'new_bags'>
): BagsSplit {
  const hasSplit =
    (aamad.old_bags !== undefined && aamad.old_bags !== null) ||
    (aamad.new_bags !== undefined && aamad.new_bags !== null);
  if (hasSplit) {
    const oldBags = toIntBags(aamad.old_bags);
    const newBags = toIntBags(aamad.new_bags);
    return {
      oldBags,
      newBags,
      totalBags: oldBags + newBags,
    };
  }
  const fallback = toIntBags(aamad.bags);
  return {
    oldBags: 0,
    newBags: fallback,
    totalBags: fallback,
  };
}

/**
 * Rule 2: sold_bags = sum over Boli rows of (old_bags + new_bags, or bags if missing)
 */
export function getBoliBagsSplit(
  boli: Pick<Boli, 'bags' | 'old_bags' | 'new_bags'>
): BagsSplit {
  const hasSplit =
    (boli.old_bags !== undefined && boli.old_bags !== null) ||
    (boli.new_bags !== undefined && boli.new_bags !== null);
  if (hasSplit) {
    const oldBags = toIntBags(boli.old_bags);
    const newBags = toIntBags(boli.new_bags);
    return {
      oldBags,
      newBags,
      totalBags: oldBags + newBags,
    };
  }
  const fallback = toIntBags(boli.bags);
  return {
    oldBags: 0,
    newBags: fallback,
    totalBags: fallback,
  };
}

/**
 * Rule 2: balance_qtl = balance_bags * crop bag kg / 100 (null -> "-" if crop has no bag kg)
 */
export function computeBalanceQtl(
  balanceBags: number,
  cropCode: CropCode,
  cropSettings: FirmCropSetting[]
): number | null {
  const bagWeightKg = getCropBagWeightKg(cropSettings, cropCode);
  if (bagWeightKg === null || bagWeightKg <= 0) {
    return null;
  }
  return round2((balanceBags * bagWeightKg) / 100);
}

/**
 * Rule 5: Slip status (all dates):
 * sold=0 -> pending
 * balance>0 -> partly_sold
 * balance=0 -> sold
 * balance<0 -> over_sold (red)
 */
export function computeSlipStatus(aamadBags: number, soldBags: number): AamadStatus {
  const balance = aamadBags - soldBags;
  if (balance < 0) return 'over_sold';
  if (soldBags <= 0) return 'pending';
  if (balance === 0) return 'sold';
  return 'partly_sold';
}

export interface SlipBalanceResult {
  slipId: string;
  aamadOldBags: number;
  aamadNewBags: number;
  aamadBags: number;
  soldOldBags: number;
  soldNewBags: number;
  soldBags: number;
  soldQtl: number;
  balanceBags: number;
  remBags: number;
  remOldBags: number;
  remNewBags: number;
  balanceQtl: number | null;
  bagWeightKg: number | null;
  status: AamadStatus;
  allBolisHaveSplit: boolean;
}

/**
 * Rule 1, 2, 3, 5, 6:
 * Single source of truth for slip balance, remaining bags/qtl, and status.
 * Ignores is_deleted records and uses YYYY-MM-DD inclusive string comparison.
 */
export function computeSlipBalance(
  slip: Aamad,
  allBolis: Boli[],
  cropSettings: FirmCropSetting[],
  options?: {
    asOnDate?: string;
    excludeBoliIds?: Set<string>;
  }
): SlipBalanceResult {
  const asOn = normalizeISODate(options?.asOnDate);
  const excludeIds = options?.excludeBoliIds;

  const {oldBags: aamadOldBags, newBags: aamadNewBags, totalBags: aamadBags} =
    getSlipAamadBags(slip);

  let soldOldBags = 0;
  let soldNewBags = 0;
  let soldBags = 0;
  let soldQtl = 0;
  let allBolisHaveSplit = true;

  if (!slip.is_deleted) {
    for (const b of allBolis) {
      if (b.is_deleted) continue;
      if (b.aamad_id !== slip.id) continue;
      if (excludeIds && excludeIds.has(b.id)) continue;
      const bDate = normalizeISODate(b.date);
      if (asOn && bDate > asOn) continue;

      const split = getBoliBagsSplit(b);
      const hasSplit =
        (b.old_bags !== undefined && b.old_bags !== null) ||
        (b.new_bags !== undefined && b.new_bags !== null);
      if (!hasSplit) {
        allBolisHaveSplit = false;
      }
      soldOldBags += split.oldBags;
      soldNewBags += split.newBags;
      soldBags += split.totalBags;
      soldQtl = round2(soldQtl + (Number(b.weight_qtl) || 0));
    }
  }

  const balanceBags = aamadBags - soldBags;
  const remBags = Math.max(0, balanceBags);

  let remOldBags = 0;
  let remNewBags = 0;
  if (allBolisHaveSplit) {
    remOldBags = Math.min(Math.max(0, aamadOldBags - soldOldBags), remBags);
    remNewBags = Math.max(0, remBags - remOldBags);
  } else {
    remOldBags = Math.min(aamadOldBags, remBags);
    remNewBags = Math.max(0, remBags - remOldBags);
  }

  const bagWeightKg = getCropBagWeightKg(cropSettings, slip.crop_code);
  const balanceQtl = computeBalanceQtl(balanceBags, slip.crop_code, cropSettings);
  const status = computeSlipStatus(aamadBags, soldBags);

  return {
    slipId: slip.id,
    aamadOldBags,
    aamadNewBags,
    aamadBags,
    soldOldBags,
    soldNewBags,
    soldBags,
    soldQtl,
    balanceBags,
    remBags,
    remOldBags,
    remNewBags,
    balanceQtl,
    bagWeightKg,
    status,
    allBolisHaveSplit,
  };
}

/**
 * Rule 5: Aamad status always uses computeSlipStatus across all dates.
 */
export function computeNextAamadStatus(
  slip: Aamad,
  allBolis: Boli[],
  cropSettings: FirmCropSetting[]
): AamadStatus {
  return computeSlipBalance(slip, allBolis, cropSettings).status;
}

/**
 * Rule 3: Filter active Aamad slips by season/crop, and keep only active Bolis
 * whose parent Aamad slip is active and included (Boli follows its slip).
 */
export function filterActiveSlipsAndBolis(
  aamads: Aamad[],
  bolis: Boli[],
  options?: {
    cropFilter?: CropCode | 'all';
    seasonYear?: string | 'ALL';
    asOnDate?: string;
  }
): {
  slips: Aamad[];
  slipMap: Map<string, Aamad>;
  bolis: Boli[];
} {
  const cropFilter = options?.cropFilter ?? 'all';
  const seasonYear = options?.seasonYear;
  const asOn = normalizeISODate(options?.asOnDate);

  const slips = aamads.filter((a) => {
    if (a.is_deleted) return false;
    if (cropFilter !== 'all' && a.crop_code !== cropFilter) return false;
    if (seasonYear && seasonYear !== 'ALL' && a.season_year && a.season_year !== seasonYear) {
      return false;
    }
    if (asOn && normalizeISODate(a.date) > asOn) return false;
    return true;
  });

  const slipMap = new Map(slips.map((s) => [s.id, s]));

  const validBolis = bolis.filter((b) => {
    if (b.is_deleted) return false;
    const parentSlip = slipMap.get(b.aamad_id);
    if (!parentSlip) return false;
    if (asOn && normalizeISODate(b.date) > asOn) return false;
    return true;
  });

  return {slips, slipMap, bolis: validBolis};
}

export type BoliValidationErrorCode = 'date_before_aamad' | 'exceeds_aamad_bags';

export interface BoliValidationResult {
  valid: boolean;
  code?: BoliValidationErrorCode;
  slipDate?: string;
  boliDate?: string;
  aamadBags: number;
  alreadySoldBags: number;
  candidateBags: number;
  remainingBags: number;
}

/**
 * Rule 4:
 * - Block Boli date earlier than its Aamad date (YYYY-MM-DD string compare)
 * - Block sold above aamad_bags (excluding the edited row(s) when editing)
 */
export function validateBoliAgainstSlip(params: {
  slip: Aamad;
  boliDate: string;
  candidateBags: number;
  existingBolis: Boli[];
  excludeBoliIds?: Set<string>;
}): BoliValidationResult {
  const {slip, boliDate, candidateBags, existingBolis, excludeBoliIds} = params;
  const bDate = normalizeISODate(boliDate);
  const sDate = normalizeISODate(slip.date);
  const {totalBags: aamadBags} = getSlipAamadBags(slip);

  let alreadySoldBags = 0;
  for (const b of existingBolis) {
    if (b.is_deleted) continue;
    if (b.aamad_id !== slip.id) continue;
    if (excludeBoliIds && excludeBoliIds.has(b.id)) continue;
    alreadySoldBags += getBoliBagsSplit(b).totalBags;
  }

  const remainingBags = Math.max(0, aamadBags - alreadySoldBags);

  if (bDate && sDate && bDate < sDate) {
    return {
      valid: false,
      code: 'date_before_aamad',
      slipDate: sDate,
      boliDate: bDate,
      aamadBags,
      alreadySoldBags,
      candidateBags,
      remainingBags,
    };
  }

  if (alreadySoldBags + candidateBags > aamadBags) {
    return {
      valid: false,
      code: 'exceeds_aamad_bags',
      slipDate: sDate,
      boliDate: bDate,
      aamadBags,
      alreadySoldBags,
      candidateBags,
      remainingBags,
    };
  }

  return {
    valid: true,
    slipDate: sDate,
    boliDate: bDate,
    aamadBags,
    alreadySoldBags,
    candidateBags,
    remainingBags,
  };
}

/**
 * Rule 4: Block deleting an Aamad slip that has active Boli.
 */
export function canDeleteAamadSlip(
  slipId: string,
  allBolis: Boli[]
): {allowed: boolean; activeBoliCount: number} {
  let activeBoliCount = 0;
  for (const b of allBolis) {
    if (!b.is_deleted && b.aamad_id === slipId) {
      activeBoliCount += 1;
    }
  }
  return {
    allowed: activeBoliCount === 0,
    activeBoliCount,
  };
}

/**
 * Helper to aggregate balance_qtl across multiple slips.
 * Rule 2: Returns null ("-") if any crop in the balance has no configured bag kg,
 * or if there are zero slips under a crop filter with no bag kg.
 */
function aggregateSlipsBalanceQtl(
  slipBalances: Array<{slip: Aamad; balanceBags: number; balanceQtl: number | null}>,
  cropSettings: FirmCropSetting[],
  cropFilter: CropCode | 'all'
): number | null {
  if (slipBalances.length === 0) {
    if (cropFilter !== 'all') {
      const kg = getCropBagWeightKg(cropSettings, cropFilter);
      return kg !== null && kg > 0 ? 0 : null;
    }
    return 0;
  }

  let hasAnyNonZeroWithMissingKg = false;
  let allMissingKg = true;
  let sumQtl = 0;

  for (const item of slipBalances) {
    if (item.balanceQtl !== null) {
      allMissingKg = false;
      sumQtl = round2(sumQtl + item.balanceQtl);
    } else if (item.balanceBags !== 0) {
      hasAnyNonZeroWithMissingKg = true;
    }
  }

  if (hasAnyNonZeroWithMissingKg || allMissingKg) {
    return null;
  }
  return round2(sumQtl);
}

export interface KisanBalanceListRow {
  kisan: Kisan;
  aamadBags: number;
  soldBags: number;
  balanceBags: number;
  balanceQtl: number | null;
  status: AamadStatus;
  slipCount: number;
}

export interface KisanBalanceListResult {
  rows: KisanBalanceListRow[];
  totals: {
    kisanCount: number;
    aamadBags: number;
    soldBags: number;
    balanceBags: number;
    balanceQtl: number | null;
  };
}

/**
 * Rule 8: A to Z list of main kisans by name, "As on" date (default today),
 * filter only balance > 0, search, totals row.
 */
export function buildKisanBalanceList(params: {
  kisans: Kisan[];
  aamads: Aamad[];
  bolis: Boli[];
  cropSettings: FirmCropSetting[];
  asOnDate: string;
  cropFilter?: CropCode | 'all';
  seasonYear?: string | 'ALL';
  onlyPositiveBalance?: boolean;
  searchQuery?: string;
}): KisanBalanceListResult {
  const {
    kisans,
    aamads,
    bolis,
    cropSettings,
    asOnDate,
    cropFilter = 'all',
    seasonYear = 'ALL',
    onlyPositiveBalance = false,
    searchQuery = '',
  } = params;

  const {slips, bolis: validBolis} = filterActiveSlipsAndBolis(aamads, bolis, {
    cropFilter,
    seasonYear,
    asOnDate,
  });

  // Group slips by owner (Aamad.kisan_id)
  const slipsByOwner = new Map<string, Aamad[]>();
  for (const s of slips) {
    const arr = slipsByOwner.get(s.kisan_id) || [];
    arr.push(s);
    slipsByOwner.set(s.kisan_id, arr);
  }

  const mainKisans = getMainKisans(kisans)
    .filter((k) => !k.is_deleted)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}));

  const q = searchQuery.trim().toLowerCase();

  const allRows: KisanBalanceListRow[] = [];
  for (const kisan of mainKisans) {
    const ownerSlips = slipsByOwner.get(kisan.id) || [];
    let aamadBags = 0;
    let soldBags = 0;
    const slipBalances: Array<{slip: Aamad; balanceBags: number; balanceQtl: number | null}> = [];

    for (const slip of ownerSlips) {
      const bal = computeSlipBalance(slip, validBolis, cropSettings, {asOnDate});
      aamadBags += bal.aamadBags;
      soldBags += bal.soldBags;
      slipBalances.push({
        slip,
        balanceBags: bal.balanceBags,
        balanceQtl: bal.balanceQtl,
      });
    }

    const balanceBags = aamadBags - soldBags;
    const balanceQtl = aggregateSlipsBalanceQtl(slipBalances, cropSettings, cropFilter);
    const status = computeSlipStatus(aamadBags, soldBags);

    if (onlyPositiveBalance && balanceBags <= 0) continue;

    if (q) {
      const matches =
        kisan.name.toLowerCase().includes(q) ||
        kisan.code.toLowerCase().includes(q) ||
        (kisan.village || '').toLowerCase().includes(q) ||
        (kisan.mobile || '').toLowerCase().includes(q);
      if (!matches) continue;
    }

    allRows.push({
      kisan,
      aamadBags,
      soldBags,
      balanceBags,
      balanceQtl,
      status,
      slipCount: ownerSlips.length,
    });
  }

  let totalAamadBags = 0;
  let totalSoldBags = 0;
  let totalBalanceBags = 0;
  let totalBalanceQtlSum = 0;
  let anyQtlNull = false;

  for (const row of allRows) {
    totalAamadBags += row.aamadBags;
    totalSoldBags += row.soldBags;
    totalBalanceBags += row.balanceBags;
    if (row.balanceQtl === null) {
      if (row.balanceBags !== 0 || cropFilter !== 'all') {
        anyQtlNull = true;
      }
    } else {
      totalBalanceQtlSum = round2(totalBalanceQtlSum + row.balanceQtl);
    }
  }

  if (allRows.length === 0 && cropFilter !== 'all') {
    const kg = getCropBagWeightKg(cropSettings, cropFilter);
    if (kg === null || kg <= 0) anyQtlNull = true;
  }

  return {
    rows: allRows,
    totals: {
      kisanCount: allRows.length,
      aamadBags: totalAamadBags,
      soldBags: totalSoldBags,
      balanceBags: totalBalanceBags,
      balanceQtl: anyQtlNull ? null : round2(totalBalanceQtlSum),
    },
  };
}

export interface KisanDetailPartyRow {
  partyId: string;
  partyName: string;
  isMain: boolean;
  relation: LinkedRelation | 'self';
  bagsSold: number;
  qtl: number;
  amount: number;
}

export interface KisanDetailSlipRow {
  slipId: string;
  date: string;
  slipNo: string;
  cropCode: CropCode;
  aamadBags: number;
  soldBags: number;
  balanceBags: number;
  balanceQtl: number | null;
  status: AamadStatus;
}

export interface KisanDetailAamadRangeRow {
  slipId: string;
  date: string;
  slipNo: string;
  cropCode: CropCode;
  oldBags: number;
  newBags: number;
  totalBags: number;
  qtl: number;
}

export interface KisanDetailBoliRangeRow {
  boliId: string;
  date: string;
  jformNo: string;
  partyId: string;
  partyName: string;
  isMainParty: boolean;
  relation: LinkedRelation | 'self';
  buyerName: string;
  slipNo: string;
  cropCode: CropCode;
  oldBags: number;
  newBags: number;
  totalBags: number;
  qtl: number;
  rate: number;
  amount: number;
}

export interface KisanDetailLedgerRow {
  id: string;
  kind: 'aamad' | 'boli';
  date: string;
  refNo: string;
  cropCode: CropCode;
  particulars: string;
  oldBags: number;
  newBags: number;
  plusBags: number;
  minusBags: number;
  balanceAfter: number;
}

export interface KisanBalanceDetailResult {
  mainKisan: Kisan | undefined;
  fromDate: string;
  toDate: string;
  cards: {
    aamadBags: number;
    soldBags: number;
    balanceBags: number;
    balanceQtl: number | null;
    status: AamadStatus;
  };
  partyWise: {
    rows: KisanDetailPartyRow[];
    totals: {bagsSold: number; qtl: number; amount: number};
  };
  slipWise: {
    rows: KisanDetailSlipRow[];
    totals: {aamadBags: number; soldBags: number; balanceBags: number; balanceQtl: number | null};
  };
  aamadInRange: {
    rows: KisanDetailAamadRangeRow[];
    totals: {oldBags: number; newBags: number; totalBags: number; qtl: number};
  };
  boliInRange: {
    rows: KisanDetailBoliRangeRow[];
    totals: {oldBags: number; newBags: number; totalBags: number; qtl: number; amount: number};
  };
  ledger: {
    openingBalanceBags: number;
    openingAamadBags: number;
    openingSoldBags: number;
    rows: KisanDetailLedgerRow[];
    closingBalanceBags: number;
  };
  reconciliation: {
    hasMismatch: boolean;
    mismatches: string[];
  };
}

/**
 * Rule 9: Kisan detail view with From-To dates (closing = as on To date)
 * and cross-section CHECK reconciliation.
 */
export function buildKisanBalanceDetail(params: {
  mainKisanId: string;
  fromDate: string;
  toDate: string;
  kisans: Kisan[];
  aamads: Aamad[];
  bolis: Boli[];
  jforms: JForm[];
  buyers: Buyer[];
  cropSettings: FirmCropSetting[];
  cropFilter?: CropCode | 'all';
  seasonYear?: string | 'ALL';
}): KisanBalanceDetailResult {
  const {
    mainKisanId,
    fromDate,
    toDate,
    kisans,
    aamads,
    bolis,
    jforms,
    buyers,
    cropSettings,
    cropFilter = 'all',
    seasonYear = 'ALL',
  } = params;

  const cleanFrom = normalizeISODate(fromDate);
  const cleanTo = normalizeISODate(toDate);

  const kisanMap = new Map(kisans.map((k) => [k.id, k]));
  const buyerMap = new Map(buyers.map((b) => [b.id, b]));
  const jformByBoli = new Map(
    jforms.filter((jf) => !jf.is_deleted).map((jf) => [jf.boli_id, jf])
  );
  const mainKisan = kisanMap.get(mainKisanId);

  // Closing scope: all active slips owned by mainKisanId up to To date, and valid Bolis up to To date
  const {slips: allActiveSlipsUpToTo, slipMap, bolis: allValidBolisUpToTo} =
    filterActiveSlipsAndBolis(aamads, bolis, {
      cropFilter,
      seasonYear,
      asOnDate: cleanTo || undefined,
    });

  const kisanSlipsUpToTo = allActiveSlipsUpToTo
    .filter((s) => s.kisan_id === mainKisanId)
    .sort((a, b) => {
      const ad = normalizeISODate(a.date);
      const bd = normalizeISODate(b.date);
      if (ad !== bd) return ad.localeCompare(bd);
      const sc = (a.slip_no || '').localeCompare(b.slip_no || '');
      return sc !== 0 ? sc : a.created_at.localeCompare(b.created_at);
    });

  const kisanSlipIds = new Set(kisanSlipsUpToTo.map((s) => s.id));
  const kisanBolisUpToTo = allValidBolisUpToTo
    .filter((b) => kisanSlipIds.has(b.aamad_id))
    .sort((a, b) => {
      const ad = normalizeISODate(a.date);
      const bd = normalizeISODate(b.date);
      if (ad !== bd) return ad.localeCompare(bd);
      return a.created_at.localeCompare(b.created_at);
    });

  // c. Slip-wise (as on To date) + a. Cards (as on To date)
  const slipRows: KisanDetailSlipRow[] = [];
  let cardsAamadBags = 0;
  let cardsSoldBags = 0;
  const slipBalanceAgg: Array<{slip: Aamad; balanceBags: number; balanceQtl: number | null}> = [];

  for (const slip of kisanSlipsUpToTo) {
    const bal = computeSlipBalance(slip, kisanBolisUpToTo, cropSettings, {
      asOnDate: cleanTo || undefined,
    });
    cardsAamadBags += bal.aamadBags;
    cardsSoldBags += bal.soldBags;
    slipBalanceAgg.push({
      slip,
      balanceBags: bal.balanceBags,
      balanceQtl: bal.balanceQtl,
    });
    slipRows.push({
      slipId: slip.id,
      date: normalizeISODate(slip.date),
      slipNo: slip.slip_no,
      cropCode: slip.crop_code,
      aamadBags: bal.aamadBags,
      soldBags: bal.soldBags,
      balanceBags: bal.balanceBags,
      balanceQtl: bal.balanceQtl,
      status: bal.status,
    });
  }

  const cardsBalanceBags = cardsAamadBags - cardsSoldBags;
  const cardsBalanceQtl = aggregateSlipsBalanceQtl(
    slipBalanceAgg,
    cropSettings,
    cropFilter
  );
  const cardsStatus = computeSlipStatus(cardsAamadBags, cardsSoldBags);

  // b. Party-wise (main first, then ALL linked parties including 0s; plus any orphaned historical party on Boli)
  const activeLinkedParties = getLinkedPartiesForMain(
    kisans.filter((k) => !k.is_deleted),
    mainKisanId
  ).sort((a, b) => a.name.localeCompare(b.name, undefined, {sensitivity: 'base'}));

  const partyAggMap = new Map<
    string,
    {bagsSold: number; qtl: number; amount: number}
  >();

  let totalBoliAmountUpToTo = 0;
  let totalBoliQtlUpToTo = 0;

  for (const b of kisanBolisUpToTo) {
    const partyId = b.party_kisan_id || b.kisan_id || mainKisanId;
    const bagsSold = getBoliBagsSplit(b).totalBags;
    const qtl = Number(b.weight_qtl) || 0;
    const amt = Number(b.total_amount) || 0;

    totalBoliQtlUpToTo = round2(totalBoliQtlUpToTo + qtl);
    totalBoliAmountUpToTo = round2(totalBoliAmountUpToTo + amt);

    const cur = partyAggMap.get(partyId) || {bagsSold: 0, qtl: 0, amount: 0};
    cur.bagsSold += bagsSold;
    cur.qtl = round2(cur.qtl + qtl);
    cur.amount = round2(cur.amount + amt);
    partyAggMap.set(partyId, cur);
  }

  const partyRows: KisanDetailPartyRow[] = [];
  const seenPartyIds = new Set<string>();

  // Main kisan first
  const mainAgg = partyAggMap.get(mainKisanId) || {bagsSold: 0, qtl: 0, amount: 0};
  partyRows.push({
    partyId: mainKisanId,
    partyName: mainKisan?.name || '—',
    isMain: true,
    relation: 'self',
    bagsSold: mainAgg.bagsSold,
    qtl: mainAgg.qtl,
    amount: mainAgg.amount,
  });
  seenPartyIds.add(mainKisanId);

  // All current linked parties (including 0s)
  for (const lp of activeLinkedParties) {
    const agg = partyAggMap.get(lp.id) || {bagsSold: 0, qtl: 0, amount: 0};
    partyRows.push({
      partyId: lp.id,
      partyName: lp.name,
      isMain: false,
      relation: lp.relation || 'other',
      bagsSold: agg.bagsSold,
      qtl: agg.qtl,
      amount: agg.amount,
    });
    seenPartyIds.add(lp.id);
  }

  // Any historical/unlinked/soft-deleted party referenced in Boli on this main kisan's slips
  for (const [partyId, agg] of partyAggMap.entries()) {
    if (seenPartyIds.has(partyId)) continue;
    const pObj = kisanMap.get(partyId);
    partyRows.push({
      partyId,
      partyName: pObj?.name || '—',
      isMain: false,
      relation: pObj && isLinkedParty(pObj) ? pObj.relation || 'other' : 'other',
      bagsSold: agg.bagsSold,
      qtl: agg.qtl,
      amount: agg.amount,
    });
    seenPartyIds.add(partyId);
  }

  const partyTotals = {
    bagsSold: partyRows.reduce((s, r) => s + r.bagsSold, 0),
    qtl: round2(partyRows.reduce((s, r) => s + r.qtl, 0)),
    amount: round2(partyRows.reduce((s, r) => s + r.amount, 0)),
  };

  // d. Aamad in range [fromDate, toDate]
  const aamadRangeRows: KisanDetailAamadRangeRow[] = [];
  let aRangeOld = 0;
  let aRangeNew = 0;
  let aRangeTotal = 0;
  let aRangeQtl = 0;

  let openingAamadBags = 0;

  for (const slip of kisanSlipsUpToTo) {
    const sDate = normalizeISODate(slip.date);
    const {oldBags, newBags, totalBags} = getSlipAamadBags(slip);
    const qtl = round2(Number(slip.weight_qtl) || 0);

    if (cleanFrom && sDate < cleanFrom) {
      openingAamadBags += totalBags;
      continue;
    }

    aRangeOld += oldBags;
    aRangeNew += newBags;
    aRangeTotal += totalBags;
    aRangeQtl = round2(aRangeQtl + qtl);

    aamadRangeRows.push({
      slipId: slip.id,
      date: sDate,
      slipNo: slip.slip_no,
      cropCode: slip.crop_code,
      oldBags,
      newBags,
      totalBags,
      qtl,
    });
  }

  // e. Boli in range [fromDate, toDate]
  const boliRangeRows: KisanDetailBoliRangeRow[] = [];
  let bRangeOld = 0;
  let bRangeNew = 0;
  let bRangeTotal = 0;
  let bRangeQtl = 0;
  let bRangeAmount = 0;

  let openingSoldBags = 0;

  for (const b of kisanBolisUpToTo) {
    const bDate = normalizeISODate(b.date);
    const {oldBags, newBags, totalBags} = getBoliBagsSplit(b);
    const qtl = round2(Number(b.weight_qtl) || 0);
    const rate = round2(Number(b.rate_per_qtl) || 0);
    const amount = round2(Number(b.total_amount) || 0);

    if (cleanFrom && bDate < cleanFrom) {
      openingSoldBags += totalBags;
      continue;
    }

    const parentSlip = slipMap.get(b.aamad_id);
    const partyId = b.party_kisan_id || b.kisan_id || mainKisanId;
    const partyObj = kisanMap.get(partyId);
    const isMainParty = partyId === mainKisanId || !partyObj || !isLinkedParty(partyObj);
    const relation: LinkedRelation | 'self' = isMainParty
      ? 'self'
      : partyObj?.relation || 'other';
    const jf = jformByBoli.get(b.id);
    const buyer = buyerMap.get(b.buyer_id);

    bRangeOld += oldBags;
    bRangeNew += newBags;
    bRangeTotal += totalBags;
    bRangeQtl = round2(bRangeQtl + qtl);
    bRangeAmount = round2(bRangeAmount + amount);

    boliRangeRows.push({
      boliId: b.id,
      date: bDate,
      jformNo: jf?.jform_no || '—',
      partyId,
      partyName: partyObj?.name || mainKisan?.name || '—',
      isMainParty,
      relation,
      buyerName: buyer?.name || '—',
      slipNo: parentSlip?.slip_no || '—',
      cropCode: parentSlip?.crop_code || b.crop_code,
      oldBags,
      newBags,
      totalBags,
      qtl,
      rate,
      amount,
    });
  }

  // f. Running ledger (aamad +, boli -); Rule 6: same date -> Aamad before Boli
  const openingBalanceBags = openingAamadBags - openingSoldBags;

  type RawLedgerEvent = Omit<KisanDetailLedgerRow, 'balanceAfter'> & {sortTie: string};
  const rawEvents: RawLedgerEvent[] = [];

  for (const a of aamadRangeRows) {
    rawEvents.push({
      id: `a_${a.slipId}`,
      kind: 'aamad',
      date: a.date,
      refNo: a.slipNo,
      cropCode: a.cropCode,
      particulars: a.slipNo,
      oldBags: a.oldBags,
      newBags: a.newBags,
      plusBags: a.totalBags,
      minusBags: 0,
      sortTie: a.slipNo,
    });
  }

  for (const b of boliRangeRows) {
    rawEvents.push({
      id: `b_${b.boliId}`,
      kind: 'boli',
      date: b.date,
      refNo: b.jformNo !== '—' ? b.jformNo : b.slipNo,
      cropCode: b.cropCode,
      particulars: `${b.partyName} · ${b.buyerName} (${b.slipNo})`,
      oldBags: b.oldBags,
      newBags: b.newBags,
      plusBags: 0,
      minusBags: b.totalBags,
      sortTie: b.jformNo,
    });
  }

  rawEvents.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.kind !== b.kind) return a.kind === 'aamad' ? -1 : 1; // Rule 6: Aamad before Boli
    return a.sortTie.localeCompare(b.sortTie);
  });

  let runningBalance = openingBalanceBags;
  const ledgerRows: KisanDetailLedgerRow[] = rawEvents.map(({sortTie: _tie, ...ev}) => {
    runningBalance += ev.plusBags - ev.minusBags;
    return {
      ...ev,
      balanceAfter: runningBalance,
    };
  });

  // Slip-wise totals
  const slipTotalsAamad = slipRows.reduce((s, r) => s + r.aamadBags, 0);
  const slipTotalsSold = slipRows.reduce((s, r) => s + r.soldBags, 0);
  const slipTotalsBalance = slipRows.reduce((s, r) => s + r.balanceBags, 0);

  // Reconciliation CHECK across all sections
  const mismatches: string[] = [];
  if (cardsAamadBags !== slipTotalsAamad) {
    mismatches.push(`Cards Aamad (${cardsAamadBags}) != Slip-wise Aamad (${slipTotalsAamad})`);
  }
  if (cardsSoldBags !== slipTotalsSold) {
    mismatches.push(`Cards Sold (${cardsSoldBags}) != Slip-wise Sold (${slipTotalsSold})`);
  }
  if (cardsBalanceBags !== slipTotalsBalance) {
    mismatches.push(`Cards Balance (${cardsBalanceBags}) != Slip-wise Balance (${slipTotalsBalance})`);
  }
  if (cardsSoldBags !== partyTotals.bagsSold) {
    mismatches.push(`Cards Sold (${cardsSoldBags}) != Party-wise Sold (${partyTotals.bagsSold})`);
  }
  if (cardsBalanceBags !== runningBalance) {
    mismatches.push(`Cards Balance (${cardsBalanceBags}) != Ledger Closing (${runningBalance})`);
  }
  if (openingAamadBags + aRangeTotal !== cardsAamadBags) {
    mismatches.push(
      `Opening + Range Aamad (${openingAamadBags + aRangeTotal}) != Closing Aamad (${cardsAamadBags})`
    );
  }
  if (openingSoldBags + bRangeTotal !== cardsSoldBags) {
    mismatches.push(
      `Opening + Range Sold (${openingSoldBags + bRangeTotal}) != Closing Sold (${cardsSoldBags})`
    );
  }
  if (Math.abs(partyTotals.amount - totalBoliAmountUpToTo) > 0.01) {
    mismatches.push(
      `Party-wise Amount (${partyTotals.amount}) != Total Boli Amount (${totalBoliAmountUpToTo})`
    );
  }
  if (Math.abs(partyTotals.qtl - totalBoliQtlUpToTo) > 0.01) {
    mismatches.push(
      `Party-wise Qtl (${partyTotals.qtl}) != Total Boli Qtl (${totalBoliQtlUpToTo})`
    );
  }

  return {
    mainKisan,
    fromDate: cleanFrom,
    toDate: cleanTo,
    cards: {
      aamadBags: cardsAamadBags,
      soldBags: cardsSoldBags,
      balanceBags: cardsBalanceBags,
      balanceQtl: cardsBalanceQtl,
      status: cardsStatus,
    },
    partyWise: {
      rows: partyRows,
      totals: partyTotals,
    },
    slipWise: {
      rows: slipRows,
      totals: {
        aamadBags: slipTotalsAamad,
        soldBags: slipTotalsSold,
        balanceBags: slipTotalsBalance,
        balanceQtl: cardsBalanceQtl,
      },
    },
    aamadInRange: {
      rows: aamadRangeRows,
      totals: {
        oldBags: aRangeOld,
        newBags: aRangeNew,
        totalBags: aRangeTotal,
        qtl: aRangeQtl,
      },
    },
    boliInRange: {
      rows: boliRangeRows,
      totals: {
        oldBags: bRangeOld,
        newBags: bRangeNew,
        totalBags: bRangeTotal,
        qtl: bRangeQtl,
        amount: bRangeAmount,
      },
    },
    ledger: {
      openingBalanceBags,
      openingAamadBags,
      openingSoldBags,
      rows: ledgerRows,
      closingBalanceBags: runningBalance,
    },
    reconciliation: {
      hasMismatch: mismatches.length > 0,
      mismatches,
    },
  };
}
