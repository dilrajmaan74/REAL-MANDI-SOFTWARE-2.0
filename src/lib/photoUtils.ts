export interface ProcessedPhoto {
  dataUrl: string;
  byteSize: number;
  width: number;
  height: number;
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx < 0) return dataUrl.length;
  const b64 = dataUrl.slice(commaIdx + 1);
  let padding = 0;
  if (b64.endsWith('==')) padding = 2;
  else if (b64.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((b64.length * 3) / 4) - padding);
}

function drawSquareToJpeg(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
  maxSize: number,
  quality: number
): ProcessedPhoto {
  if (!srcWidth || !srcHeight) {
    throw new Error('Image has zero dimensions');
  }
  const side = Math.min(srcWidth, srcHeight);
  const sx = Math.floor((srcWidth - side) / 2);
  const sy = Math.floor((srcHeight - side) / 2);
  const outSize = Math.max(1, Math.min(maxSize, Math.round(side)));

  const canvas = document.createElement('canvas');
  canvas.width = outSize;
  canvas.height = outSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, outSize, outSize);
  ctx.drawImage(source, sx, sy, side, side, 0, 0, outSize, outSize);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);
  return {
    dataUrl,
    byteSize: estimateDataUrlBytes(dataUrl),
    width: outSize,
    height: outSize,
  };
}

export async function processImageToSquareJpeg(
  fileOrBlob: File | Blob,
  maxSize = 400,
  quality = 0.7
): Promise<ProcessedPhoto> {
  const objectUrl = URL.createObjectURL(fileOrBlob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to decode image'));
      el.src = objectUrl;
    });
    return drawSquareToJpeg(img, img.naturalWidth, img.naturalHeight, maxSize, quality);
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function captureVideoToSquareJpeg(
  video: HTMLVideoElement,
  maxSize = 400,
  quality = 0.7
): ProcessedPhoto {
  return drawSquareToJpeg(video, video.videoWidth, video.videoHeight, maxSize, quality);
}

export function getKisanInitials(name: string): string {
  const clean = (name || '').trim();
  if (!clean) return '?';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const first = Array.from(parts[0])[0] || '';
    const second = Array.from(parts[1])[0] || '';
    return `${first}${second}`.toUpperCase();
  }
  const chars = Array.from(parts[0]);
  return (chars[0] || '?').toUpperCase();
}

export function formatStorageBytes(bytes: number): string {
  const val = Math.max(0, Number(bytes) || 0);
  if (val < 1024) return `${val} B`;
  if (val < 1024 * 1024) return `${(val / 1024).toFixed(1)} KB`;
  return `${(val / (1024 * 1024)).toFixed(2)} MB`;
}
