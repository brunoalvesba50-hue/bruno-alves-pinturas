// Teste de estresse: muitos dados, nomes enormes, tela pequena (360 px).
// Mede o tempo de cada tela e procura conteúdo saindo da tela.
// Uso: com o servidor rodando, "node tests/stress.mjs [pasta-de-saida]".
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BASE = process.env.APP_URL || 'http://localhost:8080/';
const OUT = process.argv[2] || 'test-output/stress';
fs.mkdirSync(OUT, { recursive: true });

// ---------- dados ----------
let seed = 7;
const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
const pick = a => a[Math.floor(rnd() * a.length)];
const id = p => `${p}-${Math.floor(rnd() * 1e12).toString(36)}`;
const day = (m, d) => `2026-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const names = ['Ana', 'Bruno', 'Carla', 'Diego', 'Elaine', 'Fábio', 'Gabriela', 'Hugo', 'Isabela', 'João'];
const last = ['Souza', 'Oliveira', 'Pereira', 'Santos', 'Ribeiro', 'Almeida', 'Carvalho'];
const now = Date.now();
const clients = Array.from({ length: 300 }, (_, i) => ({
  id: id('c'), name: i % 25 === 0 ? 'Maria Aparecida de Fátima Conceição dos Santos Albuquerque Figueiredo Junqueira' : `${pick(names)} ${pick(last)} ${i}`,
  phone: `(12) 9${String(10000000 + i).slice(0, 4)}-${String(1000 + i).slice(-4)}`, whatsapp: '', address: i % 30 === 0 ? 'Estrada Municipal do Bairro dos Pintos, quilômetro 12, sítio Recanto das Águas Claras' : `Rua ${i}, ${i * 3}`,
  district: 'Centro', city: 'Sapucaí-Mirim', notes: '', registeredAt: day(1 + (i % 12), 1 + (i % 27)), createdAt: now - i * 1e6, updatedAt: now,
}));
const services = ['Pintura interna', 'Pintura externa', 'Texturas', 'Grafiato', 'Aplicação de selador'].map((n, i) => ({ id: id('s'), name: n, description: 'Descrição do serviço.', unit: 'm2', price: 15 + i * 3, active: true, order: i, createdAt: now, updatedAt: now }));
const statuses = ['rascunho', 'enviado', 'aprovado', 'recusado'];
const quotes = Array.from({ length: 400 }, (_, i) => {
  const items = Array.from({ length: i === 0 ? 30 : 1 + (i % 4) }, (_, k) => ({ id: id('i'), serviceId: services[k % 5].id, name: i === 0 && k === 0 ? 'Pintura interna completa de todos os ambientes com duas demãos e acabamento acetinado premium' : services[k % 5].name, description: 'Duas demãos.', unit: 'm2', qty: Math.round(rnd() * 8000) / 100 + 5, unitPrice: 15 + k }));
  return {
    id: id('q'), number: i + 1, status: statuses[i % 4], clientId: clients[i % 300].id, date: day(1 + (i % 12), 1 + (i % 27)),
    workAddress: { sameAsClient: true, address: clients[i % 300].address, district: 'Centro', city: 'Sapucaí-Mirim' },
    rooms: [{ id: id('r'), name: 'Sala', count: 1, mode: 'measure', surfaces: Array.from({ length: i === 0 ? 40 : 4 }, (_, k) => ({ id: id('w'), label: `Parede ${k + 1}`, length: 3 + (k % 3), height: 2.8, qty: 1 })), deductions: [{ id: id('d'), label: 'Porta', length: 0.8, height: 2.1, qty: 1 }], manualArea: '' }],
    items, extras: i % 5 === 0 ? [{ id: id('e'), name: 'Extra', value: 120 }] : [],
    discount: { type: 'percent', value: i % 3 ? '' : 5 }, entry: { type: 'percent', value: 30 }, installments: 1 + (i % 3), stagePayment: '',
    paymentMethods: ['Pix', 'Dinheiro'], startDate: day(1 + (i % 12), 5), duration: '8 dias úteis', validityDays: 15,
    included: 'Mão de obra.', preparation: 'Lixamento.', terms: 'Materiais pelo cliente.', notes: i === 0 ? 'Observação longa '.repeat(60) : '',
    createdAt: now - i * 1e6, updatedAt: now,
  };
});
const jstat = ['aprovado', 'agendado', 'andamento', 'concluido', 'aguardando_pagamento', 'recebido', 'cancelado'];
const jobs = Array.from({ length: 200 }, (_, i) => ({
  id: id('j'), clientId: clients[i % 300].id, quoteId: '', address: clients[i % 300].address, services: 'Pintura interna, Texturas',
  area: 80, value: 1500 + i * 37, startDate: day(1 + (i % 12), 3), endDate: day(1 + (i % 12), 20), status: jstat[i % 7], notes: '',
  checklist: ['Visita e medição', 'Conferência das superfícies', 'Definição das cores', 'Confirmação dos materiais', 'Proteção do ambiente', 'Preparação das superfícies', 'Execução da pintura', 'Acabamento', 'Limpeza', 'Entrega ao cliente'].map((label, k) => ({ label, done: k < i % 10, doneAt: null })),
  createdAt: now - i * 1e6, updatedAt: now,
}));
const movements = Array.from({ length: 1500 }, (_, i) => ({
  id: id('m'), type: i % 3 ? 'in' : 'out', category: i % 3 ? 'parcela' : 'deslocamento', amount: 50 + (i % 40) * 10,
  date: day(1 + (i % 12), 1 + (i % 27)), jobId: i % 3 ? jobs[i % 200].id : '', clientId: i % 3 ? jobs[i % 200].clientId : '', description: i % 50 === 0 ? 'Descrição muito comprida de um lançamento para testar se quebra a linha direitinho na tela' : '', method: 'Pix', createdAt: now - i * 1e5, updatedAt: now,
}));
const history = Array.from({ length: 2000 }, (_, i) => ({ id: id('h'), at: now - i * 6e5, entity: 'clients', entityId: '', action: 'edit', summary: `Alteração ${i}` }));
const photoData = fs.readFileSync(new URL('./fixtures/photo.b64', import.meta.url), 'utf8').trim();
const thumbData = fs.readFileSync(new URL('./fixtures/thumb.b64', import.meta.url), 'utf8').trim();
const photos = Array.from({ length: 60 }, (_, i) => ({ id: id('p'), jobId: jobs[0].id, clientId: jobs[0].clientId, stage: ['antes', 'durante', 'depois'][i % 3], serviceType: 'Pintura interna', blob: photoData, thumb: thumbData, selected: i % 7 === 0, caption: '', createdAt: now - i }));
const backup = {
  app: 'bruno-alves-pinturas', version: 1, exportedAt: new Date().toISOString(), clients, services, quotes, jobs, movements, history, photos,
  meta: [{ id: 'seeded', at: now }, { id: 'counter-quote', value: 400 }, { id: 'settings', companyName: 'BRUNO ALVES PINTURAS', ownerName: 'Bruno', slogan: 'Qualidade em cada detalhe.', cnpj: '58.020.805/0001-87', phone: '(12) 99665-3963', whatsapp: '(12) 99665-3963', region: 'Sapucaí-Mirim e região, Minas Gerais e cidades próximas', logo: null, pixKey: '', paymentMethods: ['Pix', 'Dinheiro'], validityDays: 15, includedDefault: '', preparationDefault: '', termsDefault: '', card: { max: 12, rates: [4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15] }, lastBackupAt: now }],
};
const backupPath = path.join(OUT, 'stress-backup.json');
fs.writeFileSync(backupPath, JSON.stringify(backup));
console.log(`Backup de teste: ${(fs.statSync(backupPath).size / 1048576).toFixed(1)} MB`);

// ---------- navegador ----------
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR', acceptDownloads: true });
const page = await ctx.newPage();
const errors = [];
page.on('pageerror', e => errors.push(e.message));
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });

await page.goto(BASE);
await page.waitForSelector('.hero');
await page.goto(BASE + '#/config?sec=backup');
await page.waitForSelector('#importFile', { state: 'attached' });
let t0 = Date.now();
await page.setInputFiles('#importFile', backupPath);
await page.waitForSelector('.modal');
await page.click('.modal [data-r="1"]');
await page.waitForSelector('.hero', { timeout: 60000 });
console.log(`Restaurar backup grande: ${Date.now() - t0} ms`);

const q0 = quotes[0].id, j0 = jobs[0].id, c0 = clients[0].id;
const routes = [
  ['/', 'inicio'], ['/clientes', 'clientes'], [`/clientes/${c0}`, 'cliente-nome-longo'], ['/clientes/novo', 'cliente-novo'],
  ['/orcamentos', 'orcamentos'], [`/orcamentos/${q0}`, 'orcamento-grande'],
  [`/orcamentos/${q0}/editar?etapa=0`, 'editor-1'], [`/orcamentos/${q0}/editar?etapa=1`, 'editor-2-medicao-40-paredes'], [`/orcamentos/${q0}/editar?etapa=2`, 'editor-3-30-servicos'], [`/orcamentos/${q0}/editar?etapa=3`, 'editor-4'], [`/orcamentos/${q0}/editar?etapa=4`, 'editor-5'],
  ['/obras', 'obras'], [`/obras/${j0}`, 'obra-60-fotos'], ['/financeiro?mes=todos', 'financeiro-1500'], ['/financeiro/novo?tipo=in', 'recebimento'],
  [`/mensagens?cliente=${c0}`, 'mensagens'], ['/portfolio', 'portfolio-60'], ['/relatorios', 'relatorios'], ['/config', 'config-historico-2000'],
  ['/mais', 'mais'], ['/servicos', 'servicos'], ['/cartao?valor=1234.56', 'cartao'],
];
const results = [];
for (const [route, name] of routes) {
  // parte de uma tela diferente, para a troca de tela sempre acontecer
  const from = route === '/mais' ? '/cartao' : '/mais';
  await page.evaluate(f => { location.hash = '#' + f; }, from);
  await page.waitForFunction(f => location.hash === '#' + f && document.querySelector('.view-root'), from);
  await page.waitForTimeout(150);
  const ms = await page.evaluate(async r => {
    const old = document.querySelector('.view-root');
    const t = performance.now();
    location.hash = '#' + r;
    await new Promise(res => { const check = () => { const v = document.querySelector('.view-root'); if (v && v !== old) res(); else requestAnimationFrame(check); }; check(); });
    await new Promise(res => requestAnimationFrame(() => requestAnimationFrame(res)));
    return Math.round(performance.now() - t);
  }, route);
  await page.waitForTimeout(350);
  const overflow = await page.evaluate(() => {
    const W = document.documentElement.clientWidth;
    const bad = [];
    if (document.documentElement.scrollWidth > W + 1) bad.push(`página ${document.documentElement.scrollWidth}px > ${W}px`);
    for (const el of document.querySelectorAll('.view-root *')) {
      const r = el.getBoundingClientRect();
      if (!r.width || el.closest('.tablewrap,.chips,.tape,.pdfwrap,.hero-decor')) continue; // decoração do topo é recortada de propósito
      if (r.right > W + 1 || r.left < -1) { bad.push(`${el.tagName.toLowerCase()}.${[...el.classList].join('.')} (${Math.round(r.left)}→${Math.round(r.right)})`); if (bad.length > 4) break; }
    }
    return bad;
  });
  await page.screenshot({ path: path.join(OUT, `${name}.png`) });
  results.push({ name, ms, overflow });
  console.log(`${overflow.length ? '✗' : '✓'} ${name.padEnd(34)} ${String(ms).padStart(5)} ms${overflow.length ? '  SAINDO DA TELA: ' + overflow.join('; ') : ''}`);
}

// PDF do orçamento com 30 serviços
await page.goto(BASE + `#/orcamentos/${q0}`);
t0 = Date.now();
await page.waitForSelector('[data-a="wa"]:not([disabled])', { timeout: 30000 });
console.log(`PDF com 30 serviços pronto em: ${Date.now() - t0} ms`);
const [d] = await Promise.all([page.waitForEvent('download'), page.click('[data-a="download"]')]);
await d.saveAs(path.join(OUT, 'orcamento-grande.pdf'));

// Backup grande
await page.goto(BASE + '#/config?sec=backup');
t0 = Date.now();
await page.click('#export');
await page.waitForSelector('.modal [data-r="download"]', { timeout: 60000 });
console.log(`Gerar backup grande: ${Date.now() - t0} ms`);

await browser.close();
const slow = results.filter(r => r.ms > 500);
const out = results.filter(r => r.overflow.length);
console.log(`\nTelas lentas (>500 ms): ${slow.length ? slow.map(r => r.name).join(', ') : 'nenhuma'}`);
console.log(`Telas com conteúdo saindo: ${out.length ? out.map(r => r.name).join(', ') : 'nenhuma'}`);
console.log(`Erros no console: ${errors.length ? '\n' + errors.join('\n') : 'nenhum'}`);
process.exit(slow.length || out.length || errors.length ? 1 : 0);
