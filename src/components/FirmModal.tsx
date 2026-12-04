import React, {useState} from 'react';
import {Building2, Upload, X} from 'lucide-react';
import {db} from '../lib/db';
import {TEXT} from '../lib/i18n';
import type {Firm, Lang} from '../types/mandi';

interface FirmModalProps {
  lang: Lang;
  initialFirm?: Firm | null;
  onClose: () => void;
  onSaved: (firm: Firm) => void;
}

async function resizeLogoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 128;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/webp', 0.72));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result);
    };
    reader.onerror = () => reject(new Error('Failed to read image'));
    reader.readAsDataURL(file);
  });
}

export const FirmModal: React.FC<FirmModalProps> = ({lang, initialFirm, onClose, onSaved}) => {
  const t = TEXT[lang];
  const isEdit = Boolean(initialFirm);

  const [name, setName] = useState(initialFirm?.name || '');
  const [address, setAddress] = useState(initialFirm?.address || '');
  const [mobile, setMobile] = useState(initialFirm?.mobile || '');
  const [licenseNo, setLicenseNo] = useState(initialFirm?.license_no || '');
  const [logoUrl, setLogoUrl] = useState(initialFirm?.logo_url || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const dataUrl = await resizeLogoToDataUrl(file);
      setLogoUrl(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo upload failed');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError(lang === 'pa' ? 'ਫਰਮ ਦਾ ਨਾਮ ਲਾਜ਼ਮੀ ਹੈ।' : 'Firm name is required.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const saved = await db.save<Firm>('firms', {
        id: initialFirm?.id,
        firm_id: initialFirm?.firm_id,
        name: trimmedName,
        address: address.trim(),
        mobile: mobile.trim(),
        license_no: licenseNo.trim(),
        logo_url: logoUrl,
      });
      onSaved(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save firm');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-6 shadow-xl sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4">
          <h2 className="text-xl font-bold text-slate-900">
            {isEdit ? t.editFirm : t.addFirm}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="flex items-center gap-4">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt={name || 'Logo'}
                referrerPolicy="no-referrer"
                className="h-16 w-16 shrink-0 rounded-2xl border border-slate-200 object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-100 text-slate-500">
                <Building2 className="h-7 w-7" />
              </div>
            )}
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              <Upload className="h-4 w-4 text-[#166534]" />
              <span>{t.uploadLogo}</span>
              <input type="file" accept="image/*" onChange={handleLogoChange} className="sr-only" />
            </label>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">{t.firmName}</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              placeholder={lang === 'pa' ? 'ਮਿਸਾਲ: ਸੰਧੂ ਟਰੇਡਿੰਗ ਕੰਪਨੀ' : 'e.g. Sandhu Trading Co.'}
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              {t.firmAddress}
            </label>
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
              placeholder={lang === 'pa' ? 'ਦੁਕਾਨ ਨੰ. 12, ਅਨਾਜ ਮੰਡੀ, ਖੰਨਾ' : 'Shop 12, Grain Market, Khanna'}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.firmMobile}
              </label>
              <input
                type="tel"
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                placeholder="9876543210"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-medium text-slate-700">
                {t.firmLicense}
              </label>
              <input
                type="text"
                value={licenseNo}
                onChange={(e) => setLicenseNo(e.target.value)}
                className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                placeholder="PB-KHN-1042"
              />
            </div>
          </div>

          <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
            >
              {saving ? t.saving : t.save}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
