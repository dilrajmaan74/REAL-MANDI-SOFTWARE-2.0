import type {Aamad, Bardana, BardanaBagType, CropCode, FirmCropSetting, Lang} from '../types/mandi';

export const DEFAULT_BAG_WEIGHT_KG: Record<CropCode, number | null> = {
  kanak: 50,
  jhona: 37.5,
  makki: null,
};

export function getDefaultBagWeightKg(cropCode: CropCode): number | null {
  return DEFAULT_BAG_WEIGHT_KG[cropCode] ?? null;
}

export function getCropBagWeightKg(
  cropSettings: FirmCropSetting[],
  cropCode: CropCode
): number | null {
  const row = cropSettings.find((c) => c.crop_code === cropCode);
  if (row && row.bag_weight_kg !== undefined) {
    if (row.bag_weight_kg === null) return null;
    const n = Number(row.bag_weight_kg);
    return Number.isFinite(n) && n > 0 ? n : null;
  }
  return getDefaultBagWeightKg(cropCode);
}

export function calcTotalBags(oldBags: unknown, newBags: unknown): number {
  const ob = Math.max(0, Math.round(Number(oldBags) || 0));
  const nb = Math.max(0, Math.round(Number(newBags) || 0));
  return Number(ob) + Number(nb);
}

export function formatBagsLabel(totalBags: number, lang: Lang): string {
  const qty = Math.max(0, Math.round(Number(totalBags) || 0));
  return `${qty} ${lang === 'pa' ? 'ਬੋਰੀਆਂ' : 'bags'}`;
}

export function computeWeightQtlFromBags(totalBags: number, bagWeightKg: number): number {
  if (!Number.isFinite(totalBags) || !Number.isFinite(bagWeightKg) || totalBags <= 0 || bagWeightKg <= 0) {
    return 0;
  }
  return Math.round(((totalBags * bagWeightKg) / 100 + Number.EPSILON) * 100) / 100;
}

export function getAamadBags(
  aamad: Pick<Aamad, 'bags' | 'old_bags' | 'new_bags'>
): {oldBags: number; newBags: number; totalBags: number} {
  const hasSplit =
    aamad.old_bags !== undefined || aamad.new_bags !== undefined;
  if (hasSplit) {
    const oldBags = Math.max(0, Math.round(Number(aamad.old_bags) || 0));
    const newBags = Math.max(0, Math.round(Number(aamad.new_bags) || 0));
    return {
      oldBags,
      newBags,
      totalBags: Number(oldBags) + Number(newBags),
    };
  }
  const fallback = Math.max(0, Math.round(Number(aamad.bags) || 0));
  return {
    oldBags: 0,
    newBags: fallback,
    totalBags: fallback,
  };
}

export function getBardanaBagType(entry: Pick<Bardana, 'bag_type'>): BardanaBagType {
  return entry.bag_type === 'old' ? 'old' : 'new';
}
