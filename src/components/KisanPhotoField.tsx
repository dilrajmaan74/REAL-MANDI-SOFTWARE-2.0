import React, {useCallback, useEffect, useRef, useState} from 'react';
import {AlertCircle, Camera, RefreshCw, Trash2, Upload, X} from 'lucide-react';
import {TEXT} from '../lib/i18n';
import {
  captureVideoToSquareJpeg,
  formatStorageBytes,
  processImageToSquareJpeg,
} from '../lib/photoUtils';
import type {Lang} from '../types/mandi';
import {KisanAvatar} from './KisanAvatar';

export interface StagedKisanPhoto {
  dataUrl: string;
  byteSize: number;
  width: number;
  height: number;
}

interface KisanPhotoFieldProps {
  lang: Lang;
  name: string;
  value: StagedKisanPhoto | null;
  onChange: (next: StagedKisanPhoto | null) => void;
}

export const KisanPhotoField: React.FC<KisanPhotoFieldProps> = ({
  lang,
  name,
  value,
  onChange,
}) => {
  const kt = TEXT[lang].kisan;

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [showFallbackCapture, setShowFallbackCapture] = useState(false);
  const [processing, setProcessing] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const fallbackCameraInputRef = useRef<HTMLInputElement | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      stopStream();
    };
  }, [stopStream]);

  useEffect(() => {
    if (cameraOpen && streamRef.current && videoRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {
        // Auto-play handled by muted + playsInline
      });
    }
  }, [cameraOpen]);

  const startLiveCamera = async () => {
    setCameraError(null);
    setShowFallbackCapture(false);

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function'
    ) {
      setShowFallbackCapture(true);
      setCameraError(kt.cameraUnavailableFallback);
      fallbackCameraInputRef.current?.click();
      return;
    }

    stopStream();
    setCameraStarting(true);
    setCameraOpen(true);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: {ideal: 640},
          height: {ideal: 640},
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
    } catch (err) {
      stopStream();
      setCameraOpen(false);
      setShowFallbackCapture(true);
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(kt.cameraPermissionDenied);
      } else {
        setCameraError(kt.cameraUnavailableFallback);
      }
    } finally {
      setCameraStarting(false);
    }
  };

  const handleCaptureFrame = () => {
    if (!videoRef.current) return;
    try {
      const processed = captureVideoToSquareJpeg(videoRef.current, 400, 0.7);
      onChange(processed);
      stopStream();
      setCameraOpen(false);
      setCameraError(null);
    } catch {
      setCameraError(kt.invalidImageErr);
    }
  };

  const handleCancelCamera = () => {
    stopStream();
    setCameraOpen(false);
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessing(true);
    setCameraError(null);
    try {
      const processed = await processImageToSquareJpeg(file, 400, 0.7);
      onChange(processed);
      stopStream();
      setCameraOpen(false);
    } catch {
      setCameraError(kt.invalidImageErr);
    } finally {
      setProcessing(false);
    }
  };

  const handleRemove = () => {
    stopStream();
    setCameraOpen(false);
    setCameraError(null);
    onChange(null);
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <KisanAvatar
            name={name || 'K'}
            photoUrl={value?.dataUrl}
            size="lg"
            lang={lang}
          />
          <div className="min-w-0">
            <div className="text-sm font-semibold text-slate-800">{kt.photoLabel}</div>
            <div className="text-xs text-slate-500">
              {value
                ? `${value.width}×${value.height}px · ${formatStorageBytes(value.byteSize)}`
                : kt.photoHelpText}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={processing || cameraStarting}
            onClick={startLiveCamera}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#166534] bg-white px-3 py-1.5 text-xs font-semibold text-[#166534] hover:bg-emerald-50 disabled:opacity-60"
          >
            {value ? <RefreshCw className="h-3.5 w-3.5" /> : <Camera className="h-3.5 w-3.5" />}
            <span>{value ? kt.retakeBtn : kt.takePhoto}</span>
          </button>

          <button
            type="button"
            disabled={processing}
            onClick={() => uploadInputRef.current?.click()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{value ? kt.replacePhoto : kt.uploadPhoto}</span>
          </button>

          {value && (
            <button
              type="button"
              onClick={handleRemove}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-red-200 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{kt.removePhoto}</span>
            </button>
          )}
        </div>
      </div>

      {/* Hidden inputs for file upload & device camera fallback */}
      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelected}
        className="hidden"
      />
      <input
        ref={fallbackCameraInputRef}
        type="file"
        accept="image/*"
        capture="user"
        onChange={handleFileSelected}
        className="hidden"
      />

      {/* Live camera capture preview */}
      {cameraOpen && (
        <div className="mt-3 rounded-xl border border-slate-200 bg-slate-900 p-3 text-white">
          <div className="relative mx-auto aspect-square w-full max-w-[260px] overflow-hidden rounded-xl bg-black">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="h-full w-full object-cover"
            />
            {cameraStarting && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 text-xs font-medium text-white">
                {kt.cameraStarting}
              </div>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              disabled={cameraStarting}
              onClick={handleCaptureFrame}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#166534] px-4 py-2 text-xs font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
            >
              <Camera className="h-4 w-4" />
              <span>{kt.captureBtn}</span>
            </button>
            <button
              type="button"
              onClick={handleCancelCamera}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-slate-600 bg-slate-800 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-700"
            >
              <X className="h-4 w-4" />
              <span>{TEXT[lang].cancel}</span>
            </button>
          </div>
        </div>
      )}

      {/* Clear message when camera permission is denied / unavailable + fallback button */}
      {cameraError && (
        <div className="mt-3 flex flex-col gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
            <span>{cameraError}</span>
          </div>
          {showFallbackCapture && (
            <button
              type="button"
              onClick={() => fallbackCameraInputRef.current?.click()}
              className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1 text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              <Camera className="h-3.5 w-3.5" />
              <span>{kt.fallbackCameraBtn}</span>
            </button>
          )}
        </div>
      )}
    </div>
  );
};
