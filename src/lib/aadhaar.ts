export const PARTIAL_AADHAAR_PREFIX = 'Last 4: ';

/**
 * Creates a non-valid partial-note string when migrating legacy `aadhaar_last4`.
 * Stored in `aadhaar_no` as "Last 4: 1234" so it cannot pass 12-digit validation.
 */
export function createPartialAadhaarNote(rawLast4?: string | null): string {
  const digits = String(rawLast4 || '').replace(/\D/g, '');
  if (digits.length < 4) return '';
  const last4 = digits.slice(-4);
  return `${PARTIAL_AADHAAR_PREFIX}${last4}`;
}

export function isPartialAadhaarNote(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  return (
    /^Last 4:\s*\d{4}$/i.test(trimmed) ||
    /^partial:\s*\d{4}$/i.test(trimmed) ||
    /^\d{4}$/.test(trimmed)
  );
}

export function getPartialAadhaarLast4(val?: string | null): string {
  if (!isPartialAadhaarNote(val)) return '';
  const m = /(\d{4})$/.exec(val!.trim());
  return m ? m[1] : '';
}

/**
 * Returns true ONLY for a full 12-digit Aadhaar number (with optional spaces as XXXX XXXX XXXX).
 * Migrated partial notes and 4-digit strings return false.
 */
export function isValidAadhaar(val?: string | null): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (!trimmed || isPartialAadhaarNote(trimmed)) return false;
  if (!/^[0-9\s]+$/.test(trimmed)) return false;
  const digits = trimmed.replace(/\s+/g, '');
  return /^\d{12}$/.test(digits);
}

export function validateAadhaarInput(raw: string): {
  valid: boolean;
  digits: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) {
    return {valid: true, digits: ''};
  }
  if (!/^[0-9\s]+$/.test(trimmed)) {
    return {valid: false, digits: ''};
  }
  const digits = trimmed.replace(/\s+/g, '');
  if (!/^\d{12}$/.test(digits)) {
    return {valid: false, digits: ''};
  }
  return {valid: true, digits};
}

/**
 * Formats typed Aadhaar input as XXXX XXXX XXXX when containing only digits/spaces (up to 12 digits).
 * Keeps invalid characters or >12 digits intact so validation catches and displays an error.
 */
export function formatAadhaarInput(raw: string): string {
  if (!raw) return '';
  if (!/^[0-9\s]*$/.test(raw)) {
    return raw;
  }
  const digits = raw.replace(/\s+/g, '');
  if (digits.length > 12) {
    return raw;
  }
  return digits.replace(/(\d{4})(?=\d)/g, '$1 ');
}

/**
 * ONLY for Kisan / Linked-Party edit forms.
 * Returns formatted XXXX XXXX XXXX for valid 12-digit numbers, or '' for empty/partial notes.
 */
export function formatAadhaarForEditForm(val?: string | null): string {
  if (!isValidAadhaar(val)) return '';
  const digits = val!.replace(/\s+/g, '');
  return `${digits.slice(0, 4)} ${digits.slice(4, 8)} ${digits.slice(8, 12)}`;
}

/**
 * Strictly masked format "XXXX XXXX 1234" for lists, slips, PDFs, reports, and WhatsApp.
 * Never exposes the first 8 digits. Works for both full 12-digit Aadhaar and migrated partial notes.
 */
export function formatMaskedAadhaar(val?: string | null): string {
  if (!val) return '';
  const alreadyMasked = /^XXXX\s+XXXX\s+(\d{4})$/i.exec(val.trim());
  if (alreadyMasked) {
    return `XXXX XXXX ${alreadyMasked[1]}`;
  }
  if (isValidAadhaar(val)) {
    const digits = val.replace(/\s+/g, '');
    return `XXXX XXXX ${digits.slice(8, 12)}`;
  }
  const partialLast4 = getPartialAadhaarLast4(val);
  if (partialLast4) {
    return `XXXX XXXX ${partialLast4}`;
  }
  return '';
}

/**
 * Migrates a legacy Kisan record (`aadhaar_last4`) to `aadhaar_no` (as a partial note, never a valid 12-digit number),
 * returning { nextRecord, changed }.
 */
export function migrateKisanAadhaarFields<T extends Record<string, unknown>>(
  rec: T
): {next: T; changed: boolean} {
  const hasLegacyProp = Object.prototype.hasOwnProperty.call(rec, 'aadhaar_last4');
  const legacyRaw = typeof rec.aadhaar_last4 === 'string' ? rec.aadhaar_last4 : '';
  const currentNo = typeof rec.aadhaar_no === 'string' ? rec.aadhaar_no : '';

  let nextNo = currentNo;
  if (!currentNo.trim() && legacyRaw.trim()) {
    nextNo = createPartialAadhaarNote(legacyRaw);
  }

  if (!hasLegacyProp && nextNo === currentNo && typeof rec.aadhaar_no === 'string') {
    return {next: rec, changed: false};
  }

  const clone: Record<string, unknown> = {...rec, aadhaar_no: nextNo};
  delete clone.aadhaar_last4;
  return {next: clone as T, changed: true};
}
