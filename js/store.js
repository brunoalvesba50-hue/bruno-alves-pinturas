// Regras de dados: configurações, cadastros, histórico e backup.
import { db, STORES } from './db.js';
import { uid, today } from './format.js';
import { stageCharge } from './calc.js';

export const DEFAULT_CHECKLIST = [
  'Visita e medição',
  'Conferência das superfícies',
  'Definição das cores',
  'Confirmação dos materiais',
  'Proteção do ambiente',
  'Preparação das superfícies',
  'Execução da pintura',
  'Acabamento',
  'Limpeza',
  'Entrega ao cliente',
];

// Serviços iniciais: só nome e descrição. Os preços ficam em branco para o Bruno definir.
const SEED_SERVICES = [
  ['Pintura interna', 'Pintura de paredes internas.'],
  ['Pintura externa', 'Pintura de paredes e áreas externas.'],
  ['Pintura de fachadas', 'Pintura da fachada do imóvel.'],
  ['Pintura de muros', 'Pintura de muros e divisas.'],
  ['Pintura de tetos', 'Pintura de tetos e forros.'],
  ['Grafiato', 'Aplicação de grafiato.'],
  ['Texturas', 'Aplicação de textura.'],
  ['Preparação de superfícies', 'Limpeza e preparo da superfície antes da pintura.'],
  ['Lixamento', 'Lixamento de paredes e superfícies.'],
  ['Correções de paredes', 'Correção de trincas, furos e imperfeições.'],
  ['Aplicação de selador', 'Aplicação de selador antes da tinta.'],
  ['Acabamentos', 'Acabamentos e arremates finais.'],
];

export const DEFAULT_SETTINGS = {
  id: 'settings',
  companyName: 'BRUNO ALVES PINTURAS',
  ownerName: 'Bruno',
  slogan: 'Qualidade em cada detalhe.',
  cnpj: '58.020.805/0001-87',
  phone: '(12) 99665-3963',
  whatsapp: '(12) 99665-3963',
  region: 'Sapucaí-Mirim e região, Minas Gerais e cidades próximas',
  logo: null, // dataURL personalizado; null = logo padrão do app
  pixKey: '',
  paymentMethods: ['Pix', 'Dinheiro', 'Transferência bancária', 'Cartão de crédito'],
  validityDays: 15,
  includedDefault: 'Mão de obra completa dos serviços descritos acima.',
  preparationDefault: 'Preparação das superfícies conforme descrito nos serviços (limpeza, lixamento e correções quando indicados).',
  termsDefault: 'Os materiais (tintas, massas, lixas, seladores e afins) são fornecidos pelo cliente.\nO valor apresentado corresponde somente à mão de obra.\nAlterações no escopo podem alterar o valor e o prazo.',
  card: { max: 12, rates: Array(12).fill(null) }, // simulador interno: nunca vai para o PDF
  lastBackupAt: null,
};

let settingsCache = null;

export async function getSettings() {
  if (settingsCache) return settingsCache;
  const s = await db.get('meta', 'settings');
  settingsCache = { ...DEFAULT_SETTINGS, ...(s || {}), card: { ...DEFAULT_SETTINGS.card, ...(s?.card || {}) } };
  return settingsCache;
}

export async function saveSettings(patch, summary = 'Configurações atualizadas') {
  const cur = await getSettings();
  const next = { ...cur, ...patch, id: 'settings' };
  await db.put('meta', next);
  settingsCache = next;
  if (summary) await log('config', 'settings', 'edit', summary);
  return next;
}

export async function init() {
  const seeded = await db.get('meta', 'seeded');
  if (!seeded) {
    const now = Date.now();
    await db.putMany('services', SEED_SERVICES.map(([name, description], i) => ({
      id: uid(), name, description, unit: 'm2', price: null, notes: '', active: true, order: i, createdAt: now, updatedAt: now,
    })));
    await db.put('meta', { id: 'seeded', at: now });
    await db.put('meta', { ...DEFAULT_SETTINGS });
  }
  if (!(await db.get('meta', 'migr-stage-mv'))) {
    await migrateStagePayments();
    await db.put('meta', { id: 'migr-stage-mv', at: Date.now() });
  }
  settingsCache = null;
  return getSettings();
}

