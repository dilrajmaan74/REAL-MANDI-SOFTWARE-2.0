import {db} from './db';
import {calculateKisanUdhaarLedger} from './interest';
import {isMainKisan} from './linkedParties';
import type {
  Aamad,
  Bardana,
  Boli,
  Buyer,
  FirmCropSetting,
  FirmSettings,
  Hisaab,
  JForm,
  Kisan,
  KisanPayment,
  LabourGroup,
  LabourPayment,
  LabourWork,
  Lifting,
  RokerAccount,
  RokerVoucher,
  Udhaar,
  Wapsi,
} from '../types/mandi';

export interface FirmDataset {
  kisans: Kisan[];
  aamad: Aamad[];
  bardana: Bardana[];
  labourGroups: LabourGroup[];
  labourWork: LabourWork[];
  labourPayments: LabourPayment[];
  buyers: Buyer[];
  boli: Boli[];
  jforms: JForm[];
  kisanPayments: KisanPayment[];
  udhaar: Udhaar[];
  wapsi: Wapsi[];
  lifting: Lifting[];
  hisaab: Hisaab[];
  rokerAccounts: RokerAccount[];
  rokerVouchers: RokerVoucher[];
  cropSettings: FirmCropSetting[];
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function addDaysISO(ymd: string, deltaDays: number): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(Date.UTC(y || 2026, (m || 1) - 1, (d || 1) + deltaDays));
  const yy = dt.getUTCFullYear();
  const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(dt.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function diffDaysISO(fromYMD: string, toYMD: string): number {
  if (!fromYMD || !toYMD) return 0;
  const [y1, m1, d1] = fromYMD.slice(0, 10).split('-').map(Number);
  const [y2, m2, d2] = toYMD.slice(0, 10).split('-').map(Number);
  const t1 = Date.UTC(y1 || 1970, (m1 || 1) - 1, d1 || 1);
  const t2 = Date.UTC(y2 || 1970, (m2 || 1) - 1, d2 || 1);
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

export async function loadFirmDataset(firmId: string): Promise<FirmDataset> {
  const [
    kisans,
    aamad,
    bardana,
    labourGroups,
    labourWork,
    labourPayments,
    buyers,
    boli,
    jforms,
    kisanPayments,
    udhaar,
    wapsi,
    lifting,
    hisaab,
    rokerAccounts,
    rokerVouchers,
    cropSettings,
  ] = await Promise.all([
    db.list<Kisan>('kisan', firmId),
    db.list<Aamad>('aamad', firmId),
    db.list<Bardana>('bardana', firmId),
    db.list<LabourGroup>('labour_groups', firmId),
    db.list<LabourWork>('labour_work', firmId),
    db.list<LabourPayment>('labour_payments', firmId),
    db.list<Buyer>('buyers', firmId),
    db.list<Boli>('boli', firmId),
    db.list<JForm>('jforms', firmId),
    db.list<KisanPayment>('kisan_payments', firmId),
    db.list<Udhaar>('udhaar', firmId),
    db.list<Wapsi>('wapsi', firmId),
    db.list<Lifting>('lifting', firmId),
    db.list<Hisaab>('hisaab', firmId),
    db.ensureRokerAccounts(firmId),
    db.list<RokerVoucher>('roker_vouchers', firmId),
    db.list<FirmCropSetting>('firm_crop_settings', firmId),
  ]);

  return {
    kisans,
    aamad,
    bardana,
    labourGroups,
    labourWork,
    labourPayments,
    buyers,
    boli,
    jforms,
    kisanPayments,
    udhaar,
    wapsi,
    lifting,
    hisaab,
    rokerAccounts,
    rokerVouchers,
    cropSettings,
  };
}

export function computeCashAndBankBalances(dataset: FirmDataset, upToDate?: string) {
  const cashAcc =
    dataset.rokerAccounts.find((a) => a.account_type === 'cash') || dataset.rokerAccounts[0];
  const bankAccounts = dataset.rokerAccounts.filter((a) => a.account_type === 'bank_upi');
  const primaryBankAcc = bankAccounts[0] || cashAcc;

  let cashBalance = dataset.rokerAccounts
    .filter((a) => a.account_type === 'cash')
    .reduce((s, a) => s + (Number(a.opening_balance) || 0), 0);
  let bankBalance = bankAccounts.reduce((s, a) => s + (Number(a.opening_balance) || 0), 0);

  const accountTypeMap = new Map(dataset.rokerAccounts.map((a) => [a.id, a.account_type]));
  const inDate = (d: string) => !upToDate || d <= upToDate;

  const applyDelta = (accId: string, delta: number) => {
    const kind = accountTypeMap.get(accId) || 'cash';
    if (kind === 'bank_upi') {
      bankBalance += delta;
    } else {
      cashBalance += delta;
    }
  };

  for (const p of dataset.kisanPayments) {
    if (!inDate(p.date)) continue;
    const amt = Number(p.amount) || 0;
    const accId = p.mode === 'cash' ? cashAcc?.id || '' : primaryBankAcc?.id || '';
    applyDelta(accId, -amt);
  }

  for (const lp of dataset.labourPayments) {
    if (!inDate(lp.date)) continue;
    const amt = Number(lp.amount) || 0;
    const accId = lp.mode === 'cash' ? cashAcc?.id || '' : primaryBankAcc?.id || '';
    applyDelta(accId, -amt);
  }

  for (const w of dataset.wapsi) {
    if (w.mode === 'fasal_adjust' || !inDate(w.date)) continue;
    const amt = Number(w.amount) || 0;
    const accId = w.mode === 'cash' ? cashAcc?.id || '' : primaryBankAcc?.id || '';
    applyDelta(accId, amt);
  }

  for (const u of dataset.udhaar) {
    if ((u.type !== 'cash' && u.type !== 'upi' && u.type !== 'bank') || !inDate(u.date)) {
      continue;
    }
    const amt = Number(u.amount) || 0;
    const accId = u.type === 'cash' ? cashAcc?.id || '' : primaryBankAcc?.id || '';
    applyDelta(accId, -amt);
  }

  for (const l of dataset.lifting) {
    if (
      l.transport_paid_by !== 'firm' ||
      l.transport_payment_status !== 'paid' ||
      !inDate(l.date)
    ) {
      continue;
    }
    const amt = Number(l.transport_amount) || 0;
    applyDelta(cashAcc?.id || '', -amt);
  }

  for (const v of dataset.rokerVouchers) {
    if (!inDate(v.date)) continue;
    const amt = Number(v.amount) || 0;
    applyDelta(v.account_id || cashAcc?.id || '', v.type === 'receipt' ? amt : -amt);
  }

  cashBalance = round2(cashBalance);
  bankBalance = round2(bankBalance);
  return {
    cashBalance,
    bankBalance,
    totalBalance: round2(cashBalance + bankBalance),
  };
}

export function computeBoliPaidMap(payments: KisanPayment[], upToDate?: string) {
  const map = new Map<string, number>();
  for (const p of payments) {
    if (upToDate && p.date > upToDate) continue;
    map.set(p.boli_id, round2((map.get(p.boli_id) || 0) + (Number(p.amount) || 0)));
  }
  return map;
}

export function computeBoliLiftedMap(lifting: Lifting[], upToDate?: string) {
  const map = new Map<string, {bags: number; qtl: number}>();
  for (const l of lifting) {
    if (upToDate && l.date > upToDate) continue;
    const cur = map.get(l.boli_id) || {bags: 0, qtl: 0};
    cur.bags += Number(l.bags) || 0;
    cur.qtl = round2(cur.qtl + (Number(l.weight_qtl) || 0));
    map.set(l.boli_id, cur);
  }
  return map;
}

export function computeAllKisanLedgers(
  dataset: FirmDataset,
  settings: FirmSettings | null,
  asOnDate: string
) {
  const allocationMode = settings?.udhaar_allocation_mode || 'interest_first';
  const freeDays = Math.max(0, Math.round(Number(settings?.udhaar_free_days ?? 0)));
  const defaultRateMonthly = Number(settings?.default_interest_rate_monthly ?? 1.5);

  return dataset.kisans.filter(isMainKisan).map((kisan) => {
    const ledger = calculateKisanUdhaarLedger({
      kisan,
      udhaarEntries: dataset.udhaar,
      wapsiEntries: dataset.wapsi,
      asOnDate,
      allocationMode,
      freeDays,
      defaultRateMonthly,
    });
    return {kisan, ledger};
  });
}
