// Testes dos cálculos. Rodar: node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { surfaceArea, roomTotals, measurementsTotal, measurementsValue, quoteProgress, quoteTotals, cardOptions, financeSummary, reportStats, jobBalance, ratesConfigured } from '../js/calc.js';
import { parseNum, money, toInput, waNumber, isPhone, addDays } from '../js/format.js';
import { fillTemplate, TEMPLATES } from '../js/messages.js';

test('área da parede = comprimento × altura × quantidade', () => {
  assert.equal(surfaceArea({ length: 4, height: 2.8 }), 11.2);
  assert.equal(surfaceArea({ length: 3, height: 2.8, qty: 2 }), 16.8);
  assert.equal(surfaceArea({ length: '', height: 2.8 }), 0);
});

test('exemplo do quarto: 4 paredes somam 39,2 m²', () => {
  const room = { mode: 'measure', surfaces: [{ length: 4, height: 2.8 }, { length: 3, height: 2.8 }, { length: 4, height: 2.8 }, { length: 3, height: 2.8 }], deductions: [] };
  assert.equal(roomTotals(room).net, 39.2);
});

test('descontos de porta e janela', () => {
  const room = { mode: 'measure', surfaces: [{ length: 4, height: 2.8 }, { length: 3, height: 2.8 }, { length: 4, height: 2.8 }, { length: 3, height: 2.8 }], deductions: [{ length: 0.8, height: 2.1 }, { length: 1.2, height: 1 }] };
  const t = roomTotals(room);
  assert.equal(t.gross, 39.2);
  assert.equal(t.deductions, 2.88);
  assert.equal(t.net, 36.32);
});

test('área pronta e quantidade de ambientes', () => {
  assert.equal(roomTotals({ mode: 'manual', manualArea: 50, count: 2 }).total, 100);
  assert.equal(measurementsTotal([{ mode: 'manual', manualArea: 10 }, { mode: 'manual', manualArea: 5.5 }]), 15.5);
});

test('desconto nunca deixa a área negativa', () => {
  assert.equal(roomTotals({ mode: 'measure', surfaces: [{ length: 1, height: 1 }], deductions: [{ length: 2, height: 2 }] }).net, 0);
});

test('orçamento: metragem × preço + extras − desconto, entrada e parcelas', () => {
  const q = {
    items: [{ qty: 36.32, unitPrice: 20, unit: 'm2' }, { qty: 36.32, unitPrice: 5, unit: 'm2' }],
    extras: [{ value: 150 }],
    discount: { type: 'percent', value: 10 },
    entry: { type: 'percent', value: 30 },
    installments: 2,
  };
  const t = quoteTotals(q);
  assert.equal(t.servicesTotal, 908);
  assert.equal(t.subtotal, 1058);
  assert.equal(t.discount, 105.8);
  assert.equal(t.final, 952.2);
  assert.equal(t.entry, 285.66);
  assert.equal(t.remaining, 666.54);
  assert.equal(t.installmentValue, 333.27);
  assert.equal(t.totalArea, 36.32); // mesma parede com selador + pintura conta uma vez
});

test('desconto em reais limitado ao subtotal', () => {
  const t = quoteTotals({ items: [{ qty: 10, unitPrice: 10 }], extras: [], discount: { type: 'value', value: 500 } });
  assert.equal(t.final, 0);
});

test('cartão: taxa repassada para receber o valor cheio, até 12x', () => {
  const rates = [5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 12];
  const o = cardOptions(1000, rates, 12);
  assert.equal(o.length, 12);
  assert.equal(o[0].total, 1052.63);
  assert.equal(o[11].total, 1136.36);
  assert.equal(o[11].installment, 94.7);
  // líquido recebido após a taxa ≈ valor original
  assert.ok(Math.abs(o[11].total * (1 - 0.12) - 1000) < 0.01);
});

test('cartão sem taxa cadastrada mostra o valor sem acréscimo', () => {
  const o = cardOptions(1200, [], 12);
  assert.equal(o[0].total, 1200);
  assert.equal(o[11].installment, 100);
  assert.equal(ratesConfigured([], 12), false);
  assert.equal(ratesConfigured(Array(12).fill(0), 12), true);
});

test('financeiro separa contratado, recebido, a receber e despesas', () => {
  const jobs = [
    { id: 'a', status: 'andamento', value: 5000, startDate: '2026-12-03' },
    { id: 'b', status: 'cancelado', value: 9000, startDate: '2026-12-01' },
    { id: 'c', status: 'aguardando', value: 3000, startDate: '2026-12-01' },
  ];
  const mv = [
    { type: 'in', jobId: 'a', amount: 1500, date: '2026-12-03' },
    { type: 'out', amount: 200, date: '2026-12-04' },
    { type: 'in', jobId: 'a', amount: 500, date: '2026-11-20' },
  ];
  const dez = financeSummary(jobs, mv, '2026-12');
  assert.equal(dez.contracted, 5000);
  assert.equal(dez.received, 1500);
  assert.equal(dez.expenses, 200);
  assert.equal(dez.result, 1300);
  assert.equal(dez.receivable, 3000);
  assert.deepEqual(jobBalance(jobs[0], mv), { value: 5000, received: 2000, balance: 3000 });
});

