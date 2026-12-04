import {TEXT} from './i18n';
import type {Boli, JForm, Kisan, Lang, LinkedRelation} from '../types/mandi';

export const LINKED_RELATIONS: LinkedRelation[] = [
  'brother',
  'sister',
  'mother',
  'father',
  'wife',
  'son',
  'thekedar',
  'other',
];

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function isMainKisan(k?: Kisan | null): boolean {
  if (!k) return false;
  return k.kind !== 'linked' && !(k.main_kisan_id && k.main_kisan_id.trim().length > 0);
}

export function isLinkedParty(k?: Kisan | null): boolean {
  return Boolean(k && !isMainKisan(k));
}

export function getMainKisans(kisans: Kisan[]): Kisan[] {
  return kisans.filter(isMainKisan);
}

export function getLinkedPartiesForMain(kisans: Kisan[], mainKisanId: string): Kisan[] {
  if (!mainKisanId) return [];
  return kisans.filter((k) => isLinkedParty(k) && k.main_kisan_id === mainKisanId);
}

export function getPartiesForMain(kisans: Kisan[], mainKisanId: string): Kisan[] {
  const main = kisans.find((k) => k.id === mainKisanId && isMainKisan(k));
  if (!main) return [];
  return [main, ...getLinkedPartiesForMain(kisans, mainKisanId)];
}

export function resolveMainKisanId(
  kisanOrPartyId: string | undefined,
  kisanMap: Map<string, Kisan>
): string {
  if (!kisanOrPartyId) return '';
  const k = kisanMap.get(kisanOrPartyId);
  if (!k) return kisanOrPartyId;
  if (isLinkedParty(k) && k.main_kisan_id) {
    return k.main_kisan_id;
  }
  return k.id;
}

export function getRelationLabel(
  relation: LinkedRelation | 'self' | undefined,
  lang: Lang
): string {
  const rels = TEXT[lang].kisan.relations;
  if (!relation || relation === 'self') return rels.self;
  return rels[relation] || rels.other;
}

export function formatPartyLabel(
  party: Kisan | undefined | null,
  mainKisan: Kisan | undefined | null,
  lang: Lang
): string {
  if (!party) return mainKisan?.name || '—';
  const rels = TEXT[lang].kisan.relations;
  if (isLinkedParty(party)) {
    const relName = rels[party.relation || 'other'] || rels.other;
    const mainName = mainKisan?.name || '—';
    return lang === 'pa'
      ? `${party.name} (${relName} — ${mainName})`
      : `${party.name} (${relName} of ${mainName})`;
  }
  return `${party.name} (${rels.self})`;
}

export function resolvePartyAndMain(
  kisanMap: Map<string, Kisan>,
  mainKisanId: string,
  partyKisanId?: string
): {mainKisan?: Kisan; partyKisan?: Kisan} {
  const candidateParty = partyKisanId ? kisanMap.get(partyKisanId) : undefined;
  const resolvedMainId =
    candidateParty && isLinkedParty(candidateParty) && candidateParty.main_kisan_id
      ? candidateParty.main_kisan_id
      : mainKisanId || candidateParty?.id || '';
  const mainKisan = resolvedMainId ? kisanMap.get(resolvedMainId) : undefined;
  const partyKisan = candidateParty || mainKisan;
  return {mainKisan, partyKisan};
}

export interface PartyBreakdownRow {
  boliId: string;
  partyId: string;
  partyName: string;
  relationLabel: string;
  isLinked: boolean;
  jformNo: string;
  date: string;
  qtl: number;
  amount: number;
  paid: number;
  balance: number;
}

export function buildPartyBreakdownRows(params: {
  mainKisanId: string;
  boliRows: Boli[];
  jformByBoli: Map<string, JForm>;
  paidByBoli: Map<string, number>;
  kisanMap: Map<string, Kisan>;
  lang: Lang;
}): PartyBreakdownRow[] {
  const {mainKisanId, boliRows, jformByBoli, paidByBoli, kisanMap, lang} = params;
  const mainKisan = kisanMap.get(mainKisanId);

  return boliRows
    .filter((b) => {
      const partyId = b.party_kisan_id || b.kisan_id;
      const effectiveMain = resolveMainKisanId(partyId, kisanMap) || b.kisan_id;
      return effectiveMain === mainKisanId || b.kisan_id === mainKisanId;
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((b) => {
      const partyId = b.party_kisan_id || b.kisan_id;
      const party = kisanMap.get(partyId) || mainKisan;
      const linked = Boolean(party && isLinkedParty(party));
      const relationLabel = linked
        ? getRelationLabel(party?.relation || 'other', lang)
        : getRelationLabel('self', lang);
      const jf = jformByBoli.get(b.id);
      const amount = round2(Number(b.net_for_kisan) || 0);
      const paid = round2(paidByBoli.get(b.id) || 0);
      const balance = round2(amount - paid);
      return {
        boliId: b.id,
        partyId,
        partyName: party?.name || mainKisan?.name || '—',
        relationLabel,
        isLinked: linked,
        jformNo: jf?.jform_no || '—',
        date: b.date,
        qtl: round2(Number(b.weight_qtl) || 0),
        amount,
        paid,
        balance,
      };
    });
}
