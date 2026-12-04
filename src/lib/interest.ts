import type {Kisan, Udhaar, UdhaarAllocationMode, Wapsi} from '../types/mandi';

export interface InterestBreakdownResult {
  months: number;
  days: number;
  interest: number;
}

export interface LedgerSegmentRow {
  fromDate: string;
  toDate: string;
  principal: number;
  ratePerMonthPct: number;
  months: number;
  days: number;
  interest: number;
}

export interface LedgerEventRow {
  id: string;
  date: string;
  kind: 'opening' | 'udhaar' | 'wapsi';
  label: string;
  sublabel: string;
  udhaarAmount: number;
  wapsiAmount: number;
  ratePerMonthPct: number;
  runningPrincipal: number;
  paidToInterest: number;
  paidToPrincipal: number;
  sourceUdhaar?: Udhaar;
  sourceWapsi?: Wapsi;
}

export interface KisanUdhaarLedger {
  asOnDate: string;
  totalUdhaar: number;
  totalWapsi: number;
  openingInterestDue: number;
  principalDue: number;
  interestDue: number;
  totalDue: number;
  events: LedgerEventRow[];
  segments: LedgerSegmentRow[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function parseYMD(input: string | Date): {y: number; m: number; d: number} {
  if (input instanceof Date) {
    return {y: input.getFullYear(), m: input.getMonth() + 1, d: input.getDate()};
  }
  const clean = String(input || '').trim().slice(0, 10);
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (match) {
    return {
      y: Number(match[1]),
      m: Number(match[2]),
      d: Number(match[3]),
    };
  }
  const dt = new Date(input);
  if (Number.isNaN(dt.getTime())) {
    return {y: 1970, m: 1, d: 1};
  }
  return {y: dt.getFullYear(), m: dt.getMonth() + 1, d: dt.getDate()};
}

function toYMD(y: number, m: number, d: number): string {
  return `${String(y).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

function toUtcMs(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d);
}

function addDaysYMD(ymd: string, daysToAdd: number): string {
  const {y, m, d} = parseYMD(ymd);
  const dt = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  return toYMD(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
}

function addMonthsClamped(y: number, m: number, d: number, monthsToAdd: number): {
  y: number;
  m: number;
  d: number;
} {
  const totalMonths = y * 12 + (m - 1) + monthsToAdd;
  const targetY = Math.floor(totalMonths / 12);
  const targetM = (totalMonths % 12) + 1;
  const maxD = daysInMonth(targetY, targetM);
  return {y: targetY, m: targetM, d: Math.min(d, maxD)};
}

export function calcInterestBreakdown(
  principal: number,
  ratePerMonthPct: number,
  fromDate: string | Date,
  toDate: string | Date,
  freeDays = 0
): InterestBreakdownResult {
  const p = Number(principal) || 0;
  const r = Number(ratePerMonthPct) || 0;
  if (p <= 0 || r <= 0) {
    return {months: 0, days: 0, interest: 0};
  }

  const startRaw = parseYMD(fromDate);
  const end = parseYMD(toDate);

  const effectiveStartYMD =
    freeDays > 0
      ? addDaysYMD(toYMD(startRaw.y, startRaw.m, startRaw.d), Math.round(freeDays))
      : toYMD(startRaw.y, startRaw.m, startRaw.d);
  const start = parseYMD(effectiveStartYMD);

  const startMs = toUtcMs(start.y, start.m, start.d);
  const endMs = toUtcMs(end.y, end.m, end.d);
  if (endMs <= startMs) {
    return {months: 0, days: 0, interest: 0};
  }

  let months = (end.y - start.y) * 12 + (end.m - start.m);
  let anchor = addMonthsClamped(start.y, start.m, start.d, months);
  if (toUtcMs(anchor.y, anchor.m, anchor.d) > endMs) {
    months = Math.max(0, months - 1);
    anchor = addMonthsClamped(start.y, start.m, start.d, months);
  }

  const anchorMs = toUtcMs(anchor.y, anchor.m, anchor.d);
  const extraDays = Math.max(0, Math.round((endMs - anchorMs) / 86400000));

  const monthlyInterest = p * (r / 100);
  const interest = round2(months * monthlyInterest + extraDays * (monthlyInterest / 30));

  return {months, days: extraDays, interest};
}

export function calcInterest(
  principal: number,
  ratePerMonthPct: number,
  fromDate: string | Date,
  toDate: string | Date,
  freeDays = 0
): number {
  return calcInterestBreakdown(principal, ratePerMonthPct, fromDate, toDate, freeDays).interest;
}

// Console verification test required by spec:
// 100000, 1.5%, 1 month 10 days = 2000
const _testInterest = calcInterest(100000, 1.5, '2026-01-01', '2026-02-11', 0);
console.assert(
  _testInterest === 2000,
  `[interest.ts] Expected calcInterest(100000, 1.5, 2026-01-01, 2026-02-11, 0) === 2000, got ${_testInterest}`
);

interface Tranche {
  principal: number;
  rate: number;
}

function getEffectiveRate(tranches: Tranche[], fallbackRate: number): number {
  const totalP = tranches.reduce((s, t) => s + t.principal, 0);
  if (totalP <= 0.0001) return fallbackRate;
  const weighted = tranches.reduce((s, t) => s + t.principal * t.rate, 0);
  return weighted / totalP;
}

function reduceTranchesFIFO(tranches: Tranche[], amountToReduce: number): void {
  let remaining = amountToReduce;
  for (const t of tranches) {
    if (remaining <= 0) break;
    const take = Math.min(t.principal, remaining);
    t.principal = round2(t.principal - take);
    remaining = round2(remaining - take);
  }
}

export function calculateKisanUdhaarLedger(params: {
  kisan: Kisan;
  udhaarEntries: Udhaar[];
  wapsiEntries: Wapsi[];
  asOnDate: string;
  allocationMode: UdhaarAllocationMode;
  freeDays: number;
  defaultRateMonthly: number;
}): KisanUdhaarLedger {
  const {
    kisan,
    udhaarEntries,
    wapsiEntries,
    asOnDate,
    allocationMode,
    freeDays,
    defaultRateMonthly,
  } = params;

  const fallbackRate =
    Number(kisan.interest_rate_monthly) > 0
      ? Number(kisan.interest_rate_monthly)
      : Number(defaultRateMonthly) || 0;

  type RawEvent =
    | {
        sortOrder: number;
        id: string;
        date: string;
        createdAt: string;
        kind: 'opening';
        amount: number;
        rate: number;
      }
    | {
        sortOrder: number;
        id: string;
        date: string;
        createdAt: string;
        kind: 'udhaar';
        amount: number;
        rate: number;
        source: Udhaar;
      }
    | {
        sortOrder: number;
        id: string;
        date: string;
        createdAt: string;
        kind: 'wapsi';
        amount: number;
        source: Wapsi;
      };

  const rawEvents: RawEvent[] = [];

  const openingAmt = round2(Math.max(0, Number(kisan.opening_balance) || 0));
  const rawOpeningInterest = round2(Math.max(0, Number(kisan.opening_interest_due) || 0));
  const kisanUdhaar = udhaarEntries.filter((u) => u.kisan_id === kisan.id && u.date <= asOnDate);
  const kisanWapsi = wapsiEntries.filter((w) => w.kisan_id === kisan.id && w.date <= asOnDate);

  const explicitOpeningDate =
    kisan.opening_balance_date && /^\d{4}-\d{2}-\d{2}$/.test(kisan.opening_balance_date)
      ? kisan.opening_balance_date
      : '';
  const kisanCreatedDate = (kisan.created_at || asOnDate).slice(0, 10);
  const earliestTxDate = [...kisanUdhaar.map((u) => u.date), ...kisanWapsi.map((w) => w.date)].sort()[0];
  const openingDate =
    explicitOpeningDate ||
    (earliestTxDate && earliestTxDate < kisanCreatedDate ? earliestTxDate : kisanCreatedDate);

  const openingInterestAmt = openingDate <= asOnDate ? rawOpeningInterest : 0;

  if (openingAmt > 0 && openingDate <= asOnDate) {
    rawEvents.push({
      sortOrder: 0,
      id: `opening_${kisan.id}`,
      date: openingDate,
      createdAt: kisan.created_at || '',
      kind: 'opening',
      amount: openingAmt,
      rate: fallbackRate,
    });
  }

  for (const u of kisanUdhaar) {
    rawEvents.push({
      sortOrder: 1,
      id: u.id,
      date: u.date,
      createdAt: u.created_at,
      kind: 'udhaar',
      amount: round2(Math.max(0, Number(u.amount) || 0)),
      rate: Math.max(0, Number(u.interest_rate_monthly) || 0),
      source: u,
    });
  }

  for (const w of kisanWapsi) {
    rawEvents.push({
      sortOrder: 2,
      id: w.id,
      date: w.date,
      createdAt: w.created_at,
      kind: 'wapsi',
      amount: round2(Math.max(0, Number(w.amount) || 0)),
      source: w,
    });
  }

  rawEvents.sort((a, b) => {
    if (a.date !== b.date) return a.date.localeCompare(b.date);
    if (a.sortOrder !== b.sortOrder) return a.sortOrder - b.sortOrder;
    return a.createdAt.localeCompare(b.createdAt);
  });

  const tranches: Tranche[] = [];
  let runningPrincipal = 0;
  let accruedInterest = openingInterestAmt;
  let totalUdhaar = 0;
  let totalWapsi = 0;
  let lastSegDate: string | null = null;
  let graceUntilDate: string | null = null;

  const events: LedgerEventRow[] = [];
  const segments: LedgerSegmentRow[] = [];

  const accrueUntil = (targetDate: string) => {
    if (!lastSegDate || targetDate <= lastSegDate || runningPrincipal <= 0.009) {
      lastSegDate = targetDate;
      return;
    }

    let effectiveFrom = lastSegDate;
    if (graceUntilDate && effectiveFrom < graceUntilDate) {
      if (targetDate <= graceUntilDate) {
        lastSegDate = targetDate;
        return;
      }
      effectiveFrom = graceUntilDate;
    }

    const rate = getEffectiveRate(tranches, fallbackRate);
    const bd = calcInterestBreakdown(runningPrincipal, rate, effectiveFrom, targetDate, 0);
    if (bd.months > 0 || bd.days > 0) {
      segments.push({
        fromDate: effectiveFrom,
        toDate: targetDate,
        principal: round2(runningPrincipal),
        ratePerMonthPct: round2(rate),
        months: bd.months,
        days: bd.days,
        interest: bd.interest,
      });
      accruedInterest = round2(accruedInterest + bd.interest);
    }
    lastSegDate = targetDate;
  };

  for (const ev of rawEvents) {
    accrueUntil(ev.date);

    if (ev.kind === 'opening' || ev.kind === 'udhaar') {
      if (runningPrincipal <= 0.009) {
        graceUntilDate = freeDays > 0 ? addDaysYMD(ev.date, Math.round(freeDays)) : null;
      }
      runningPrincipal = round2(runningPrincipal + ev.amount);
      totalUdhaar = round2(totalUdhaar + ev.amount);
      tranches.push({principal: ev.amount, rate: ev.rate});

      events.push({
        id: ev.id,
        date: ev.date,
        kind: ev.kind,
        label: ev.kind === 'opening' ? 'opening' : ev.source.type,
        sublabel:
          ev.kind === 'opening'
            ? openingInterestAmt > 0
              ? `Opening Interest: ₹${openingInterestAmt.toFixed(2)}`
              : ''
            : [
                ev.source.item_name
                  ? `${ev.source.item_name}${ev.source.item_qty ? ` (${ev.source.item_qty})` : ''}`
                  : '',
                ev.source.remarks || '',
              ]
                .filter(Boolean)
                .join(' · '),
        udhaarAmount: ev.amount,
        wapsiAmount: 0,
        ratePerMonthPct: ev.rate,
        runningPrincipal,
        paidToInterest: 0,
        paidToPrincipal: 0,
        sourceUdhaar: ev.kind === 'udhaar' ? ev.source : undefined,
      });
    } else {
      totalWapsi = round2(totalWapsi + ev.amount);
      let paidToInterest = 0;
      let paidToPrincipal = 0;

      if (allocationMode === 'principal_first') {
        paidToPrincipal = Math.min(ev.amount, runningPrincipal);
        runningPrincipal = round2(runningPrincipal - paidToPrincipal);
        reduceTranchesFIFO(tranches, paidToPrincipal);

        const leftover = round2(ev.amount - paidToPrincipal);
        paidToInterest = Math.min(leftover, accruedInterest);
        accruedInterest = round2(accruedInterest - paidToInterest);
      } else {
        paidToInterest = Math.min(ev.amount, accruedInterest);
        accruedInterest = round2(accruedInterest - paidToInterest);

        const leftover = round2(ev.amount - paidToInterest);
        paidToPrincipal = Math.min(leftover, runningPrincipal);
        runningPrincipal = round2(runningPrincipal - paidToPrincipal);
        reduceTranchesFIFO(tranches, paidToPrincipal);
      }

      if (runningPrincipal <= 0.009) {
        graceUntilDate = null;
      }

      events.push({
        id: ev.id,
        date: ev.date,
        kind: 'wapsi',
        label: ev.source.mode,
        sublabel: [
          ev.source.receipt_no,
          ev.source.upi_ref ? `Ref: ${ev.source.upi_ref}` : '',
          ev.source.remarks || '',
        ]
          .filter(Boolean)
          .join(' · '),
        udhaarAmount: 0,
        wapsiAmount: ev.amount,
        ratePerMonthPct: 0,
        runningPrincipal,
        paidToInterest: round2(paidToInterest),
        paidToPrincipal: round2(paidToPrincipal),
        sourceWapsi: ev.source,
      });
    }

    if (!lastSegDate) {
      lastSegDate = ev.date;
    }
  }

  if (lastSegDate && asOnDate > lastSegDate) {
    accrueUntil(asOnDate);
  }

  const principalDue = round2(runningPrincipal);
  const interestDue = round2(accruedInterest);
  const totalDue = round2(principalDue + interestDue);

  return {
    asOnDate,
    totalUdhaar,
    totalWapsi,
    openingInterestDue: openingInterestAmt,
    principalDue,
    interestDue,
    totalDue,
    events,
    segments,
  };
}
