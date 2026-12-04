import {formatMaskedAadhaar} from './aadhaar';
import {formatBagsLabel, getAamadBags} from './bagUtils';
import {formatDateIN, formatINR} from './format';
import {TEXT} from './i18n';
import type {KisanUdhaarLedger} from './interest';
import {formatPartyLabel, isLinkedParty} from './linkedParties';
import type {
  Aamad,
  Boli,
  Buyer,
  CropCode,
  Firm,
  JForm,
  Kisan,
  KisanPayment,
  Lang,
  Wapsi,
} from '../types/mandi';

function esc(value: string | number | undefined | null): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safePhotoDataUrl(url?: string | null): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)) {
    return trimmed;
  }
  return null;
}

function buildHeader(
  firm: Firm,
  docTitle: string,
  docNoLabel: string,
  docDate: string,
  cropLine?: string
): string {
  const metaParts = [
    firm.address,
    firm.mobile ? `M: ${firm.mobile}` : '',
    firm.license_no ? `Lic: ${firm.license_no}` : '',
  ]
    .filter(Boolean)
    .map(esc)
    .join(' · ');

  return `
    <div class="pdf-firm-header" style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #166534;padding-bottom:10px;margin-bottom:14px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${
          firm.logo_url
            ? `<img src="${esc(firm.logo_url)}" alt="" style="width:52px;height:52px;object-fit:contain;border-radius:8px;border:1px solid #cbd5e1;" />`
            : ''
        }
        <div>
          <div style="font-size:19px;font-weight:700;color:#166534;line-height:1.2;">${esc(firm.name)}</div>
          ${metaParts ? `<div style="font-size:11px;color:#475569;margin-top:3px;">${metaParts}</div>` : ''}
        </div>
      </div>
      <div style="text-align:right;font-size:12px;">
        <div style="font-weight:700;font-size:14px;color:#0f172a;">${esc(docTitle)}</div>
        ${docNoLabel ? `<div style="margin-top:3px;font-weight:700;color:#166534;">${esc(docNoLabel)}</div>` : ''}
        <div style="margin-top:2px;color:#475569;">${esc(docDate)}</div>
        ${cropLine ? `<div style="margin-top:2px;font-weight:700;color:#166534;font-size:11px;">${esc(cropLine)}</div>` : ''}
      </div>
    </div>
  `;
}

