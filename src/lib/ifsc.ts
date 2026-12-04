import {db} from './db';
import type {IfscDetails, Kisan} from '../types/mandi';

export const IFSC_REGEX = /^[A-Z]{4}0[A-Z0-9]{6}$/;

export function normalizeIfscInput(raw: string): string {
  return (raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 11);
}

export function isValidIfscFormat(ifsc: string): boolean {
  return IFSC_REGEX.test(normalizeIfscInput(ifsc));
}

export type IfscLookupResult =
  | {status: 'found'; source: 'cache' | 'api'; data: IfscDetails}
  | {status: 'invalid_format'}
  | {status: 'not_found'}
  | {status: 'offline'};

export async function lookupIfsc(
  rawIfsc: string,
  signal?: AbortSignal
): Promise<IfscLookupResult> {
  const code = normalizeIfscInput(rawIfsc);
  if (!IFSC_REGEX.test(code)) {
    return {status: 'invalid_format'};
  }

  const cached = await db.getIfscCache(code);
  if (cached && cached.bank_name) {
    return {status: 'found', source: 'cache', data: cached};
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {status: 'offline'};
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 7000);
  const onCallerAbort = () => controller.abort();
  if (signal) {
    if (signal.aborted) {
      globalThis.clearTimeout(timeoutId);
      throw new DOMException('Aborted', 'AbortError');
    }
    signal.addEventListener('abort', onCallerAbort, {once: true});
  }

  try {
    const res = await fetch(`https://ifsc.razorpay.com/${encodeURIComponent(code)}`, {
      method: 'GET',
      headers: {Accept: 'application/json'},
      signal: controller.signal,
    });

    if (res.status === 404) {
      return {status: 'not_found'};
    }
    if (!res.ok) {
      return {status: 'offline'};
    }

    const payload = (await res.json()) as Record<string, unknown> | null;
    const bankName = typeof payload?.BANK === 'string' ? payload.BANK.trim() : '';
    const branch = typeof payload?.BRANCH === 'string' ? payload.BRANCH.trim() : '';
    const city = typeof payload?.CITY === 'string' ? payload.CITY.trim() : '';

    if (!bankName) {
      return {status: 'not_found'};
    }

    const entry: IfscDetails = {
      ifsc: code,
      bank_name: bankName,
      branch,
      bank_city: city,
    };
    await db.setIfscCache(entry);
    return {status: 'found', source: 'api', data: entry};
  } catch (err) {
    if (signal?.aborted) {
      throw err;
    }
    return {status: 'offline'};
  } finally {
    globalThis.clearTimeout(timeoutId);
    if (signal) {
      signal.removeEventListener('abort', onCallerAbort);
    }
  }
}

export function formatBankAndBranch(
  kisan?: Pick<Kisan, 'bank_name' | 'branch' | 'bank_city'> | null
): string {
  if (!kisan) return '';
  const bank = (kisan.bank_name || '').trim();
  const branch = (kisan.branch || '').trim();
  if (bank && branch) return `${bank} · ${branch}`;
  if (bank) return bank;
  if (branch) return branch;
  return '';
}