test('relatório: taxa de conversão e serviços mais realizados', () => {
  const st = reportStats({
    clients: [{ id: 'x', name: 'Ana' }],
    quotes: [
      { status: 'aprovado', items: [{ name: 'Pintura interna', qty: 10, unitPrice: 20 }] },
      { status: 'recusado', items: [] },
      { status: 'enviado', items: [] },
      { status: 'rascunho', items: [] },
    ],
    jobs: [{ id: 'j', clientId: 'x', status: 'concluido', value: 200 }],
    movements: [],
  });
  assert.equal(st.sent, 3);
  assert.equal(st.conversion, 33.33);
  assert.equal(st.topServices[0].name, 'Pintura interna');
  assert.equal(st.topClients[0].name, 'Ana');
});

test('formatação em reais e conversão de números digitados', () => {
  assert.equal(money(1234.5), 'R$ 1.234,50');
  assert.equal(parseNum('2,8'), 2.8);
  assert.equal(parseNum('1.234,56'), 1234.56);
  assert.equal(parseNum('R$ 18,00'), 18);
  assert.ok(Number.isNaN(parseNum('')));
  assert.equal(toInput(2.8), '2,8');
});

test('WhatsApp e telefone', () => {
  assert.equal(waNumber('(12) 99665-3963'), '5512996653963');
  assert.equal(isPhone('(12) 99665-3963'), true);
  assert.equal(isPhone('123'), false);
  assert.equal(addDays('2026-12-02', 15), '2026-12-17');
});

test('mensagens: 15 modelos, nome preenchido e campos faltando entre colchetes', () => {
  assert.equal(TEMPLATES.length, 15);
  const t = TEMPLATES.find(x => x.key === 'envio');
  const out = fillTemplate(t.text, { cliente: 'Marta', empresa: 'BRUNO ALVES PINTURAS', slogan: 'Qualidade em cada detalhe.', numero: '0001', valor: 'R$ 10,00' });
  assert.match(out, /^Olá, Marta!/);
  assert.match(out, /BRUNO ALVES PINTURAS\nQualidade em cada detalhe\.$/);
  const missing = fillTemplate('Oi {cliente}', {});
  assert.equal(missing, 'Oi [nome do cliente]');
});

test('valor da medição = área total × valor por m²', () => {
  const rooms = [{ mode: 'manual', manualArea: 20, count: 1 }, { mode: 'manual', manualArea: 10.5, count: 2 }];
  assert.equal(measurementsValue(rooms, 50), 2050);
  assert.equal(measurementsValue(rooms, ''), 0);
  assert.equal(measurementsValue([], 50), 0);
});

test('etapas: concluídas, pago e quanto falta (com desconto proporcional)', () => {
  const q = { items: [{ unit: 'vb', qty: 1, unitPrice: 1000, doneAt: 1, paidAt: 1 }, { unit: 'dia', qty: 3, unitPrice: 200, doneAt: 1 }, { unit: 'un', qty: 2, unitPrice: 200 }], extras: [], discount: { type: 'percent', value: 10 } };
  const p = quoteProgress(q);
  assert.equal(p.total, 3); assert.equal(p.done, 2); assert.equal(p.paidCount, 1);
  assert.equal(p.final, 1800); assert.equal(p.paid, 900); assert.equal(p.remaining, 900);
});

test('faturamento: orçamento aprovado sem obra conta; com obra conta só a obra', () => {
  const quotes = [
    { id: 'a', status: 'aprovado', approvedAt: Date.parse('2026-12-05T12:00:00Z'), date: '2026-12-01', items: [{ unit: 'vb', qty: 1, unitPrice: 1000 }], extras: [] },
    { id: 'b', status: 'aprovado', approvedAt: Date.parse('2026-12-06T12:00:00Z'), date: '2026-12-01', items: [{ unit: 'vb', qty: 1, unitPrice: 500 }], extras: [] },
    { id: 'c', status: 'enviado', date: '2026-12-07', items: [{ unit: 'vb', qty: 1, unitPrice: 300 }], extras: [] },
    { id: 'd', status: 'rascunho', date: '2026-12-08', items: [{ unit: 'vb', qty: 1, unitPrice: 200 }], extras: [] },
  ];
  const jobs = [{ id: 'j', quoteId: 'b', status: 'aprovado', value: 500, startDate: '2026-12-10' }];
  const s = financeSummary(jobs, [], '2026-12', quotes);
  assert.equal(s.contracted, 1500);
  assert.equal(s.openQuotes, 500); assert.equal(s.openCount, 2);
  assert.equal(financeSummary(jobs, [], '2026-12').contracted, 500);
  // pagamento (etapa paga) do orçamento aprovado sem obra: entra em recebido e sai do "a receber"
  const mv = [{ type: 'in', quoteId: 'a', jobId: '', amount: 400, date: '2026-12-09' }];
  const s2 = financeSummary(jobs, mv, '2026-12', quotes);
  assert.equal(s2.received, 400);
  assert.equal(s2.contracted, 1500); // faturamento continua completo
  assert.equal(financeSummary([], mv, null, [quotes[0]]).receivable, 600);
  assert.equal(financeSummary([], [], '2026-12', [quotes[1]]).receivable, 500);
});
