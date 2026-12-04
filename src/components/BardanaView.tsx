import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {Edit3, Package, Plus, Search, Trash2, X} from 'lucide-react';
import {getBardanaBagType} from '../lib/bagUtils';
import {db} from '../lib/db';
import {formatDateIN} from '../lib/format';
import {TEXT} from '../lib/i18n';
import {getMainKisans} from '../lib/linkedParties';
import type {Bardana, BardanaBagType, BardanaType, Firm, Kisan, Lang} from '../types/mandi';

interface BardanaViewProps {
  lang: Lang;
  activeFirm: Firm;
}

function getTodayISO(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export const BardanaView: React.FC<BardanaViewProps> = ({lang, activeFirm}) => {
  const t = TEXT[lang];
  const bt = t.bardana;
  const todayISO = getTodayISO();

  const [entries, setEntries] = useState<Bardana[]>([]);
  const [kisans, setKisans] = useState<Kisan[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<BardanaType | 'all'>('all');
  const [bagTypeFilter, setBagTypeFilter] = useState<BardanaBagType | 'all'>('all');

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Bardana | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [date, setDate] = useState(todayISO);
  const [kisanId, setKisanId] = useState('');
  const [kisanSearch, setKisanSearch] = useState('');
  const [type, setType] = useState<BardanaType>('issue');
  const [bagType, setBagType] = useState<BardanaBagType>('new');
  const [bags, setBags] = useState('');
  const [remarks, setRemarks] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [bardanaRows, kisanRows] = await Promise.all([
        db.list<Bardana>('bardana', activeFirm.id),
        db.list<Kisan>('kisan', activeFirm.id),
      ]);
      setEntries(
        [...bardanaRows].sort((a, b) =>
          b.date !== a.date
            ? b.date.localeCompare(a.date)
            : b.created_at.localeCompare(a.created_at)
        )
      );
      setKisans(getMainKisans(kisanRows));
    } finally {
      setLoading(false);
    }
  }, [activeFirm.id]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const kisanMap = useMemo(() => new Map(kisans.map((k) => [k.id, k])), [kisans]);
  const activeKisans = useMemo(() => kisans.filter((k) => k.is_active), [kisans]);

  const matchingFormKisans = useMemo(() => {
    const q = kisanSearch.trim().toLowerCase();
    const pool = activeKisans.length > 0 ? activeKisans : kisans;
    if (!q) return pool;
    return pool.filter(
      (k) =>
        k.name.toLowerCase().includes(q) ||
        k.code.toLowerCase().includes(q) ||
        k.village.toLowerCase().includes(q)
    );
  }, [activeKisans, kisans, kisanSearch]);

  // Totals & per-kisan balance split by old / new (issued minus returned)
  const {totals, kisanBalances} = useMemo(() => {
    let totalIssued = 0;
    let totalReturned = 0;
    let oldIssued = 0;
    let oldReturned = 0;
    let newIssued = 0;
    let newReturned = 0;
    const perKisan = new Map<
      string,
      {oldIssued: number; oldReturned: number; newIssued: number; newReturned: number}
    >();

    for (const r of entries) {
      const qty = Number(r.bags) || 0;
      const bType = getBardanaBagType(r);
      const cur = perKisan.get(r.kisan_id) || {
        oldIssued: 0,
        oldReturned: 0,
        newIssued: 0,
        newReturned: 0,
      };
      if (r.type === 'issue') {
        totalIssued += qty;
        if (bType === 'old') {
          oldIssued += qty;
          cur.oldIssued += qty;
        } else {
          newIssued += qty;
          cur.newIssued += qty;
        }
      } else {
        totalReturned += qty;
        if (bType === 'old') {
          oldReturned += qty;
          cur.oldReturned += qty;
        } else {
          newReturned += qty;
          cur.newReturned += qty;
        }
      }
      perKisan.set(r.kisan_id, cur);
    }

    const q = search.trim().toLowerCase();
    const balanceList = Array.from(perKisan.entries())
      .map(([kid, stats]) => {
        const k = kisanMap.get(kid);
        const oldBalance = stats.oldIssued - stats.oldReturned;
        const newBalance = stats.newIssued - stats.newReturned;
        const issued = stats.oldIssued + stats.newIssued;
        const returned = stats.oldReturned + stats.newReturned;
        return {
          kisan_id: kid,
          kisan: k,
          oldIssued: stats.oldIssued,
          oldReturned: stats.oldReturned,
          oldBalance,
          newIssued: stats.newIssued,
          newReturned: stats.newReturned,
          newBalance,
          issued,
          returned,
          balance: oldBalance + newBalance,
        };
      })
      .filter((row) => {
        if (!q) return true;
        if (!row.kisan) return false;
        return (
          row.kisan.name.toLowerCase().includes(q) ||
          row.kisan.code.toLowerCase().includes(q) ||
          row.kisan.village.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Math.abs(b.balance) - Math.abs(a.balance));

    return {
      totals: {
        issued: totalIssued,
        returned: totalReturned,
        balance: totalIssued - totalReturned,
        oldIssued,
        oldReturned,
        oldBalance: oldIssued - oldReturned,
        newIssued,
        newReturned,
        newBalance: newIssued - newReturned,
      },
      kisanBalances: balanceList,
    };
  }, [entries, kisanMap, search]);

  const filteredEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return entries.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (bagTypeFilter !== 'all' && getBardanaBagType(r) !== bagTypeFilter) return false;
      if (!q) return true;
      const k = kisanMap.get(r.kisan_id);
      return (
        (k?.name.toLowerCase().includes(q) ?? false) ||
        (k?.code.toLowerCase().includes(q) ?? false) ||
        (k?.village.toLowerCase().includes(q) ?? false) ||
        r.remarks.toLowerCase().includes(q)
      );
    });
  }, [entries, typeFilter, bagTypeFilter, search, kisanMap]);

  const openAddForm = () => {
    setError(null);
    setEditing(null);
    setDate(todayISO);
    setKisanSearch('');
    setKisanId(activeKisans[0]?.id || kisans[0]?.id || '');
    setType('issue');
    setBagType('new');
    setBags('');
    setRemarks('');
    setFormOpen(true);
  };

  const openEditForm = (row: Bardana) => {
    setError(null);
    setEditing(row);
    setDate(row.date);
    setKisanSearch('');
    setKisanId(row.kisan_id);
    setType(row.type);
    setBagType(getBardanaBagType(row));
    setBags(String(row.bags));
    setRemarks(row.remarks);
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!kisanId) {
      setError(t.aamad.noKisansWarning);
      return;
    }
    const parsedBags = Math.round(Number(bags) || 0);
    if (parsedBags <= 0) {
      setError(
        lang === 'pa' ? 'ਬੋਰੀਆਂ ਦੀ ਗਿਣਤੀ 0 ਤੋਂ ਵੱਧ ਦਰਜ ਕਰੋ।' : 'Enter bag count greater than 0.'
      );
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await db.save<Bardana>('bardana', {
        id: editing?.id,
        firm_id: activeFirm.id,
        date: date || todayISO,
        kisan_id: kisanId,
        type,
        bag_type: bagType,
        bags: parsedBags,
        remarks: remarks.trim(),
      });
      setFormOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save bardana entry');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async (row: Bardana) => {
    await db.remove('bardana', row.id);
    await loadData();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">{bt.title}</h1>
            <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
              {t.cropSelector.allCrops}
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-500">
            {activeFirm.name} · {formatDateIN(todayISO)}
          </p>
        </div>

        <button
          type="button"
          onClick={openAddForm}
          className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#166534] px-5 py-3 text-base font-semibold text-white transition-colors hover:bg-[#14532d] whitespace-nowrap shrink-0"
        >
          <Plus className="h-5 w-5" />
          <span>{bt.add}</span>
        </button>
      </div>

      {/* Top Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{bt.totalIssued}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {totals.issued}
          </div>
          <div className="font-mono-num mt-1 text-xs text-slate-500">
            {t.aamad.oldShort}: {totals.oldIssued} · {t.aamad.newShort}: {totals.newIssued}
          </div>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4">
          <div className="text-xs font-semibold text-slate-500">{bt.totalReturned}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {totals.returned}
          </div>
          <div className="font-mono-num mt-1 text-xs text-slate-500">
            {t.aamad.oldShort}: {totals.oldReturned} · {t.aamad.newShort}: {totals.newReturned}
          </div>
        </div>
        <div className="rounded-2xl border border-[#166534]/30 bg-emerald-50/60 p-4">
          <div className="text-xs font-semibold text-[#166534]">{bt.netBalance}</div>
          <div className="font-mono-num mt-2 text-2xl font-bold text-slate-900">
            {totals.balance}
          </div>
          <div className="font-mono-num mt-1 text-xs font-semibold text-[#166534]">
            {bt.oldBalance}: {totals.oldBalance} · {bt.newBalance}: {totals.newBalance}
          </div>
        </div>
      </div>

      {/* Search & Type Filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t.kisan.searchPlaceholder}
            className="min-h-[46px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 shrink-0">
            {(['all', 'old', 'new'] as const).map((btf) => (
              <button
                key={btf}
                type="button"
                onClick={() => setBagTypeFilter(btf)}
                className={`min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  bagTypeFilter === btf
                    ? 'bg-white text-[#166534] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {btf === 'all'
                  ? bt.allBagTypes
                  : btf === 'old'
                    ? bt.bagTypeOld
                    : bt.bagTypeNew}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 shrink-0">
            {(['all', 'issue', 'return'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setTypeFilter(tab)}
                className={`min-h-[40px] rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                  typeFilter === tab
                    ? 'bg-white text-[#166534] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab === 'all' ? bt.allTypes : tab === 'issue' ? bt.issue : bt.return}
              </button>
            ))}
          </div>
        </div>
      </div>

      {!loading && entries.length === 0 ? (
        <div className="flex min-h-[260px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-[#166534]">
            <Package className="h-7 w-7" />
          </div>
          <h2 className="mt-4 text-lg font-bold text-slate-900">{bt.emptyTitle}</h2>
          <p className="mt-1.5 max-w-md text-sm text-slate-500">{bt.emptyDesc}</p>
          <button
            type="button"
            onClick={openAddForm}
            className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-[#166534] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#14532d]"
          >
            <Plus className="h-4 w-4" />
            <span>{bt.add}</span>
          </button>
        </div>
      ) : (
        <>
          {/* Kisan-wise Balance Section */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-base font-bold text-slate-900">{bt.kisanBalances}</h2>

            {/* Mobile Balance Cards */}
            <div className="mt-3 space-y-2.5 md:hidden">
              {kisanBalances.map((row) => (
                <div
                  key={row.kisan_id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/50 p-3.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-slate-900">
                      {row.kisan?.name || '—'}
                    </div>
                    <div className="text-xs text-slate-500">
                      <span className="font-mono-num">{row.kisan?.code || '—'}</span>
                      {row.kisan?.village ? ` · ${row.kisan.village}` : ''}
                    </div>
                    <div className="font-mono-num mt-1 text-xs font-semibold text-slate-700">
                      {bt.oldBalance}: {row.oldBalance} · {bt.newBalance}: {row.newBalance}
                    </div>
                    <div className="font-mono-num mt-0.5 text-[11px] text-slate-500">
                      {bt.issue}: {row.issued} · {bt.return}: {row.returned}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-mono-num text-xl font-bold ${
                        row.balance > 0 ? 'text-[#166534]' : 'text-slate-700'
                      }`}
                    >
                      {row.balance}
                    </div>
                    <div className="text-[11px] text-slate-500">{bt.bags}</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Balance Table */}
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">{t.kisan.code}</th>
                    <th className="py-2.5 px-3">{bt.kisan}</th>
                    <th className="py-2.5 px-3">{t.kisan.village}</th>
                    <th className="py-2.5 px-3 text-right">{bt.oldBalance}</th>
                    <th className="py-2.5 px-3 text-right">{bt.newBalance}</th>
                    <th className="py-2.5 px-3 text-right">{bt.totalIssued}</th>
                    <th className="py-2.5 px-3 text-right">{bt.totalReturned}</th>
                    <th className="py-2.5 pl-3 text-right">{bt.balance}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {kisanBalances.map((row) => (
                    <tr key={row.kisan_id} className="hover:bg-slate-50">
                      <td className="font-mono-num py-3 pr-3 font-bold text-[#166534]">
                        {row.kisan?.code || '—'}
                      </td>
                      <td className="py-3 px-3 font-semibold text-slate-900">
                        {row.kisan?.name || '—'}
                      </td>
                      <td className="py-3 px-3 text-slate-600">{row.kisan?.village || '—'}</td>
                      <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-800">
                        {row.oldBalance}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right font-semibold text-slate-800">
                        {row.newBalance}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right text-slate-700">
                        {row.issued}
                      </td>
                      <td className="font-mono-num py-3 px-3 text-right text-slate-700">
                        {row.returned}
                      </td>
                      <td className="font-mono-num py-3 pl-3 text-right font-bold text-[#166534]">
                        {row.balance}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Entries Ledger */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
            <h2 className="text-base font-bold text-slate-900">{bt.ledgerEntries}</h2>

            {/* Mobile Entry Cards */}
            <div className="mt-3 space-y-2.5 md:hidden">
              {filteredEntries.map((row) => {
                const k = kisanMap.get(row.kisan_id);
                const rowBagType = getBardanaBagType(row);
                return (
                  <div key={row.id} className="rounded-xl border border-slate-200 bg-white p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono-num">{formatDateIN(row.date)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              row.type === 'issue' ? 'text-[#166534]' : 'text-slate-700'
                            }`}
                          >
                            {row.type === 'issue' ? bt.issue : bt.return}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                            {rowBagType === 'old' ? bt.bagTypeOld : bt.bagTypeNew}
                          </span>
                        </div>
                        <div className="mt-0.5 truncate text-sm font-bold text-slate-900">
                          {k?.name || '—'}
                        </div>
                        <div className="text-xs text-slate-500">
                          {k ? `${k.code}${k.village ? ` · ${k.village}` : ''}` : '—'}
                        </div>
                        {row.remarks && (
                          <div className="mt-1 text-xs text-slate-600">{row.remarks}</div>
                        )}
                      </div>
                      <div className="font-mono-num text-lg font-bold text-slate-900 shrink-0">
                        {row.type === 'issue' ? `+${row.bags}` : `-${row.bags}`}
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => openEditForm(row)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800"
                      >
                        <Edit3 className="h-3.5 w-3.5 text-[#166534]" />
                        <span>{bt.edit}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSoftDelete(row)}
                        className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{t.kisan.deleteLabel}</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Entries Table */}
            <div className="mt-3 hidden overflow-x-auto md:block">
              <table className="w-full border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                    <th className="py-2.5 pr-3">{bt.date}</th>
                    <th className="py-2.5 px-3">{bt.kisan}</th>
                    <th className="py-2.5 px-3">{bt.type}</th>
                    <th className="py-2.5 px-3">{bt.bagType}</th>
                    <th className="py-2.5 px-3 text-right">{bt.bags}</th>
                    <th className="py-2.5 px-3">{bt.remarks}</th>
                    <th className="py-2.5 pl-3 text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredEntries.map((row) => {
                    const k = kisanMap.get(row.kisan_id);
                    const rowBagType = getBardanaBagType(row);
                    return (
                      <tr key={row.id} className="hover:bg-slate-50">
                        <td className="font-mono-num py-3 pr-3 text-slate-700">
                          {formatDateIN(row.date)}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-semibold text-slate-900">{k?.name || '—'}</div>
                          <div className="text-xs text-slate-500">
                            <span className="font-mono-num">{k?.code || '—'}</span>
                            {k?.village ? ` · ${k.village}` : ''}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span
                            className={`text-xs font-semibold ${
                              row.type === 'issue' ? 'text-[#166534]' : 'text-slate-700'
                            }`}
                          >
                            {row.type === 'issue' ? bt.issue : bt.return}
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                            {rowBagType === 'old' ? bt.bagTypeOld : bt.bagTypeNew}
                          </span>
                        </td>
                        <td className="font-mono-num py-3 px-3 text-right font-bold text-slate-900">
                          {row.bags}
                        </td>
                        <td className="py-3 px-3 text-slate-600">{row.remarks || '—'}</td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditForm(row)}
                              className="min-h-[38px] rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              {t.kisan.edit.split(' ')[0]}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSoftDelete(row)}
                              aria-label={t.kisan.deleteLabel}
                              className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-300 bg-white text-red-700 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Add / Edit Bardana Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-slate-200 bg-white p-5 shadow-xl sm:rounded-2xl sm:p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-xl font-bold text-slate-900">
                {editing ? bt.edit : bt.add}
              </h2>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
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

            <form onSubmit={handleSave} className="mt-5 space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">{bt.date} *</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.kisan} *
                </label>
                {kisans.length === 0 ? (
                  <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                    {t.aamad.noKisansWarning}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                      <input
                        type="search"
                        value={kisanSearch}
                        onChange={(e) => setKisanSearch(e.target.value)}
                        placeholder={t.aamad.searchKisan}
                        className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 focus:border-[#166534] focus:outline-none"
                      />
                    </div>
                    <select
                      required
                      value={kisanId}
                      onChange={(e) => setKisanId(e.target.value)}
                      className="min-h-[48px] w-full rounded-xl border border-slate-300 bg-white px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                    >
                      {matchingFormKisans.map((k) => (
                        <option key={k.id} value={k.id}>
                          {k.code} · {k.name}
                          {k.village ? ` (${k.village})` : ''}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">{bt.type}</label>
                <div className="grid grid-cols-2 gap-2">
                  {(['issue', 'return'] as BardanaType[]).map((tp) => (
                    <button
                      key={tp}
                      type="button"
                      onClick={() => setType(tp)}
                      className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        type === tp
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {tp === 'issue' ? bt.issue : bt.return}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.bagType}
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {(['new', 'old'] as BardanaBagType[]).map((bTp) => (
                    <button
                      key={bTp}
                      type="button"
                      onClick={() => setBagType(bTp)}
                      className={`min-h-[48px] rounded-xl border px-3 text-sm font-semibold transition-colors ${
                        bagType === bTp
                          ? 'border-[#166534] bg-[#166534] text-white'
                          : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {bTp === 'new' ? bt.bagTypeNew : bt.bagTypeOld}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">{bt.bags} *</label>
                <input
                  type="number"
                  required
                  min="1"
                  step="1"
                  value={bags}
                  onChange={(e) => setBags(e.target.value)}
                  placeholder="50"
                  className="font-mono-num min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-slate-700">
                  {bt.remarks}
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder={lang === 'pa' ? '50 ਬੋਰੀ ਕਣਕ ਵਾਸਤੇ' : '50 empty bags for wheat'}
                  className="min-h-[48px] w-full rounded-xl border border-slate-300 px-4 text-base text-slate-900 focus:border-[#166534] focus:outline-none focus:ring-2 focus:ring-[#166534]/20"
                />
              </div>

              <div className="flex flex-col-reverse gap-3 pt-2 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[48px] rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving || kisans.length === 0}
                  className="min-h-[48px] rounded-xl bg-[#166534] px-6 py-2.5 text-base font-semibold text-white hover:bg-[#14532d] disabled:opacity-60"
                >
                  {saving ? t.saving : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
