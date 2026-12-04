import {formatMaskedAadhaar} from './aadhaar';
import type {FirmSettings, MessageTemplates, PdfShareDocType} from '../types/mandi';

export const TEMPLATE_PLACEHOLDERS = [
  '{kisan}',
  '{aadhaar}',
  '{firm}',
  '{amount}',
  '{date}',
  '{due}',
  '{slipno}',
] as const;

export const DOC_TEMPLATE_KEYS: PdfShareDocType[] = [
  'aamad',
  'boli',
  'payment',
  'wapsi',
  'hisaab',
  'ledger',
  'report',
  'reminder',
];

export const DEFAULT_MESSAGE_TEMPLATES: MessageTemplates = {
  aamad:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਦੀ ਆਮਦ ਪਰਚੀ ਨੰ. {slipno} ({amount}) ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ।',
  boli:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਦੀ ਬੋਲੀ / ਜੇ-ਫਾਰਮ ਨੰ. {slipno} (ਰਕਮ {amount}) ਦੀ ਪਰਚੀ ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ।',
  payment:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਨੂੰ {slipno} ਦੇ ਵਿਰੁੱਧ {amount} ਭੁਗਤਾਨ ਦੀ ਰਸੀਦ ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ।',
  wapsi:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਦੀ ਉਧਾਰ ਵਾਪਸੀ ਰਸੀਦ ਨੰ. {slipno} ({amount}) ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ। ਬਾਕੀ ਬਕਾਇਆ: {due}।',
  hisaab:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਦਾ ਫਾਈਨਲ ਹਿਸਾਬ ਨੰ. {slipno} (ਦੇਣਯੋਗ: {amount}, ਬਾਕੀ ਉਧਾਰ: {due}) ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ।',
  ledger:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਤੱਕ ਦਾ ਉਧਾਰ ਖਾਤਾ ਸਟੇਟਮੈਂਟ ਭੇਜਿਆ ਜਾ ਰਿਹਾ ਹੈ। ਕੁੱਲ ਬਕਾਇਆ: {due}।',
  report: '{firm} ਵੱਲੋਂ ਮਿਤੀ {date} ਦੀ ਰਿਪੋਰਟ ({slipno}) ਭੇਜੀ ਜਾ ਰਹੀ ਹੈ।',
  reminder:
    'ਸਤਿ ਸ੍ਰੀ ਅਕਾਲ {kisan} ਜੀ, {firm} ਵੱਲੋਂ ਬੇਨਤੀ ਹੈ ਕਿ ਮਿਤੀ {date} ਤੱਕ ਤੁਹਾਡੇ ਖਾਤੇ ਦਾ ਕੁੱਲ ਬਕਾਇਆ {due} ਹੈ। ਕਿਰਪਾ ਕਰਕੇ ਸਮੇਂ ਸਿਰ ਵਾਪਸੀ ਕਰੋ ਜੀ।',
};

export interface TemplateVariables {
  kisan?: string;
  aadhaar?: string;
  firm?: string;
  amount?: string;
  date?: string;
  due?: string;
  slipno?: string;
}

export function getMessageTemplate(
  settings: FirmSettings | null | undefined,
  docType: PdfShareDocType
): string {
  const custom = settings?.message_templates?.[docType];
  if (typeof custom === 'string' && custom.trim()) {
    return custom;
  }
  return DEFAULT_MESSAGE_TEMPLATES[docType];
}

export function renderMessageTemplate(template: string, vars: TemplateVariables): string {
  const maskedAadhaar = formatMaskedAadhaar(vars.aadhaar);
  return template
    .replace(/\{kisan\}/g, vars.kisan || '—')
    .replace(/\{aadhaar\}/g, maskedAadhaar || '—')
    .replace(/\{firm\}/g, vars.firm || '—')
    .replace(/\{amount\}/g, vars.amount || '—')
    .replace(/\{date\}/g, vars.date || '—')
    .replace(/\{due\}/g, vars.due || '—')
    .replace(/\{slipno\}/g, vars.slipno || '—');
}

export function buildDocMessage(
  settings: FirmSettings | null | undefined,
  docType: PdfShareDocType,
  vars: TemplateVariables
): string {
  const template = getMessageTemplate(settings, docType);
  const maskedAadhaar = formatMaskedAadhaar(vars.aadhaar);
  const rendered = renderMessageTemplate(template, {...vars, aadhaar: maskedAadhaar});
  if (maskedAadhaar && !template.includes('{aadhaar}')) {
    return `${rendered}\nਆਧਾਰ: ${maskedAadhaar}`;
  }
  return rendered;
}
