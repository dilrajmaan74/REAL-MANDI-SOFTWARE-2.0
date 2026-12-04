import html2canvas from 'html2canvas';
import {jsPDF} from 'jspdf';
import {formatDateIN} from './format';
import type {Firm} from '../types/mandi';

export interface MakePdfOptions {
  firm?: Firm | null;
  dateLabel?: string;
  cropLabel?: string;
  footerText?: string;
  includeHeaderIfMissing?: boolean;
}

const A4_WIDTH_MM = 210;
const A4_HEIGHT_MM = 297;
const MARGIN_X_MM = 10;
const MARGIN_TOP_MM = 10;
const MARGIN_BOTTOM_MM = 13; // leaves space for page number
const PRINT_WIDTH_MM = A4_WIDTH_MM - MARGIN_X_MM * 2; // 190mm
const PRINT_HEIGHT_MM = A4_HEIGHT_MM - MARGIN_TOP_MM - MARGIN_BOTTOM_MM; // 274mm
const RENDER_WIDTH_PX = 794;

const colorCache = new Map<string, string>();
let colorCtx: CanvasRenderingContext2D | null = null;

function toSafeCssColor(rawColor: string): string {
  const val = (rawColor || '').trim();
  if (!val || val === 'none' || val === 'transparent' || val === 'inherit') {
    return val;
  }
  if (!/(oklch|oklab|lab\(|lch\(|color-mix|color\()/i.test(val)) {
    return val;
  }
  const cached = colorCache.get(val);
  if (cached) return cached;

  if (!colorCtx && typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = 1;
    c.height = 1;
    colorCtx = c.getContext('2d', {willReadFrequently: true});
  }
  if (!colorCtx) return '#0f172a';

  try {
    colorCtx.clearRect(0, 0, 1, 1);
    colorCtx.fillStyle = '#000000';
    colorCtx.fillStyle = val;
    colorCtx.fillRect(0, 0, 1, 1);
    const data = colorCtx.getImageData(0, 0, 1, 1).data;
    const alpha = Math.round((data[3] / 255) * 1000) / 1000;
    const out =
      alpha === 0
        ? 'transparent'
        : alpha === 1
          ? `rgb(${data[0]}, ${data[1]}, ${data[2]})`
          : `rgba(${data[0]}, ${data[1]}, ${data[2]}, ${alpha})`;
    colorCache.set(val, out);
    return out;
  } catch {
    return '#0f172a';
  }
}

interface ComputedColorSnapshot {
  color: string;
  backgroundColor: string;
  borderTopColor: string;
  borderRightColor: string;
  borderBottomColor: string;
  borderLeftColor: string;
  outlineColor: string;
}

function captureColorSnapshots(root: HTMLElement): ComputedColorSnapshot[] {
  const els = [root, ...Array.from(root.querySelectorAll<HTMLElement>('*'))];
  return els.map((el) => {
    const cs = window.getComputedStyle(el);
    return {
      color: toSafeCssColor(cs.color),
      backgroundColor: toSafeCssColor(cs.backgroundColor),
      borderTopColor: toSafeCssColor(cs.borderTopColor),
      borderRightColor: toSafeCssColor(cs.borderRightColor),
      borderBottomColor: toSafeCssColor(cs.borderBottomColor),
      borderLeftColor: toSafeCssColor(cs.borderLeftColor),
      outlineColor: toSafeCssColor(cs.outlineColor),
    };
  });
}

function computePageSlices(container: HTMLElement, totalHeightPx: number): Array<{startY: number; endY: number}> {
  const containerWidth = container.offsetWidth || RENDER_WIDTH_PX;
  const maxPageHeightPx = Math.floor((PRINT_HEIGHT_MM / PRINT_WIDTH_MM) * containerWidth);

  if (totalHeightPx <= maxPageHeightPx) {
    return [{startY: 0, endY: totalHeightPx}];
  }

  const rootRect = container.getBoundingClientRect();
  const rowBoxes = Array.from(
    container.querySelectorAll<HTMLElement>('tr, .pdf-avoid-break')
  )
    .map((el) => {
      const r = el.getBoundingClientRect();
      return {
        top: Math.max(0, Math.floor(r.top - rootRect.top)),
        bottom: Math.min(totalHeightPx, Math.ceil(r.bottom - rootRect.top)),
      };
    })
    .filter((b) => b.bottom > b.top && b.bottom - b.top < maxPageHeightPx * 0.85)
    .sort((a, b) => a.top - b.top);

  const slices: Array<{startY: number; endY: number}> = [];
  let cursorY = 0;

  while (cursorY < totalHeightPx - 1) {
    const targetEnd = cursorY + maxPageHeightPx;
    if (targetEnd >= totalHeightPx) {
      slices.push({startY: cursorY, endY: totalHeightPx});
      break;
    }

    let splitY = targetEnd;
    for (const box of rowBoxes) {
      if (box.top < targetEnd && box.bottom > targetEnd) {
        if (box.top > cursorY + 48) {
          splitY = box.top;
        }
        break;
      }
    }

    if (splitY <= cursorY) {
      splitY = targetEnd;
    }

    slices.push({startY: cursorY, endY: splitY});
    cursorY = splitY;
  }

  return slices;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function buildFallbackFirmHeaderHtml(firm: Firm, dateLabel: string, cropLabel?: string): string {
  const metaParts = [
    firm.address,
    firm.mobile ? `M: ${firm.mobile}` : '',
    firm.license_no ? `Lic: ${firm.license_no}` : '',
  ]
    .filter(Boolean)
    .map(escapeHtml)
    .join(' · ');

  return `
    <div class="pdf-firm-header" style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #166534;padding-bottom:10px;margin-bottom:12px;">
      <div style="display:flex;align-items:center;gap:10px;">
        ${
          firm.logo_url
            ? `<img src="${escapeHtml(firm.logo_url)}" alt="" style="width:48px;height:48px;object-fit:contain;border-radius:6px;border:1px solid #e2e8f0;" />`
            : ''
        }
        <div>
          <div style="font-size:18px;font-weight:700;color:#166534;line-height:1.2;">${escapeHtml(firm.name)}</div>
          ${metaParts ? `<div style="font-size:11px;color:#475569;margin-top:2px;">${metaParts}</div>` : ''}
        </div>
      </div>
      <div style="text-align:right;font-size:11px;color:#334155;">
        <div>${escapeHtml(dateLabel)}</div>
        ${cropLabel ? `<div style="margin-top:2px;font-weight:700;color:#166534;">${escapeHtml(cropLabel)}</div>` : ''}
      </div>
    </div>
  `;
}

function buildFooterHtml(firm?: Firm | null, dateLabel?: string, customFooter?: string): string {
  const leftText = customFooter || (firm ? `${firm.name}${firm.mobile ? ` · ${firm.mobile}` : ''}` : 'Mandi Khata');
  const rightText = dateLabel || formatDateIN(new Date());
  return `
    <div class="pdf-doc-footer" style="margin-top:16px;padding-top:8px;border-top:1px solid #cbd5e1;display:flex;justify-content:space-between;font-size:10px;color:#64748b;">
      <span>${escapeHtml(leftText)}</span>
      <span>${escapeHtml(rightText)}</span>
    </div>
  `;
}

export async function makePdf(
  elementOrHtml: HTMLElement | string,
  _filename: string,
  options?: MakePdfOptions
): Promise<Blob> {
  if (typeof document === 'undefined') {
    throw new Error('PDF generation requires a browser DOM environment');
  }

  if (document.fonts?.ready) {
    try {
      await document.fonts.ready;
    } catch {
      // ignore font loading timeout
    }
  }

  const host = document.createElement('div');
  host.setAttribute('data-pdf-host', 'true');
  host.style.position = 'fixed';
  host.style.left = '-12000px';
  host.style.top = '0';
  host.style.width = `${RENDER_WIDTH_PX}px`;
  host.style.backgroundColor = '#ffffff';
  host.style.color = '#0f172a';
  host.style.padding = '24px';
  host.style.boxSizing = 'border-box';
  host.style.fontFamily =
    '"Noto Sans Gurmukhi", "Plus Jakarta Sans", system-ui, -apple-system, sans-serif';
  host.style.zIndex = '-1';

  if (typeof elementOrHtml === 'string') {
    const wrap = document.createElement('div');
    wrap.innerHTML = elementOrHtml;
    const hasHeader = Boolean(
      wrap.querySelector('.pdf-firm-header, [data-firm-header="true"]')
    );
    if (options?.includeHeaderIfMissing !== false && options?.firm && !hasHeader) {
      const headerWrap = document.createElement('div');
      headerWrap.innerHTML = buildFallbackFirmHeaderHtml(
        options.firm,
        options.dateLabel || formatDateIN(new Date()),
        options.cropLabel
      );
      host.appendChild(headerWrap);
    }
    host.appendChild(wrap);
  } else {
    const clone = elementOrHtml.cloneNode(true) as HTMLElement;
    clone.classList.remove('hidden', 'print:block');
    clone.style.display = 'block';
    clone.style.width = '100%';
    clone.style.backgroundColor = '#ffffff';
    host.appendChild(clone);
  }

  if (!host.querySelector('.pdf-doc-footer')) {
    const footerWrap = document.createElement('div');
    footerWrap.innerHTML = buildFooterHtml(
      options?.firm,
      options?.dateLabel,
      options?.footerText
    );
    host.appendChild(footerWrap);
  }

  document.body.appendChild(host);

  try {
    // Wait for any images inside host to finish decoding
    const imgs = Array.from(host.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          new Promise<void>((resolve) => {
            if (img.complete) {
              resolve();
              return;
            }
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );

    // Force layout flush
    const totalHeightPx = Math.max(100, host.scrollHeight);
    const slices = computePageSlices(host, totalHeightPx);
    const snapshots = captureColorSnapshots(host);

    const scale = 2;
    const fullCanvas = await html2canvas(host, {
      scale,
      useCORS: true,
      allowTaint: true,
      backgroundColor: '#ffffff',
      width: RENDER_WIDTH_PX,
      windowWidth: RENDER_WIDTH_PX,
      logging: false,
      onclone: (clonedDoc, clonedElement) => {
        // Strip unsupported oklch/oklab/color-mix functions from cloned style tags
        const styleTags = Array.from(clonedDoc.querySelectorAll('style'));
        for (const tag of styleTags) {
          if (tag.textContent && /(oklch|oklab|color-mix)\(/i.test(tag.textContent)) {
            tag.textContent = tag.textContent.replace(
              /(oklch|oklab|color-mix)\([^;{}]+\)/gi,
              '#334155'
            );
          }
        }

        // Apply pre-resolved safe RGB colors directly onto cloned elements
        const clonedEls = [
          clonedElement as HTMLElement,
          ...Array.from(clonedElement.querySelectorAll<HTMLElement>('*')),
        ];
        const count = Math.min(snapshots.length, clonedEls.length);
        for (let i = 0; i < count; i++) {
          const snap = snapshots[i];
          const target = clonedEls[i];
          if (!snap || !target) continue;
          if (snap.color) target.style.color = snap.color;
          if (snap.backgroundColor) target.style.backgroundColor = snap.backgroundColor;
          if (snap.borderTopColor) target.style.borderTopColor = snap.borderTopColor;
          if (snap.borderRightColor) target.style.borderRightColor = snap.borderRightColor;
          if (snap.borderBottomColor) target.style.borderBottomColor = snap.borderBottomColor;
          if (snap.borderLeftColor) target.style.borderLeftColor = snap.borderLeftColor;
          if (snap.outlineColor) target.style.outlineColor = snap.outlineColor;
        }
      },
    });

    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a4',
      compress: true,
    });

    const totalPages = slices.length;

    slices.forEach((slice, idx) => {
      if (idx > 0) {
        pdf.addPage();
      }

      const sliceHeightPx = Math.max(1, slice.endY - slice.startY);
      const srcY = Math.round(slice.startY * scale);
      const srcH = Math.min(fullCanvas.height - srcY, Math.round(sliceHeightPx * scale));

      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = fullCanvas.width;
      pageCanvas.height = Math.max(1, srcH);

      const ctx = pageCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          fullCanvas,
          0,
          srcY,
          fullCanvas.width,
          Math.max(1, srcH),
          0,
          0,
          pageCanvas.width,
          Math.max(1, srcH)
        );
      }

      const imgData = pageCanvas.toDataURL('image/jpeg', 0.9);
      const imgHeightMm = (srcH / fullCanvas.width) * PRINT_WIDTH_MM;

      pdf.addImage(
        imgData,
        'JPEG',
        MARGIN_X_MM,
        MARGIN_TOP_MM,
        PRINT_WIDTH_MM,
        Math.min(PRINT_HEIGHT_MM, imgHeightMm)
      );

      // ASCII-only page numbering (never pass Gurmukhi to jsPDF.text)
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(
        `Page ${idx + 1} / ${totalPages}`,
        A4_WIDTH_MM - MARGIN_X_MM,
        A4_HEIGHT_MM - 6,
        {align: 'right'}
      );
    });

    return pdf.output('blob');
  } finally {
    host.remove();
  }
}

export async function testHisaabGurmukhiPdf(firm?: Firm | null): Promise<{
  blob: Blob;
  byteLength: number;
  isPdf: boolean;
}> {
  const sampleFirm: Firm = firm || {
    id: 'test-firm',
    firm_id: 'test-firm',
    name: 'ਗੁਰੂ ਨਾਨਕ ਟਰੇਡਿੰਗ ਕੰਪਨੀ',
    address: 'ਅਨਾਜ ਮੰਡੀ, ਖੰਨਾ',
    mobile: '9876543210',
    license_no: 'PB-LDH-101',
    logo_url: '',
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    is_deleted: false,
  };

  const sampleHtml = `
    <div style="font-size:12px;color:#0f172a;">
      <div class="pdf-firm-header" style="display:flex;justify-content:space-between;border-bottom:2px solid #166534;padding-bottom:10px;">
        <div>
          <div style="font-size:18px;font-weight:700;color:#166534;">${escapeHtml(sampleFirm.name)}</div>
          <div style="font-size:11px;color:#475569;">${escapeHtml(sampleFirm.address)} · M: ${escapeHtml(sampleFirm.mobile)}</div>
        </div>
        <div style="text-align:right;">
          <div style="font-weight:700;">ਕਿਸਾਨ ਫਾਈਨਲ ਹਿਸਾਬ ਪਰਚਾ</div>
          <div>ਹਿਸਾਬ ਨੰ: H0001 · 2026-27</div>
        </div>
      </div>
      <div style="margin-top:12px;padding:10px;border:1px solid #cbd5e1;background:#f8fafc;">
        <strong>ਕਿਸਾਨ:</strong> K001 · ਹਰਪ੍ਰੀਤ ਸਿੰਘ (ਪਿੰਡ: ਬੀਜਾ)
      </div>
      <table style="width:100%;border-collapse:collapse;margin-top:12px;font-size:11px;">
        <thead>
          <tr style="background:#f1f5f9;">
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:left;">ਵੇਰਵਾ</th>
            <th style="border:1px solid #cbd5e1;padding:6px;text-align:right;">ਰਕਮ (₹)</th>
          </tr>
        </thead>
        <tbody>
          <tr><td style="border:1px solid #cbd5e1;padding:6px;">ਕੁੱਲ ਵਿਕਰੀ (ਕਣਕ 50.00 ਕੁਇੰ.)</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹1,20,000.00</td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:6px;">ਘਟਾਓ ਆੜ੍ਹਤ</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">- ₹3,000.00</td></tr>
          <tr><td style="border:1px solid #cbd5e1;padding:6px;">ਉਧਾਰ ਐਡਜਸਟ (ਮੂਲ + ਵਿਆਜ)</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">- ₹22,000.00</td></tr>
          <tr style="background:#ecfdf5;font-weight:700;"><td style="border:1px solid #cbd5e1;padding:6px;">ਕਿਸਾਨ ਨੂੰ ਦੇਣਯੋਗ ਬਕਾਇਆ</td><td style="border:1px solid #cbd5e1;padding:6px;text-align:right;">₹95,000.00</td></tr>
        </tbody>
      </table>
    </div>
  `;

  const blob = await makePdf(sampleHtml, 'test-hisaab-gurmukhi.pdf', {firm: sampleFirm});
  const headerBytes = new Uint8Array(await blob.slice(0, 5).arrayBuffer());
  const headerStr = String.fromCharCode(...headerBytes);
  const isPdf = headerStr === '%PDF-' && blob.size > 1000;

  console.assert(
    isPdf,
    `[pdf.ts] Expected valid Gurmukhi Hisaab PDF > 1000 bytes, got header="${headerStr}", size=${blob.size}`
  );

  return {blob, byteLength: blob.size, isPdf};
}