function buildKisanBox(
  lang: Lang,
  kisan?: Kisan | null,
  mainKisan?: Kisan | null,
  showBankDetails = false,
  photoUrl?: string | null
): string {
  const t = TEXT[lang];
  const linked = Boolean(kisan && isLinkedParty(kisan));
  const partyDisplay = kisan
    ? linked
      ? formatPartyLabel(kisan, mainKisan, lang)
      : `${kisan.code} · ${kisan.name}`
    : '—';
  const safePhoto = safePhotoDataUrl(photoUrl);

  const maskedAadhaar = formatMaskedAadhaar(kisan?.aadhaar_no);

  return `
    <div style="border:1px solid #cbd5e1;background:#f8fafc;border-radius:8px;padding:10px 12px;margin-bottom:14px;font-size:12px;display:flex;align-items:center;gap:12px;">
      ${
        safePhoto
          ? `<img src="${safePhoto}" alt="" style="width:48px;height:48px;object-fit:cover;border-radius:9999px;border:1px solid #cbd5e1;flex-shrink:0;" />`
          : ''
      }
      <div style="flex:1;min-width:0;display:grid;grid-template-columns:1fr 1fr;gap:6px 16px;">
        <div><span style="color:#64748b;">${esc(linked ? t.boli.party : t.kisan.name)}:</span> <strong>${esc(partyDisplay)}</strong></div>
        <div><span style="color:#64748b;">${esc(t.kisan.fatherName)}:</span> <strong>${esc(kisan?.father_name || '—')}</strong></div>
        <div><span style="color:#64748b;">${esc(t.kisan.village)}:</span> <strong>${esc(kisan?.village || '—')}</strong></div>
        <div><span style="color:#64748b;">${esc(t.kisan.mobile)}:</span> <strong>${esc(kisan?.mobile || '—')}</strong></div>
        <div><span style="color:#64748b;">${esc(t.kisan.aadhaarLabelShort)}:</span> <strong style="font-family:monospace;">${esc(maskedAadhaar || '—')}</strong></div>
        ${
          linked && mainKisan
            ? `<div style="grid-column:span 2;"><span style="color:#64748b;">${esc(t.kisan.mainKisanLabel)}:</span> <strong>${esc(`${mainKisan.code} · ${mainKisan.name}`)}</strong></div>`
            : ''
        }
        ${
          showBankDetails
            ? `<div><span style="color:#64748b;">${esc(t.kisan.bankAccount)}:</span> <strong>${esc(kisan?.bank_account || '—')}</strong></div>
               <div><span style="color:#64748b;">${esc(t.kisan.ifsc)}:</span> <strong>${esc(kisan?.ifsc || '—')}</strong></div>
               <div><span style="color:#64748b;">${esc(t.kisan.bankName)}:</span> <strong>${esc(kisan?.bank_name || '—')}</strong></div>
               <div><span style="color:#64748b;">${esc(t.kisan.branch)}:</span> <strong>${esc([kisan?.branch, kisan?.bank_city].filter(Boolean).join(', ') || '—')}</strong></div>`
            : ''
        }
      </div>
    </div>
  `;
}

function buildSignaturesAndFooter(lang: Lang, firm: Firm): string {
  const t = TEXT[lang];
  return `
    <div style="margin-top:28px;display:flex;justify-content:space-between;padding:0 16px;font-size:11px;font-weight:600;color:#334155;">
      <div style="width:170px;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;">${esc(t.hisaab.arhtiyaSign)}</div>
      <div style="width:170px;border-top:1px solid #94a3b8;padding-top:6px;text-align:center;">${esc(t.hisaab.kisanSign)}</div>
    </div>
    <div class="pdf-doc-footer" style="margin-top:18px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
      <span>${esc(firm.name)}${firm.mobile ? ` · ${esc(firm.mobile)}` : ''}</span>
      <span>${esc(t.pdfShare.generatedOn)}: ${esc(formatDateIN(new Date()))}</span>
    </div>
  `;
}

