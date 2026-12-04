import {db} from './db';
import type {Aamad, CropCode, LabourGroup, LabourWork} from '../types/mandi';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getDefaultLabourGroup(groups: LabourGroup[]): LabourGroup | null {
  const activeDefault = groups.find((g) => g.is_default && g.is_active !== false);
  if (activeDefault) return activeDefault;
  const anyDefault = groups.find((g) => g.is_default);
  return anyDefault || null;
}

export async function createLabourWorkForAamad(params: {
  firmId: string;
  aamad: Aamad;
  group: LabourGroup;
  labourRate: number;
  labourAmount: number;
}): Promise<LabourWork | null> {
  const {firmId, aamad, group, labourRate, labourAmount} = params;
  const qty = Math.max(0, Number(aamad.bags) || 0);
  if (qty <= 0 || labourRate <= 0 || labourAmount <= 0) return null;
  return db.save<LabourWork>('labour_work', {
    firm_id: firmId,
    season_year: aamad.season_year,
    date: aamad.date,
    group_id: group.id,
    work_type: 'bharai',
    crop_code: aamad.crop_code,
    aamad_id: aamad.id,
    unit: 'bag',
    quantity: qty,
    rate: round2(labourRate),
    amount: round2(labourAmount),
  });
}

export async function syncLabourWorkForAamad(firmId: string, aamad: Aamad): Promise<void> {
  const allWork = await db.list<LabourWork>('labour_work', firmId, {seasonYear: 'ALL'});
  const linked = allWork.filter((w) => w.aamad_id === aamad.id);
  if (linked.length === 0) return;

  const qty = Math.max(0, Number(aamad.bags) || 0);
  const nextAmount = round2(Math.max(0, Number(aamad.labour_amount) || 0));
  const nextRate = round2(Math.max(0, Number(aamad.labour_rate) || 0));

  for (const lw of linked) {
    if (qty <= 0 || nextAmount <= 0) {
      await db.remove('labour_work', lw.id);
    } else {
      await db.save<LabourWork>('labour_work', {
        id: lw.id,
        firm_id: firmId,
        season_year: aamad.season_year || lw.season_year,
        date: aamad.date,
        group_id: aamad.labour_group_id || lw.group_id,
        work_type: lw.work_type,
        crop_code: aamad.crop_code,
        aamad_id: aamad.id,
        unit: 'bag',
        quantity: qty,
        rate: nextRate > 0 ? nextRate : lw.rate,
        amount: nextAmount,
      });
    }
  }
}

export async function removeLabourWorkForAamad(
  firmId: string,
  aamadId: string
): Promise<void> {
  const allWork = await db.list<LabourWork>('labour_work', firmId, {seasonYear: 'ALL'});
  const linked = allWork.filter((w) => w.aamad_id === aamadId);
  for (const lw of linked) {
    await db.remove('labour_work', lw.id);
  }
}

export function calcKisanAamadLabourTotal(params: {
  aamadRows: Aamad[];
  kisanId: string;
  seasonYear?: string;
  fallbackSeason?: string;
  cropFilter?: CropCode | 'all';
  asOnDate?: string;
}): number {
  const {aamadRows, kisanId, seasonYear, fallbackSeason, cropFilter, asOnDate} = params;
  if (!kisanId) return 0;
  let total = 0;
  for (const row of aamadRows) {
    if (row.kisan_id !== kisanId) continue;
    if (seasonYear) {
      const rowSeason = row.season_year || fallbackSeason || '';
      if (rowSeason && rowSeason !== seasonYear) continue;
    }
    if (cropFilter && cropFilter !== 'all' && row.crop_code !== cropFilter) continue;
    if (asOnDate && row.date > asOnDate) continue;
    const amt = Number(row.labour_amount) || 0;
    if (amt > 0) {
      total += amt;
    }
  }
  return round2(total);
}
