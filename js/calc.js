// Cálculos puros (sem DOM) — testados em tests/calc.test.mjs

export const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const pos = v => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : 0; };
const qtyOf = v => (v === undefined || v === null || v === '' ? 1 : pos(v));

/** Área de uma superfície: comprimento × altura × quantidade. */
export function surfaceArea(s) {
  return round2(pos(s.length) * pos(s.height) * qtyOf(s.qty));
}

/** Totais de um ambiente medido (ou com área pronta). */
export function roomTotals(room) {
  const count = qtyOf(room.count);
  const gross = round2((room.surfaces || []).reduce((t, s) => t + surfaceArea(s), 0));
  const deductions = round2((room.deductions || []).reduce((t, s) => t + surfaceArea(s), 0));
  let net;
  if (room.mode === 'manual') net = pos(room.manualArea);
  else net = Math.max(0, round2(gross - deductions));
  return { gross, deductions, net: round2(net), count, total: round2(net * count) };
}

export function measurementsTotal(rooms) {
  return round2((rooms || []).reduce((t, r) => t + roomTotals(r).total, 0));
}

/** Valor estimado da medição: área total medida × valor por m². */
export function measurementsValue(rooms, pricePerM2) {
  return round2(measurementsTotal(rooms) * pos(pricePerM2));
}

export const UNITS = {
  'm2': { label: 'm²', short: 'm²', priceLabel: 'Valor por m²' },
  'm': { label: 'Metro linear', short: 'm', priceLabel: 'Valor por metro' },
  'un': { label: 'Unidade', short: 'un.', priceLabel: 'Valor por unidade' },
  'dia': { label: 'Diária', short: 'dia(s)', priceLabel: 'Valor da diária', qtyLabel: 'Dias' },
  'vb': { label: 'Serviço fechado', short: 'serv.', priceLabel: 'Valor do serviço' },
};

export function itemTotal(item) {
  return round2(pos(item.qty) * pos(item.unitPrice));
}

/**
 * Totais do orçamento.
 * discount/entry: { type: 'percent' | 'value', value }
 */
export function quoteTotals(q) {
  const items = q.items || [];
  const extras = q.extras || [];
  const servicesTotal = round2(items.reduce((t, i) => t + itemTotal(i), 0));
  const extrasTotal = round2(extras.reduce((t, e) => t + pos(e.value), 0));
  const subtotal = round2(servicesTotal + extrasTotal);
  // Área total: a mesma metragem usada em vários serviços (ex.: selador + pintura na mesma parede) conta uma vez só.
  const areas = new Set(items.filter(i => (i.unit || 'm2') === 'm2' && pos(i.qty) > 0).map(i => round2(pos(i.qty))));
  const totalArea = round2([...areas].reduce((t, a) => t + a, 0));

  const d = q.discount || {};
  let discount = d.type === 'percent' ? subtotal * Math.min(pos(d.value), 100) / 100 : pos(d.value);
  discount = round2(Math.min(discount, subtotal));
  const final = round2(subtotal - discount);

  const e = q.entry || {};
  let entry = e.type === 'percent' ? final * Math.min(pos(e.value), 100) / 100 : pos(e.value);
  entry = round2(Math.min(entry, final));
  const remaining = round2(final - entry);
  const n = Math.max(1, Math.floor(pos(q.installments) || 1));
  const installmentValue = round2(remaining / n);

  return { servicesTotal, extrasTotal, subtotal, totalArea, discount, final, entry, remaining, installments: n, installmentValue };
}

/**
 * Andamento por etapas: cada serviço (e extra) é uma etapa que pode estar concluída e/ou paga.
 * O valor pago segue o desconto do orçamento (proporcional), para "falta" bater com o valor final.
 */
function quoteSteps(q) {
  const t = quoteTotals(q);
  const factor = t.subtotal > 0 ? t.final / t.subtotal : 1;
  const steps = [...(q.items || []).map(i => ({ value: itemTotal(i), doneAt: i.doneAt, paidAt: i.paidAt })),
    ...(q.extras || []).map(x => ({ value: round2(pos(x.value)), doneAt: x.doneAt, paidAt: x.paidAt }))]
    .map(s => ({ ...s, done: !!s.doneAt, paid: !!s.paidAt, charged: s.value * factor }));
  return { t, steps };
}

/** Pagamentos das etapas marcadas como pagas: [{ amount, date: 'yyyy-mm-dd' }]. */
export function quoteStagePayments(q) {
  return quoteSteps(q).steps.filter(s => s.paid).map(s => ({ amount: round2(s.charged), date: localISO(s.paidAt) }));
}
const localISO = ts => { const d = new Date(ts); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };

