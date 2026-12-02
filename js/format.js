// Formatação e conversão de valores (pt-BR)

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const num2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** R$ 1.234,56 (espaço comum, seguro para PDF). */
export function money(v) {
  const n = Number(v);
  return brl.format(Number.isFinite(n) ? n : 0).replace(/ /g, ' ');
}

/** 1.234,56 */
export function num(v, digits = 2) {
  const n = Number(v);
  if (!Number.isFinite(n)) return '0,00';
  if (digits === 2) return num2.format(n);
  return new Intl.NumberFormat('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(n);
}

export function area(v) { return `${num(v)} m²`; }

/** Aceita "2,8", "2.8", "1.234,56", "R$ 10,00". Retorna NaN se vazio/inválido. */
export function parseNum(input) {
  if (typeof input === 'number') return input;
  if (input == null) return NaN;
  let s = String(input).trim().replace(/[R$\s%]/g, '');
  if (!s) return NaN;
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Número para colocar em input (vírgula decimal, sem milhar). */
export function toInput(v) {
  if (v === null || v === undefined || v === '' || !Number.isFinite(Number(v))) return '';
  return String(Math.round(Number(v) * 100) / 100).replace('.', ',');
}

export function digits(s) { return String(s || '').replace(/\D/g, ''); }

export function formatPhone(s) {
  const d = digits(s);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return s || '';
}

/** Telefone válido brasileiro (10 ou 11 dígitos, opcionalmente com 55). */
export function isPhone(s) {
  const d = digits(s);
  return d.length === 10 || d.length === 11 || ((d.length === 12 || d.length === 13) && d.startsWith('55'));
}

export function waNumber(s) {
  let d = digits(s);
  if (!d) return '';
  if (d.length === 10 || d.length === 11) d = '55' + d;
  return d;
}

/** Data ISO (yyyy-mm-dd) local de hoje. */
export function today() {
  const d = new Date();
  return isoDate(d);
}
export function isoDate(d) {
  const z = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function addDays(iso, days) {
  const d = parseDate(iso) || new Date();
  d.setDate(d.getDate() + Number(days || 0));
  return isoDate(d);
}
export function parseDate(iso) {
  if (!iso) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) { const d = new Date(iso); return isNaN(d) ? null : d; }
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}
/** 02/12/2026 */
export function dateBR(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  return d.toLocaleDateString('pt-BR');
}
export function dateTimeBR(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  return `${d.toLocaleDateString('pt-BR')} ${d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}`;
}
export function monthKey(iso) {
  const d = parseDate(iso);
  if (!d) return '';
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}
const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS_FULL = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export function monthLabel(key, full = false) {
  const [y, m] = key.split('-').map(Number);
  return full ? `${MONTHS_FULL[m - 1]} de ${y}` : MONTHS[m - 1];
}
export function relTime(ts) {
  const diff = Date.now() - ts;
  const min = Math.round(diff / 60000);
  if (min < 1) return 'agora';
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  if (d === 1) return 'ontem';
  if (d < 30) return `há ${d} dias`;
  return new Date(ts).toLocaleDateString('pt-BR');
}

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

export function slug(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);
}

export function normalize(s) {
  return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function uid() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}
