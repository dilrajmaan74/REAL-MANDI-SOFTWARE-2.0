import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, Search, X} from 'lucide-react';
import type {Lang} from '../types/mandi';
import {KisanAvatar} from './KisanAvatar';

export interface KisanTypeAheadOption {
  id: string;
  name: string;
  code?: string;
  village?: string;
  mobile?: string;
  label: string;
  sublabel?: string;
  searchText?: string;
  badge?: string;
}

interface KisanTypeAheadSelectProps {
  lang: Lang;
  options: KisanTypeAheadOption[];
  value: string;
  onChange: (id: string) => void;
  photoMap: Map<string, string>;
  placeholder?: string;
  emptyText?: string;
  allowEmpty?: boolean;
  emptyOptionLabel?: string;
  disabled?: boolean;
}

export const KisanTypeAheadSelect: React.FC<KisanTypeAheadSelectProps> = ({
  lang,
  options,
  value,
  onChange,
  photoMap,
  placeholder,
  emptyText,
  allowEmpty = false,
  emptyOptionLabel,
  disabled = false,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((opt) => opt.id === value) || null,
    [options, value]
  );

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 60);
    return options
      .filter((opt) => {
        const hay =
          opt.searchText ||
          `${opt.code || ''} ${opt.name} ${opt.village || ''} ${opt.mobile || ''} ${opt.label} ${opt.sublabel || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 60);
  }, [options, query]);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex min-h-[48px] w-full items-center gap-2.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 focus-within:border-[#166534] focus-within:ring-2 focus-within:ring-[#166534]/20">
        {selectedOption ? (
          <KisanAvatar
            name={selectedOption.name}
            photoUrl={photoMap.get(selectedOption.id)}
            subtitle={selectedOption.sublabel || selectedOption.village}
            size="sm"
            lang={lang}
          />
        ) : (
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
        )}

        <input
          type="text"
          disabled={disabled}
          value={open ? query : selectedOption ? selectedOption.label : ''}
          placeholder={placeholder || (lang === 'pa' ? 'ਕਿਸਾਨ ਖੋਜੋ...' : 'Search kisan...')}
          onFocus={() => {
            if (disabled) return;
            setQuery('');
            setOpen(true);
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
          }}
          className="min-w-0 flex-1 bg-transparent text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none disabled:cursor-not-allowed"
        />

        {allowEmpty && value && !disabled && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setQuery('');
              setOpen(false);
            }}
            aria-label="Clear"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        )}

        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            if (disabled) return;
            setOpen((prev) => !prev);
            setQuery('');
          }}
          aria-label="Toggle list"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {open && !disabled && (
        <div className="absolute left-0 right-0 z-40 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white py-1 shadow-xl">
          {allowEmpty && emptyOptionLabel && (
            <button
              type="button"
              onClick={() => {
                onChange('');
                setQuery('');
                setOpen(false);
              }}
              className={`flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm hover:bg-emerald-50 ${
                !value ? 'bg-emerald-50/70 font-semibold text-[#166534]' : 'text-slate-700'
              }`}
            >
              <span>{emptyOptionLabel}</span>
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-center text-xs text-slate-500">
              {emptyText || (lang === 'pa' ? 'ਕੋਈ ਕਿਸਾਨ ਨਹੀਂ ਮਿਲਿਆ' : 'No matching kisan found')}
            </div>
          ) : (
            filtered.map((opt) => {
              const isSelected = opt.id === value;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChange(opt.id);
                    setQuery('');
                    setOpen(false);
                  }}
                  className={`flex w-full items-center gap-2.5 px-3 py-2 text-left transition-colors hover:bg-emerald-50 ${
                    isSelected ? 'bg-emerald-50/80' : ''
                  }`}
                >
                  <KisanAvatar
                    name={opt.name}
                    photoUrl={photoMap.get(opt.id)}
                    size="xs"
                    enlargeOnTap={false}
                    lang={lang}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-slate-900">
                        {opt.label}
                      </span>
                      {opt.badge && (
                        <span className="shrink-0 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-[#166534]">
                          {opt.badge}
                        </span>
                      )}
                    </div>
                    {opt.sublabel && (
                      <div className="truncate text-xs text-slate-500">{opt.sublabel}</div>
                    )}
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
