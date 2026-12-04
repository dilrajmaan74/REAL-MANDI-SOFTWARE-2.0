import React, {useEffect, useRef, useState} from 'react';
import {Building2, Check, ChevronDown, Plus} from 'lucide-react';
import {TEXT} from '../lib/i18n';
import type {Firm, Lang} from '../types/mandi';

interface FirmSwitcherProps {
  lang: Lang;
  firms: Firm[];
  activeFirm: Firm | null;
  onSelectFirm: (firmId: string) => void;
  onAddFirm: () => void;
}

export const FirmSwitcher: React.FC<FirmSwitcherProps> = ({
  lang,
  firms,
  activeFirm,
  onSelectFirm,
  onAddFirm,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const t = TEXT[lang];

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex min-h-[44px] max-w-[230px] items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-left transition-colors hover:bg-slate-50 sm:max-w-[300px]"
      >
        {activeFirm?.logo_url ? (
          <img
            src={activeFirm.logo_url}
            alt={activeFirm.name}
            referrerPolicy="no-referrer"
            className="h-7 w-7 shrink-0 rounded-lg border border-slate-200 object-cover"
          />
        ) : (
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#166534] text-xs font-bold text-white">
            {activeFirm?.name ? activeFirm.name.slice(0, 1).toUpperCase() : <Building2 className="h-4 w-4" />}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-900">
            {activeFirm?.name || t.firms}
          </div>
          {(activeFirm?.license_no || activeFirm?.mobile) && (
            <div className="truncate text-[11px] text-slate-500">
              {activeFirm.license_no || activeFirm.mobile}
            </div>
          )}
        </div>
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
      </button>

      {open && (
        <div className="absolute left-0 top-full z-50 mt-2 w-72 rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
          <div className="px-2.5 py-1.5 text-xs font-semibold text-slate-500">{t.switchFirm}</div>
          <div className="max-h-64 space-y-1 overflow-y-auto">
            {firms.map((firm) => {
              const selected = firm.id === activeFirm?.id;
              return (
                <button
                  key={firm.id}
                  type="button"
                  onClick={() => {
                    onSelectFirm(firm.id);
                    setOpen(false);
                  }}
                  className={`flex min-h-[44px] w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors ${
                    selected ? 'bg-emerald-50 text-[#166534]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {firm.logo_url ? (
                    <img
                      src={firm.logo_url}
                      alt={firm.name}
                      referrerPolicy="no-referrer"
                      className="h-8 w-8 shrink-0 rounded-lg border border-slate-200 object-cover"
                    />
                  ) : (
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs font-bold text-slate-700">
                      {firm.name.slice(0, 1).toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{firm.name}</div>
                    {(firm.mobile || firm.license_no) && (
                      <div className="truncate text-xs text-slate-500">
                        {firm.mobile || firm.license_no}
                      </div>
                    )}
                  </div>
                  {selected && <Check className="h-4 w-4 shrink-0 text-[#166534]" />}
                </button>
              );
            })}
          </div>

          <div className="mt-2 border-t border-slate-100 pt-2">
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                onAddFirm();
              }}
              className="flex min-h-[44px] w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold text-[#166534] hover:bg-emerald-50"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span>{t.addFirm}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
