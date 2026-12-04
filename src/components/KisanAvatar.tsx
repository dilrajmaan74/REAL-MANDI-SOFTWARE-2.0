import React, {useState} from 'react';
import {createPortal} from 'react-dom';
import {X} from 'lucide-react';
import {TEXT} from '../lib/i18n';
import {getKisanInitials} from '../lib/photoUtils';
import type {Lang} from '../types/mandi';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg';

interface KisanAvatarProps {
  name: string;
  photoUrl?: string | null;
  subtitle?: string;
  size?: AvatarSize;
  enlargeOnTap?: boolean;
  lang?: Lang;
  className?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'h-7 w-7 text-[11px]',
  sm: 'h-9 w-9 text-xs',
  md: 'h-11 w-11 text-sm',
  lg: 'h-14 w-14 text-base',
};

const FALLBACK_TONES = [
  'bg-emerald-100 text-[#166534] border-emerald-200',
  'bg-sky-100 text-sky-800 border-sky-200',
  'bg-amber-100 text-amber-800 border-amber-200',
  'bg-indigo-100 text-indigo-800 border-indigo-200',
  'bg-teal-100 text-teal-800 border-teal-200',
];

function getToneClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) | 0;
  }
  return FALLBACK_TONES[Math.abs(hash) % FALLBACK_TONES.length];
}

export const KisanAvatar: React.FC<KisanAvatarProps> = ({
  name,
  photoUrl,
  subtitle,
  size = 'sm',
  enlargeOnTap = true,
  lang = 'pa',
  className = '',
}) => {
  const [enlarged, setEnlarged] = useState(false);
  const canEnlarge = Boolean(photoUrl && enlargeOnTap);
  const sizeClass = SIZE_CLASSES[size];
  const initials = getKisanInitials(name);
  const toneClass = getToneClass(name || '');
  const t = TEXT[lang];

  const handleOpen = (e: React.MouseEvent | React.KeyboardEvent) => {
    if (!canEnlarge) return;
    e.stopPropagation();
    e.preventDefault();
    setEnlarged(true);
  };

  return (
    <>
      <span
        role={canEnlarge ? 'button' : undefined}
        tabIndex={canEnlarge ? 0 : undefined}
        onClick={canEnlarge ? handleOpen : undefined}
        onKeyDown={
          canEnlarge
            ? (e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  handleOpen(e);
                }
              }
            : undefined
        }
        title={canEnlarge ? t.kisan.enlargeTitle : name}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full border font-bold select-none overflow-hidden ${sizeClass} ${
          photoUrl ? 'border-slate-200 bg-slate-100' : toneClass
        } ${canEnlarge ? 'cursor-zoom-in transition-transform hover:scale-105' : ''} ${className}`}
      >
        {photoUrl ? (
          <img
            src={photoUrl}
            alt={name}
            className="h-full w-full rounded-full object-cover"
          />
        ) : (
          <span>{initials}</span>
        )}
      </span>

      {enlarged &&
        photoUrl &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            onClick={() => setEnlarged(false)}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-bold text-slate-900">{name}</div>
                  {subtitle && <div className="truncate text-xs text-slate-500">{subtitle}</div>}
                </div>
                <button
                  type="button"
                  onClick={() => setEnlarged(false)}
                  aria-label={t.close}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="bg-slate-50 p-4 flex items-center justify-center">
                <img
                  src={photoUrl}
                  alt={name}
                  className="max-h-[400px] w-full max-w-[400px] aspect-square rounded-2xl border border-slate-200 object-cover"
                />
              </div>
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