export function buildAamadSlipHtml(
  lang: Lang,
  firm: Firm,
  aamad: Aamad,
  kisan?: Kisan | null,
  kisanPhotoUrl?: string | null,
  options?: {hideMoistureAndVehicle?: boolean}
): string {
  const t = TEXT[lang];
  const at = t.aamad;
  const statusLabel = aamad.status === 'sold' ? at.sold : at.pending;
  const {oldBags, newBags, totalBags} = getAamadBags(aamad);
  const hideMoistureAndVehicle = Boolean(options?.hideMoistureAndVehicle);

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.aamadSlipTitle, `${at.slipNo}: ${aamad.slip_no}`, `${at.date}: ${formatDateIN(aamad.date)}`, `${t.cropSelector.headingCropPrefix}: ${t.crops[aamad.crop_code]}`)}
      ${buildKisanBox(lang, kisan, null, false, kisanPhotoUrl)}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:40%;font-weight:600;">${esc(at.crop)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:700;">${esc(t.crops[aamad.crop_code])}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.oldBags)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(oldBags)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.newBags)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(newBags)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.totalBags)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:700;">${esc(formatBagsLabel(totalBags, lang))}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.weightQtl)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:700;color:#166534;font-size:14px;">${Number(aamad.weight_qtl).toFixed(2)}</td>
          </tr>
          ${
            hideMoistureAndVehicle
              ? ''
              : `<tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.moisturePct)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${Number(aamad.moisture_pct).toFixed(1)}%</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.vehicleNo)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(aamad.vehicle_no || '—')}</td>
          </tr>`
          }
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.qualityNote)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(aamad.quality_note || '—')}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(at.status)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(statusLabel)}</td>
          </tr>
        </tbody>
      </table>
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export function buildBoliSlipHtml(
  lang: Lang,
  firm: Firm,
  boli: Boli,
  jform: JForm | undefined,
  kisan: Kisan | undefined,
  buyer: Buyer | undefined,
  slipNo?: string,
  mainKisan?: Kisan | null,
  kisanPhotoUrl?: string | null
): string {
  const t = TEXT[lang];
  const bt = t.boli;
  const docNo = jform?.jform_no || slipNo || '';

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.boliSlipTitle, docNo ? `${bt.jformNo}: ${docNo}` : '', `${bt.date}: ${formatDateIN(boli.date)}`, `${t.cropSelector.headingCropPrefix}: ${t.crops[boli.crop_code]}`)}
      ${buildKisanBox(lang, kisan, mainKisan, false, kisanPhotoUrl)}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:45%;font-weight:600;">${esc(bt.aamadSlip)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(slipNo || '—')}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.buyer)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(buyer?.name || '—')}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.crop)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(t.crops[boli.crop_code])}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.bags)} / ${esc(bt.weightQtl)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(boli.bags)} ${esc(bt.bags)} · ${Number(boli.weight_qtl).toFixed(2)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.ratePerQtl)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(formatINR(boli.rate_per_qtl))}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.totalAmount)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:700;">${esc(formatINR(boli.total_amount))}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.commission)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">- ${esc(formatINR(boli.commission_amount))}</td>
          </tr>
          <tr style="background:#ecfdf5;">
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;">${esc(bt.netForKisan)}</td>
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;font-size:14px;">${esc(formatINR(boli.net_for_kisan))}</td>
          </tr>
        </tbody>
      </table>
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export function buildJFormSlipHtml(
  lang: Lang,
  firm: Firm,
  jform: JForm,
  kisan: Kisan | undefined,
  buyer: Buyer | undefined,
  mainKisan?: Kisan | null,
  kisanPhotoUrl?: string | null
): string {
  const t = TEXT[lang];
  const bt = t.boli;

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.jformSlipTitle, `${bt.jformNo}: ${jform.jform_no}`, `${bt.date}: ${formatDateIN(jform.date)}`, `${t.cropSelector.headingCropPrefix}: ${t.crops[jform.crop_code]}`)}
      ${buildKisanBox(lang, kisan, mainKisan, true, kisanPhotoUrl)}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:45%;font-weight:600;">${esc(bt.crop)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(t.crops[jform.crop_code])}</td>
          </tr>
          ${
            buyer
              ? `<tr>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.buyer)}</td>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(buyer.name)}</td>
                </tr>`
              : ''
          }
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.bags)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(jform.bags)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.weightQtl)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${Number(jform.weight_qtl).toFixed(2)}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.ratePerQtl)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(formatINR(jform.rate_per_qtl))}</td>
          </tr>
          <tr style="background:#ecfdf5;">
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;">${esc(bt.amount)}</td>
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;font-size:14px;">${esc(formatINR(jform.amount))}</td>
          </tr>
          ${
            jform.remarks
              ? `<tr>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(bt.remarks)}</td>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(jform.remarks)}</td>
                </tr>`
              : ''
          }
        </tbody>
      </table>
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export function buildPaymentSlipHtml(
  lang: Lang,
  firm: Firm,
  payment: KisanPayment,
  kisan: Kisan | undefined,
  jformNo: string,
  cropCode?: CropCode,
  mainKisan?: Kisan | null,
  kisanPhotoUrl?: string | null
): string {
  const t = TEXT[lang];
  const pt = t.payment;
  const cropLine = `${t.cropSelector.headingCropPrefix}: ${cropCode ? t.crops[cropCode] : t.cropSelector.allCrops}`;

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.paymentSlipTitle, `${pt.jformNo}: ${jformNo || '—'}`, `${pt.date}: ${formatDateIN(payment.date)}`, cropLine)}
      ${buildKisanBox(lang, kisan, mainKisan, true, kisanPhotoUrl)}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:45%;font-weight:600;">${esc(pt.mode)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(pt.modes[payment.mode])}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(pt.referenceNo)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(payment.reference_no || '—')}</td>
          </tr>
          <tr style="background:#ecfdf5;">
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;">${esc(pt.amount)}</td>
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;font-size:15px;">${esc(formatINR(payment.amount))}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(pt.remarks)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(payment.remarks || '—')}</td>
          </tr>
        </tbody>
      </table>
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export function buildWapsiReceiptHtml(
  lang: Lang,
  firm: Firm,
  wapsi: Wapsi,
  kisan: Kisan | undefined,
  currentTotalDue?: number,
  kisanPhotoUrl?: string | null
): string {
  const t = TEXT[lang];
  const ut = t.udhaar;

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.wapsiReceiptTitle, `${ut.receiptNo}: ${wapsi.receipt_no}`, `${ut.date}: ${formatDateIN(wapsi.date)}`, `${t.cropSelector.headingCropPrefix}: ${t.cropSelector.allCrops}`)}
      ${buildKisanBox(lang, kisan, null, false, kisanPhotoUrl)}
      <table style="width:100%;border-collapse:collapse;font-size:12px;">
        <tbody>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;width:45%;font-weight:600;">${esc(ut.mode)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:600;">${esc(ut.modes[wapsi.mode])}</td>
          </tr>
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(ut.upiRef)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(wapsi.upi_ref || '—')}</td>
          </tr>
          <tr style="background:#ecfdf5;">
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;">${esc(ut.amount)}</td>
            <td style="border:1px solid #cbd5e1;padding:9px 10px;font-weight:700;color:#166534;font-size:15px;">${esc(formatINR(wapsi.amount))}</td>
          </tr>
          ${
            typeof currentTotalDue === 'number'
              ? `<tr>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(ut.totalDue)}</td>
                  <td style="border:1px solid #cbd5e1;padding:8px 10px;font-weight:700;color:#b91c1c;">${esc(formatINR(currentTotalDue))}</td>
                </tr>`
              : ''
          }
          <tr>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;background:#f8fafc;font-weight:600;">${esc(ut.remarks)}</td>
            <td style="border:1px solid #cbd5e1;padding:8px 10px;">${esc(wapsi.remarks || '—')}</td>
          </tr>
        </tbody>
      </table>
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export function buildKisanLedgerSlipHtml(
  lang: Lang,
  firm: Firm,
  kisan: Kisan,
  ledger: KisanUdhaarLedger,
  kisanPhotoUrl?: string | null,
  cropSummary?: {
    netCropSale: number;
    paidAmount: number;
    labourDeduction: number;
    netPayableAfterLabour: number;
  }
): string {
  const t = TEXT[lang];
  const ut = t.udhaar;

  const eventRowsHtml =
    ledger.events.length === 0
      ? `<tr><td colspan="6" style="border:1px solid #cbd5e1;padding:10px;text-align:center;color:#64748b;">${esc(ut.emptyDueList)}</td></tr>`
      : ledger.events
          .map((ev) => {
            const typeText =
              ev.kind === 'opening'
                ? ut.openingBalance
                : ev.kind === 'udhaar'
                  ? `${ut.types[ev.label as keyof typeof ut.types] || ev.label} (${ev.ratePerMonthPct}%)`
                  : ut.modes[ev.label as keyof typeof ut.modes] || ev.label;
            return `
              <tr>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(formatDateIN(ev.date))}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(typeText)}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ev.sublabel || '—')}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${ev.udhaarAmount > 0 ? esc(formatINR(ev.udhaarAmount)) : '—'}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;color:#166534;">${ev.wapsiAmount > 0 ? esc(formatINR(ev.wapsiAmount)) : '—'}</td>
                <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:600;">${esc(formatINR(ev.runningPrincipal))}</td>
              </tr>
            `;
          })
          .join('');

  const segRowsHtml =
    ledger.segments.length === 0
      ? ''
      : `
        <div style="margin-top:16px;">
          <div style="font-size:12px;font-weight:700;margin-bottom:6px;">${esc(ut.breakdownTitle)}</div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead>
              <tr style="background:#f1f5f9;">
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">${esc(ut.from)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">${esc(ut.to)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${esc(ut.principal)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">% / m</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${esc(ut.months)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${esc(ut.days)}</th>
                <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">${esc(ut.interest)}</th>
              </tr>
            </thead>
            <tbody>
              ${ledger.segments
                .map(
                  (seg) => `
                <tr>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;">${esc(formatDateIN(seg.fromDate))}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;">${esc(formatDateIN(seg.toDate))}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;">${esc(formatINR(seg.principal))}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;">${seg.ratePerMonthPct.toFixed(2)}%</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;">${seg.months}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;">${seg.days}</td>
                  <td style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;font-weight:600;">${esc(formatINR(seg.interest))}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      `;

  const cropSummaryHtml = cropSummary
    ? `
      <div style="margin-top:16px;">
        <div style="font-size:12px;font-weight:700;margin-bottom:6px;">${esc(ut.cropSaleSummaryTitle)}</div>
        <table style="width:100%;border-collapse:collapse;font-size:11px;">
          <tbody>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ut.grossCropNetLabel)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;font-weight:600;">${esc(formatINR(cropSummary.netCropSale))}</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ut.aamadLabourLine)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;color:#b91c1c;">- ${esc(formatINR(cropSummary.labourDeduction))}</td>
            </tr>
            <tr>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ut.alreadyPaidLine)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">- ${esc(formatINR(cropSummary.paidAmount))}</td>
            </tr>
            <tr style="background:#ecfdf5;font-weight:700;color:#166534;">
              <td style="border:1px solid #cbd5e1;padding:6px 8px;">${esc(ut.netPayableAfterLabour)}</td>
              <td style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${esc(formatINR(cropSummary.netPayableAfterLabour))}</td>
            </tr>
          </tbody>
        </table>
      </div>
    `
    : '';

  return `
    <div style="font-size:12px;color:#0f172a;">
      ${buildHeader(firm, t.pdfShare.ledgerStatementTitle, kisan.code, `${ut.asOnDate}: ${formatDateIN(ledger.asOnDate)}`, `${t.cropSelector.headingCropPrefix}: ${t.cropSelector.allCrops}`)}
      ${buildKisanBox(lang, kisan, null, false, kisanPhotoUrl)}
      <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;margin-bottom:14px;">
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;">
          <div style="font-size:10px;color:#64748b;">${esc(ut.principalDue)}</div>
          <div style="font-size:14px;font-weight:700;margin-top:2px;">${esc(formatINR(ledger.principalDue))}</div>
        </div>
        <div style="border:1px solid #cbd5e1;border-radius:6px;padding:8px;">
          <div style="font-size:10px;color:#64748b;">${esc(ut.interestDue)}</div>
          <div style="font-size:14px;font-weight:700;margin-top:2px;color:#b45309;">${esc(formatINR(ledger.interestDue))}</div>
        </div>
        <div style="border:1px solid #166534;background:#ecfdf5;border-radius:6px;padding:8px;">
          <div style="font-size:10px;color:#166534;font-weight:600;">${esc(ut.totalDue)}</div>
          <div style="font-size:14px;font-weight:700;margin-top:2px;color:#166534;">${esc(formatINR(ledger.totalDue))}</div>
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:11px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">${esc(ut.date)}</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">${esc(ut.type)}</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:left;">${esc(ut.remarks)}</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${esc(t.nav.udhaar)} (+)</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${esc(ut.totalWapsiCard)} (-)</th>
            <th style="border:1px solid #cbd5e1;padding:6px 8px;text-align:right;">${esc(ut.runningPrincipal)}</th>
          </tr>
        </thead>
        <tbody>
          ${eventRowsHtml}
        </tbody>
      </table>
      ${segRowsHtml}
      ${cropSummaryHtml}
      ${buildSignaturesAndFooter(lang, firm)}
    </div>
  `;
}

