export function normalizeIndianMobile(mobile?: string | null): string {
  if (!mobile) return '';
  let digits = String(mobile).replace(/\D/g, '');
  digits = digits.replace(/^0+/, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length > 10 && digits.startsWith('91')) {
    digits = digits.slice(2);
  }
  if (digits.length !== 10) {
    return '';
  }
  return `91${digits}`;
}

export function downloadPdfBlob(blob: Blob, filename: string): void {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = safeName;
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 5000);
}

function openExternalLink(url: string): void {
  const link = document.createElement('a');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export async function sharePdf(
  blob: Blob,
  filename: string,
  message: string,
  mobile?: string
): Promise<'shared' | 'whatsapp' | 'cancelled'> {
  const safeName = filename.toLowerCase().endsWith('.pdf') ? filename : `${filename}.pdf`;
  const file = new File([blob], safeName, {type: 'application/pdf'});

  const isMobileDevice =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');

  if (
    isMobileDevice &&
    typeof navigator !== 'undefined' &&
    typeof navigator.share === 'function' &&
    typeof navigator.canShare === 'function'
  ) {
    try {
      if (navigator.canShare({files: [file]})) {
        await navigator.share({
          files: [file],
          title: safeName,
          text: message,
        });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download + wa.me
    }
  }

  downloadPdfBlob(blob, safeName);

  const normalized = normalizeIndianMobile(mobile);
  const encodedMsg = encodeURIComponent(message);
  const waUrl = normalized
    ? `https://wa.me/${normalized}?text=${encodedMsg}`
    : `https://wa.me/?text=${encodedMsg}`;

  openExternalLink(waUrl);
  return 'whatsapp';
}