/** Valor cobrado de uma etapa (item 'i' ou extra 'x'), já com o desconto proporcional. */
export function stageCharge(q, kind, idx) {
  const { steps } = quoteSteps(q);
  const n = (q.items || []).length;
  const s = steps[kind === 'x' ? n + idx : idx];
  return s ? round2(s.charged) : 0;
}

/** Recebido de um orçamento aprovado que ainda não virou obra (lançamentos ligados ao orçamento). */
export function quoteReceived(q, movements) {
  return round2(movements.filter(m => m.type === 'in' && m.quoteId === q.id && !m.jobId).reduce((t, m) => t + pos(m.amount), 0));
}

export function quoteProgress(q) {
  const { t, steps } = quoteSteps(q);
  const paid = round2(Math.min(t.final, steps.filter(s => s.paid).reduce((a, s) => a + s.charged, 0)));
  return { total: steps.length, done: steps.filter(s => s.done).length, paidCount: steps.filter(s => s.paid).length, paid, remaining: round2(t.final - paid), final: t.final };
}

/**
 * Opções no cartão de crédito com a taxa da maquininha repassada.
 * Para receber o valor cheio: total = valor / (1 - taxa).
 * rates: array de % por número de parcelas (índice 0 = 1x).
 */
export function cardOptions(base, rates = [], max = 12) {
  const out = [];
  const b = pos(base);
  if (!b) return out;
  const limit = Math.min(12, Math.max(1, Math.floor(pos(max) || 12)));
  for (let n = 1; n <= limit; n++) {
    const raw = rates[n - 1];
    const rate = raw === null || raw === undefined || raw === '' ? 0 : Number(raw);
    if (!Number.isFinite(rate) || rate < 0 || rate >= 100) continue;
    const total = round2(b / (1 - rate / 100));
    out.push({ n, rate, total, installment: round2(total / n) });
  }
  return out;
}

export function ratesConfigured(rates = [], max = 12) {
  for (let i = 0; i < max; i++) {
    const r = rates[i];
    if (r === null || r === undefined || r === '') return false;
  }
  return true;
}

// ---------- Obras e financeiro ----------

export const JOB_STATUS = [
  { key: 'orcamento', label: 'Orçamento', tone: 'wait' },
  { key: 'aguardando', label: 'Aguardando aprovação', tone: 'wait' },
  { key: 'aprovado', label: 'Aprovado', tone: 'info' },
  { key: 'agendado', label: 'Agendado', tone: 'info' },
  { key: 'andamento', label: 'Em andamento', tone: 'run' },
  { key: 'concluido', label: 'Concluído', tone: 'ok' },
  { key: 'aguardando_pagamento', label: 'Aguardando pagamento', tone: 'warn' },
  { key: 'recebido', label: 'Recebido', tone: 'ok' },
  { key: 'cancelado', label: 'Cancelado', tone: 'bad' },
];
export const CONTRACTED = new Set(['aprovado', 'agendado', 'andamento', 'concluido', 'aguardando_pagamento', 'recebido']);
export const FINISHED = new Set(['concluido', 'aguardando_pagamento', 'recebido']);
export const jobStatus = key => JOB_STATUS.find(s => s.key === key) || JOB_STATUS[0];

export const QUOTE_STATUS = [
  { key: 'rascunho', label: 'Rascunho', tone: 'wait' },
  { key: 'enviado', label: 'Enviado', tone: 'info' },
  { key: 'aprovado', label: 'Aprovado', tone: 'ok' },
  { key: 'recusado', label: 'Recusado', tone: 'bad' },
];
export const quoteStatus = key => QUOTE_STATUS.find(s => s.key === key) || QUOTE_STATUS[0];

/** Data em que o orçamento foi aprovado (ou a data do orçamento, se não houver). */
export function quoteApprovedDate(q) { return q.approvedAt ? localISO(q.approvedAt) : (q.date || ''); }

export function jobDate(job) { return job.startDate || (job.createdAt ? new Date(job.createdAt).toISOString().slice(0, 10) : ''); }

export function receivedForJob(jobId, movements) {
  return round2(movements.filter(m => m.type === 'in' && m.jobId === jobId).reduce((t, m) => t + pos(m.amount), 0));
}

export function jobBalance(job, movements) {
  const received = receivedForJob(job.id, movements);
  const value = pos(job.value);
  return { value, received, balance: round2(Math.max(0, value - received)) };
}

const inPeriod = (iso, period) => {
  if (!period) return true;
  const k = (iso || '').slice(0, 7);
  return k === period;
};