export interface DailyBoliReportEntry {
  jformNo: string;
  kisanDisplay: string;
  partyRelationDisplay: string;
  buyerId: string;
  buyerName: string;
  cropCode: CropCode;
  oldBags: number;
  newBags: number;
  totalBags: number;
  weightQtl: number;
  ratePerQtl: number;
  amount: number;
}

export interface DailyBoliReportAgencyGroup {
  buyerId: string;
  buyerName: string;
  entries: DailyBoliReportEntry[];
  oldBags: number;
  newBags: number;
  totalBags: number;
  weightQtl: number;
  amount: number;
}

export interface DailyBoliReportParams {
  lang: Lang;
  firm: Firm;
  date: string;
  toTarget: string;
  mandiName?: string;
  mcLicenseNo?: string;
  cropLabel?: string;
  groups: DailyBoliReportAgencyGroup[];
  totals: {
    entries: number;
    oldBags: number;
    newBags: number;
    totalBags: number;
    weightQtl: number;
    amount: number;
  };
}

export function buildDailyBoliReportHtml(params: DailyBoliReportParams): string {
  const {lang, firm, date, toTarget, mandiName, mcLicenseNo, cropLabel, groups, totals} = params;
  const isPa = lang === 'pa';
  const effectiveMandi = (mandiName || '').trim() || firm.address || '—';
  const effectiveMcLic = (mcLicenseNo || '').trim() || firm.license_no || '—';
  const reportTitle = isPa ? 'ਰੋਜ਼ਾਨਾ ਬੋਲੀ ਰਿਪੋਰਟ (Daily Boli Report)' : 'Daily Boli Report';
  const toLabel = isPa
    ? `ਸੇਵਾ ਵਿਖੇ: ${toTarget || 'ਏਜੰਸੀ'} / ਮਾਰਕੀਟ ਕਮੇਟੀ`
    : `To: ${toTarget || 'Agency'} / Market Committee`;

  const headers = isPa
    ? ['ਲੜੀ', 'ਜੇ-ਫਾਰਮ ਨੰ.', 'ਕਿਸਾਨ', 'ਪਾਰਟੀ (ਰਿਸ਼ਤਾ)', 'ਪੁਰਾਣੀਆਂ', 'ਨਵੀਆਂ', 'ਕੁੱਲ ਬੋਰੀਆਂ', 'ਕੁਇੰਟਲ', 'ਰੇਟ', 'ਰਕਮ']
    : ['Sr', 'J-Form No', 'Kisan', 'Party (Relation)', 'Old', 'New', 'Total Bags', 'Qtl', 'Rate', 'Amount'];

  let srCounter = 0;
  const groupRowsHtml = groups
    .map((grp) => {
      const agencyHeader = `
        <tr style="background:#f1f5f9;">
          <td colspan="10" style="border:1px solid #cbd5e1;padding:5px 7px;font-weight:700;color:#0f172a;font-size:10.5px;">
            ${esc(isPa ? 'ਏਜੰਸੀ / ਖਰੀਦਦਾਰ' : 'Agency / Buyer')}: ${esc(grp.buyerName)} (${grp.entries.length})
          </td>
        </tr>
      `;
      const itemRows = grp.entries
        .map((row) => {
          srCounter += 1;
          return `
            <tr>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:center;font-family:monospace;">${srCounter}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;font-family:monospace;font-weight:700;color:#166534;">${esc(row.jformNo || '—')}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;font-weight:600;">${esc(row.kisanDisplay)}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;">${esc(row.partyRelationDisplay)}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;">${row.oldBags}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;">${row.newBags}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;font-weight:700;">${row.totalBags}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;">${row.weightQtl.toFixed(2)}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;">${esc(formatINR(row.ratePerQtl))}</td>
              <td style="border:1px solid #cbd5e1;padding:4px 5px;text-align:right;font-family:monospace;font-weight:700;">${esc(formatINR(row.amount))}</td>
            </tr>
          `;
        })
        .join('');

      const subtotalRow = `
        <tr style="background:#f8fafc;font-weight:700;">
          <td colspan="4" style="border:1px solid #cbd5e1;padding:5px 6px;text-align:right;color:#334155;">
            ${esc(isPa ? `ਉਪ-ਕੁੱਲ — ${grp.buyerName}` : `Subtotal — ${grp.buyerName}`)} (${grp.entries.length})
          </td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;font-family:monospace;">${grp.oldBags}</td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;font-family:monospace;">${grp.newBags}</td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;font-family:monospace;color:#166534;">${grp.totalBags}</td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;font-family:monospace;">${grp.weightQtl.toFixed(2)}</td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;">—</td>
          <td style="border:1px solid #cbd5e1;padding:5px 5px;text-align:right;font-family:monospace;color:#166534;">${esc(formatINR(grp.amount))}</td>
        </tr>
      `;
      return `${agencyHeader}${itemRows}${subtotalRow}`;
    })
    .join('');

  const t = TEXT[lang];

  return `
    <div style="font-size:11px;color:#0f172a;">
      <div class="pdf-firm-header" style="border-bottom:2px solid #166534;padding-bottom:10px;margin-bottom:12px;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:12px;">
          <div style="display:flex;align-items:flex-start;gap:12px;flex:1;min-width:0;">
            ${
              firm.logo_url
                ? `<img src="${esc(firm.logo_url)}" alt="" style="width:54px;height:54px;object-fit:contain;border-radius:8px;border:1px solid #cbd5e1;flex-shrink:0;" />`
                : ''
            }
            <div style="min-width:0;">
              <div style="font-size:19px;font-weight:800;color:#166534;line-height:1.15;">${esc(firm.name)}</div>
              ${
                firm.address
                  ? `<div style="font-size:10.5px;color:#334155;margin-top:2px;">${esc(firm.address)}</div>`
                  : ''
              }
              <div style="font-size:10px;color:#475569;margin-top:2px;">
                ${esc(
                  [
                    firm.mobile ? `${isPa ? 'ਮੋਬਾਈਲ' : 'Mobile'}: ${firm.mobile}` : '',
                    firm.license_no ? `${isPa ? 'ਫਰਮ ਲਾਇਸੈਂਸ ਨੰ.' : 'Licence No.'}: ${firm.license_no}` : '',
                  ]
                    .filter(Boolean)
                    .join(' · ') || '—'
                )}
              </div>
              <div style="font-size:10px;color:#334155;margin-top:2px;">
                <strong>${esc(isPa ? 'ਮੰਡੀ' : 'Mandi')}:</strong> ${esc(effectiveMandi)}
                &nbsp;·&nbsp;
                <strong>${esc(isPa ? 'ਮਾਰਕੀਟ ਕਮੇਟੀ ਲਾਇਸੈਂਸ ਨੰ.' : 'Market Committee Lic. No.')}:</strong> ${esc(effectiveMcLic)}
              </div>
            </div>
          </div>
          <div style="text-align:right;flex-shrink:0;">
            <div style="font-size:14px;font-weight:800;color:#0f172a;">${esc(reportTitle)}</div>
            <div style="margin-top:3px;font-size:11px;font-weight:700;color:#166534;">${esc(isPa ? 'ਮਿਤੀ' : 'Date')}: ${esc(formatDateIN(date))}</div>
            ${
              cropLabel
                ? `<div style="margin-top:2px;font-size:10.5px;font-weight:600;color:#475569;">${esc(t.cropSelector.headingCropPrefix)}: ${esc(cropLabel)}</div>`
                : ''
            }
          </div>
        </div>
        <div style="margin-top:9px;padding:6px 10px;border:1px solid #cbd5e1;background:#f8fafc;border-radius:6px;font-size:11px;font-weight:700;color:#0f172a;">
          ${esc(toLabel)}
        </div>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:10px;">
        <thead>
          <tr style="background:#e2e8f0;color:#0f172a;">
            <th style="border:1px solid #94a3b8;padding:5px;text-align:center;width:28px;">${esc(headers[0])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:left;width:62px;">${esc(headers[1])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:left;">${esc(headers[2])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:left;">${esc(headers[3])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:44px;">${esc(headers[4])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:44px;">${esc(headers[5])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:54px;">${esc(headers[6])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:56px;">${esc(headers[7])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:68px;">${esc(headers[8])}</th>
            <th style="border:1px solid #94a3b8;padding:5px;text-align:right;width:84px;">${esc(headers[9])}</th>
          </tr>
        </thead>
        <tbody>
          ${groupRowsHtml}
        </tbody>
        <tfoot>
          <tr style="background:#dcfce7;font-weight:800;font-size:10.5px;">
            <td colspan="4" style="border:1px solid #64748b;padding:6px;text-align:right;color:#166534;">
              ${esc(isPa ? 'ਕੁੱਲ ਜੋੜ (Totals)' : 'Totals')} (${totals.entries})
            </td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;font-family:monospace;">${totals.oldBags}</td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;font-family:monospace;">${totals.newBags}</td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;font-family:monospace;color:#166534;">${totals.totalBags}</td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;font-family:monospace;color:#166534;">${totals.weightQtl.toFixed(2)}</td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;">—</td>
            <td style="border:1px solid #64748b;padding:6px 5px;text-align:right;font-family:monospace;color:#166534;">${esc(formatINR(totals.amount))}</td>
          </tr>
        </tfoot>
      </table>

      <div class="pdf-avoid-break" style="margin-top:34px;display:flex;justify-content:space-between;padding:0 16px;font-size:11px;font-weight:700;color:#334155;">
        <div style="width:210px;border-top:1px solid #64748b;padding-top:6px;text-align:center;">
          <div>${esc(isPa ? 'ਫਰਮ ਦੇ ਦਸਤਖਤ' : 'Signature for Firm')}</div>
          <div style="font-size:9.5px;font-weight:500;color:#64748b;margin-top:2px;">${esc(firm.name)}</div>
        </div>
        <div style="width:210px;border-top:1px solid #64748b;padding-top:6px;text-align:center;">
          <div>${esc(isPa ? 'ਪ੍ਰਾਪਤਕਰਤਾ ਦੇ ਦਸਤਖਤ' : "Receiver's Signature")}</div>
          <div style="font-size:9.5px;font-weight:500;color:#64748b;margin-top:2px;">${esc(toTarget || (isPa ? 'ਏਜੰਸੀ / ਮਾਰਕੀਟ ਕਮੇਟੀ' : 'Agency / Market Committee'))}</div>
        </div>
      </div>

      <div class="pdf-doc-footer" style="margin-top:18px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
        <span>${esc(firm.name)}${firm.mobile ? ` · ${esc(firm.mobile)}` : ''}</span>
        <span>${esc(t.pdfShare.generatedOn)}: ${esc(formatDateIN(new Date()))}</span>
      </div>
    </div>
  `;
}