const isoOf = ts => { const d = new Date(ts); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/**
 * Cria o lançamento em Recebidos de uma etapa paga do orçamento.
 * kind: 'i' (serviço) ou 'x' (extra); idx: posição. Liga à obra, se existir.
 */
export async function createStageMovement(q, kind, idx, job, paidAt = Date.now()) {
  const it = (kind === 'x' ? q.extras : q.items)[idx];
  const now = Date.now();
  const mv = {
    id: uid(), type: 'in', category: 'parcela', amount: stageCharge(q, kind, idx), date: isoOf(paidAt),
    jobId: job?.id || '', quoteId: q.id, clientId: q.clientId, description: `Etapa: ${it?.name || 'serviço'}`,
    method: '', stageRef: `${kind}:${it?.id || idx}`, createdAt: now, updatedAt: now,
  };
  await db.put('movements', mv);
  return mv;
}

/** Etapas marcadas como pagas antes desta versão viram lançamentos em Recebidos (uma vez só). */
async function migrateStagePayments() {
  const [quotes, jobs] = await Promise.all([db.all('quotes'), db.all('jobs')]);
  for (const q of quotes) {
    let changed = false;
    const job = jobs.find(j => j.quoteId === q.id);
    for (const [kind, list] of [['i', q.items || []], ['x', q.extras || []]]) {
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (it.paidAt && !it.paidMovementId) {
          const mv = await createStageMovement(q, kind, i, job, it.paidAt);
          it.paidMovementId = mv.id;
          changed = true;
        }
      }
    }
    if (changed) await db.put('quotes', q);
  }
}

// ---------- histórico ----------
export async function log(entity, entityId, action, summary) {
  const entry = { id: uid(), at: Date.now(), entity, entityId, action, summary };
  await db.put('history', entry);
  return entry;
}
export async function recentHistory(limit = 10) {
  const all = await db.all('history');
  return all.sort((a, b) => b.at - a.at).slice(0, limit);
}

// ---------- CRUD genérico ----------
export async function save(store, record, summary) {
  const now = Date.now();
  const isNew = !record.id;
  const rec = { ...record, id: record.id || uid(), createdAt: record.createdAt || now, updatedAt: now };
  await db.put(store, rec);
  if (summary) await log(store, rec.id, isNew ? 'create' : 'edit', summary);
  return rec;
}
export async function remove(store, id, summary) {
  await db.del(store, id);
  if (summary) await log(store, id, 'delete', summary);
}
export const list = store => db.all(store);
export const get = (store, id) => db.get(store, id);

export async function loadAll() {
  const [clients, services, quotes, jobs, movements] = await Promise.all(
    ['clients', 'services', 'quotes', 'jobs', 'movements'].map(s => db.all(s)));
  return { clients, services, quotes, jobs, movements };
}

export async function nextQuoteNumber() {
  const c = (await db.get('meta', 'counter-quote')) || { id: 'counter-quote', value: 0 };
  const quotes = await db.all('quotes');
  const maxUsed = quotes.reduce((m, q) => Math.max(m, Number(q.number) || 0), 0);
  const value = Math.max(c.value, maxUsed) + 1;
  await db.put('meta', { id: 'counter-quote', value });
  return value;
}

export function newQuote(settings) {
  return {
    id: null, number: null, status: 'rascunho', clientId: '', date: today(),
    workAddress: { sameAsClient: true, address: '', district: '', city: '' },
    rooms: [], items: [], extras: [],
    discount: { type: 'percent', value: '' },
    entry: { type: 'percent', value: '' },
    installments: 1, stagePayment: '',
    paymentMethods: [...(settings.paymentMethods || [])],
    startDate: '', duration: '', validityDays: settings.validityDays || 15,
    included: settings.includedDefault, preparation: settings.preparationDefault,
    terms: settings.termsDefault, notes: '',
  };
}

export function newJob() {
  return {
    id: null, clientId: '', quoteId: '', address: '', services: '', area: '', value: '',
    startDate: '', endDate: '', status: 'aprovado', notes: '',
    checklist: DEFAULT_CHECKLIST.map(label => ({ label, done: false, doneAt: null })),
  };
}

// ---------- backup ----------
function blobToDataURL(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });
}
async function dataURLToBlob(url) { return (await fetch(url)).blob(); }

export async function exportBackup() {
  const data = { app: 'bruno-alves-pinturas', version: 1, exportedAt: new Date().toISOString() };
  for (const s of STORES) data[s] = await db.all(s);
  data.photos = await Promise.all(data.photos.map(async p => ({ ...p, blob: p.blob ? await blobToDataURL(p.blob) : null })));
  return data;
}

export async function importBackup(data) {
  if (!data || data.app !== 'bruno-alves-pinturas' || !Array.isArray(data.clients)) {
    throw new Error('Este arquivo não é um backup do aplicativo Bruno Alves Pinturas.');
  }
  const photos = await Promise.all((data.photos || []).map(async p => ({ ...p, blob: p.blob ? await dataURLToBlob(p.blob) : null })));
  const clean = {};
  for (const s of STORES) clean[s] = Array.isArray(data[s]) ? data[s] : [];
  clean.photos = photos;
  await db.replaceAll(clean);
  settingsCache = null;
  await log('config', 'backup', 'import', 'Backup restaurado');
}