/**
 * Resumo financeiro. period: 'yyyy-mm' ou null (tudo).
 * - contracted: obras contratadas (pela data de início) + orçamentos aprovados sem obra (pela aprovação)
 * - openQuotes/openCount: orçamentos em aberto (rascunho/enviado) do período
 * - received: dinheiro que de fato entrou
 * - receivable: quanto ainda falta receber das obras contratadas (sempre geral)
 * - expenses: despesas
 * - result: recebido − despesas
 */
export function financeSummary(jobs, movements, period = null, quotes = []) {
  const jobsValue = jobs.filter(j => CONTRACTED.has(j.status) && inPeriod(jobDate(j), period)).reduce((t, j) => t + pos(j.value), 0);
  // Orçamento aprovado que ainda não virou obra também conta (pela data da aprovação). Com obra, conta só a obra.
  const withJob = new Set(jobs.map(j => j.quoteId).filter(Boolean));
  const approvedValue = quotes.filter(q => q.status === 'aprovado' && !withJob.has(q.id) && inPeriod(quoteApprovedDate(q), period)).reduce((t, q) => t + quoteTotals(q).final, 0);
  const contracted = round2(jobsValue + approvedValue);
  const open = quotes.filter(q => (q.status === 'rascunho' || q.status === 'enviado') && inPeriod(q.date, period));
  const openQuotes = round2(open.reduce((t, q) => t + quoteTotals(q).final, 0));
  const approvedNoJob = quotes.filter(q => q.status === 'aprovado' && !withJob.has(q.id));
  // Recebido = só o que foi lançado em Recebidos (etapa marcada como paga também vira lançamento).
  const received = round2(movements.filter(m => m.type === 'in' && inPeriod(m.date, period)).reduce((t, m) => t + pos(m.amount), 0));
  const expenses = round2(movements.filter(m => m.type === 'out' && inPeriod(m.date, period)).reduce((t, m) => t + pos(m.amount), 0));
  const receivable = round2(jobs.filter(j => CONTRACTED.has(j.status)).reduce((t, j) => t + jobBalance(j, movements).balance, 0)
    + approvedNoJob.reduce((t, q) => t + Math.max(0, quoteTotals(q).final - quoteReceived(q, movements)), 0));
  return { contracted, received, expenses, receivable, result: round2(received - expenses), openQuotes, openCount: open.length };
}

export function lastMonths(n, from = new Date()) {
  const out = [];
  const d = new Date(from.getFullYear(), from.getMonth(), 1);
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1);
    out.push(`${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export function monthlySeries(jobs, movements, months, quotes = []) {
  return months.map(k => ({ key: k, ...financeSummary(jobs, movements, k, quotes) }));
}

/** Indicadores para relatórios. */
export function reportStats({ clients, quotes, jobs, movements }) {
  const sent = quotes.filter(q => q.status !== 'rascunho');
  const approved = quotes.filter(q => q.status === 'aprovado');
  const refused = quotes.filter(q => q.status === 'recusado');
  const conversion = sent.length ? round2(approved.length / sent.length * 100) : 0;

  const svc = new Map();
  for (const q of approved) {
    for (const it of q.items || []) {
      const k = (it.name || '').trim() || 'Sem nome';
      const cur = svc.get(k) || { name: k, count: 0, qty: 0, value: 0 };
      cur.count += 1; cur.qty = round2(cur.qty + pos(it.qty)); cur.value = round2(cur.value + itemTotal(it));
      svc.set(k, cur);
    }
  }
  const topServices = [...svc.values()].sort((a, b) => b.count - a.count || b.value - a.value);

  const byClient = new Map();
  for (const j of jobs.filter(j => CONTRACTED.has(j.status))) {
    const cur = byClient.get(j.clientId) || { clientId: j.clientId, jobs: 0, value: 0 };
    cur.jobs += 1; cur.value = round2(cur.value + pos(j.value));
    byClient.set(j.clientId, cur);
  }
  const topClients = [...byClient.values()].sort((a, b) => b.value - a.value).map(c => ({ ...c, name: clients.find(x => x.id === c.clientId)?.name || 'Cliente excluído' }));

  return {
    clients: clients.length,
    sent: sent.length,
    approved: approved.length,
    refused: refused.length,
    pending: quotes.filter(q => q.status === 'enviado').length,
    conversion,
    inProgress: jobs.filter(j => j.status === 'andamento').length,
    finished: jobs.filter(j => FINISHED.has(j.status)).length,
    topServices,
    topClients,
  };
}
