// Teste de ponta a ponta no navegador (iPhone simulado).
// Uso: em um terminal "npm start"; em outro "node tests/e2e.mjs [pasta-de-saida]".
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium, devices } = require('playwright'); // usa o Playwright instalado no sistema
import fs from 'node:fs';
import path from 'node:path';

const BASE = process.env.APP_URL || 'http://localhost:8080/';
const OUT = process.argv[2] || 'test-output';
fs.mkdirSync(OUT, { recursive: true });

const errors = [];
const results = [];
const step = async (name, fn) => {
  try { await fn(); results.push(['ok', name]); console.log('✓', name); }
  catch (e) { results.push(['FALHOU', name, e.message]); console.log('✗', name, '\n   ', e.message.split('\n')[0]); throw e; }
};
const shot = async (page, name) => { await page.evaluate(() => document.getElementById('toasts').replaceChildren()); return page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false }); };

const browser = await chromium.launch();
const ctx = await browser.newContext({ ...devices['iPhone 13'], acceptDownloads: true, locale: 'pt-BR', serviceWorkers: 'allow' });
const page = await ctx.newPage();
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });

const go = async hash => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(250); };
const fill = (sel, v) => page.locator(sel).fill(String(v));
const toastText = async () => (await page.locator('.toast').last().textContent()) || '';
const download = async (trigger, name) => {
  const [d] = await Promise.all([page.waitForEvent('download'), trigger()]);
  const p = path.join(OUT, name);
  await d.saveAs(p);
  return p;
};

try {
  await step('Abre o app e mostra o painel com a marca', async () => {
    await page.goto(BASE);
    await page.waitForSelector('.hero .lockup');
    const brand = await page.getAttribute('.hero .lockup', 'aria-label');
    if (brand !== 'BRUNO ALVES PINTURAS') throw new Error('Marca não apareceu: ' + brand);
    if (await page.locator('#tabbar a').count() !== 5) throw new Error('Menu de baixo deveria ter 5 abas');
    await shot(page, '01-inicio-vazio');
  });

  await step('Serviços iniciais criados sem preço', async () => {
    await go('#/servicos');
    const n = await page.locator('.item').count();
    if (n !== 12) throw new Error(`Esperava 12 serviços, achei ${n}`);
    if (await page.locator('.pill.warn', { hasText: 'Sem preço' }).count() !== 12) throw new Error('Algum serviço veio com preço inventado');
  });

  await step('Define preço da pintura interna e do selador', async () => {
    for (const [name, price] of [['Pintura interna', '20'], ['Aplicação de selador', '5']]) {
      await go('#/servicos');
      await page.locator('.item', { hasText: name }).click();
      await page.waitForSelector('#f-price');
      await fill('#f-price', price);
      await page.click('button[type=submit]');
      await page.waitForSelector('.item');
    }
    if (!(await page.locator('.item', { hasText: 'Pintura interna' }).textContent()).includes('R$ 20,00')) throw new Error('Preço não salvou');
    await shot(page, '02-servicos');
  });

  await step('Configura taxas de teste da maquininha', async () => {
    await go('#/config?sec=cartao');
    const rates = ['4,2', '6', '6,8', '7,5', '8,2', '8,9', '9,6', '10,3', '11', '11,7', '12,4', '13,1'];
    for (let i = 0; i < 12; i++) await fill(`#f-rate${i}`, rates[i]);
    await page.click('#f button[type=submit]');
    await page.waitForTimeout(400);
    if (!(await toastText()).includes('salvas')) throw new Error('Configurações não salvaram');
  });

  await step('Valida cadastro de cliente (nome obrigatório)', async () => {
    await go('#/clientes/novo');
    await page.click('button[type=submit]');
    const err = await page.textContent('[data-err="name"]');
    if (!err.includes('nome')) throw new Error('Não validou o nome');
  });

  await step('Cadastra cliente (toque duplo em Salvar não duplica)', async () => {
    await fill('#f-name', 'Marta Souza Teste');
    await fill('#f-phone', '12988887777');
    await fill('#f-address', 'Rua das Flores, 120');
    await fill('#f-district', 'Centro');
    await fill('#f-city', 'Sapucaí-Mirim');
    await page.locator('button[type=submit]').dblclick();
    await page.waitForSelector('.detail-head h2');
    const n = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('bruno-alves-pinturas'); q.onsuccess = () => { const g = q.result.transaction('clients').objectStore('clients').count(); g.onsuccess = () => r(g.result); }; }));
    if (n !== 1) throw new Error('Toque duplo criou ' + n + ' clientes');
    if ((await page.textContent('.detail-head h2')) !== 'Marta Souza Teste') throw new Error('Cliente não abriu');
    await shot(page, '03-cliente');
  });

  await step('Busca cliente por telefone', async () => {
    await go('#/clientes');
    await fill('#q', '8888');
    await page.waitForTimeout(100);
    if (await page.locator('#list .item').count() !== 1) throw new Error('Busca por telefone falhou');
  });

  let quoteUrl = '';
  await step('Orçamento etapa 1: cliente e endereço', async () => {
    await page.locator('#list .item').first().click();
    await page.waitForSelector('.actions-row');
    await page.locator('.actions-row a', { hasText: 'Orçamento' }).click();
    await page.waitForSelector('#clientSel');
    const addr = await page.inputValue('[data-k="workAddress.address"]');
    if (addr !== 'Rua das Flores, 120') throw new Error('Endereço não veio do cadastro: ' + addr);
    await page.click('#next');
    await page.waitForSelector('text=Adicionar ambiente');
  });

  await step('Orçamento etapa 2: calculadora soma parede por parede', async () => {
    await page.click('[data-act="addRoom"][data-name="Quarto"]');
    const len = '.calc[data-room="0"] [data-calc="len"]', h = '.calc[data-room="0"] [data-calc="h"]';
    // 1ª parede: comprimento e altura, toca em Somar
    await fill(len, '4'); await fill(h, '2,8');
    if (!(await page.textContent('[data-out="calcprev"]')).includes('11,20 m²')) throw new Error('Prévia da conta não apareceu');
    await page.click('[data-act="calcAdd"]');
    // próximas: altura fica guardada, só digita o comprimento e aperta Enter
    for (const v of ['3', '4', '3']) {
      if ((await page.inputValue(h)) !== '2,8') throw new Error('Altura não ficou guardada');
      await page.locator(len).fill(v); await page.locator(len).press('Enter');
    }
    if (await page.locator('.tape .tline').count() !== 4) throw new Error('Não somou as 4 paredes');
    let tot = await page.textContent('[data-out="room-0"] b');
    if (!tot.includes('39,20')) throw new Error('Soma errada: ' + tot);
    await page.click('[data-act="addDed"][data-label="Porta"]');
    await fill(len, '1,2'); await fill(h, '1');
    await page.click('[data-act="calcSub"]');
    tot = await page.textContent('[data-out="room-0"] b');
    if (!tot.includes('36,32')) throw new Error('Desconto errado: ' + tot);
    // corrigir uma linha: toca nela, ajusta e soma de novo
    await page.locator('.tline .tbody').nth(1).click();
    if ((await page.inputValue(len)) !== '3') throw new Error('Correção não carregou a linha');
    await page.click('[data-act="calcAdd"]');
    tot = await page.textContent('[data-out="room-0"] b');
    if (!tot.includes('36,32')) throw new Error('Correção mudou o total: ' + tot);
    const labels = await page.locator('.tape .tl').allTextContents();
    if (labels.slice(0, 4).join(',') !== 'Parede 1,Parede 2,Parede 3,Parede 4') throw new Error('Correção bagunçou a ordem: ' + labels);
    if ((await page.textContent('#sumVal')) !== '36,32 m²') throw new Error('Barra não mostra o total medido');
    // valor por m²: mostra quanto fica a medição
    await fill('[data-k="m2Price"]', '50');
    const mv = await page.textContent('[data-out="mvalue"]');
    if (!mv.includes('1.816,00')) throw new Error('Valor por m² não calculou: ' + mv);
    if (!(await page.textContent('[data-out="rval-0"]')).includes('1.816,00')) throw new Error('Valor do ambiente errado');
    await page.locator('[data-out="mvalue"]').scrollIntoViewIfNeeded();
    await shot(page, '04-medicao');
    await page.click('#next');
    await page.waitForSelector('#addSvc');
  });

  await step('Orçamento etapa 3: serviços com metragem da medição', async () => {
    const opt = await page.locator('#addSvc option', { hasText: 'Pintura interna' }).getAttribute('value');
    await page.selectOption('#addSvc', opt);
    await page.waitForSelector('[data-out="item-0"]');
    const opt2 = await page.locator('#addSvc option', { hasText: 'Aplicação de selador' }).getAttribute('value');
    await page.selectOption('#addSvc', opt2);
    await page.waitForSelector('[data-out="item-1"]');
    const t0 = await page.textContent('[data-out="item-0"]');
    if (t0 !== 'R$ 726,40') throw new Error('Total pintura interna errado: ' + t0);
    await page.click('[data-act="addExtra"]');
    await fill('[data-extra="0"][data-f="name"]', 'Correção de trinca');
    await fill('[data-extra="0"][data-f="value"]', '150');
    await page.waitForTimeout(200);
    const sum = await page.textContent('#sumVal');
    if (sum !== 'R$ 1.058,00') throw new Error('Total errado: ' + sum);
    await shot(page, '05-servicos-orcamento');
    await page.click('#next');
    await page.waitForSelector('[data-k="discount.value"]');
  });

  await step('Orçamento etapa 4: desconto, entrada e parcelas (sem cartão)', async () => {
    await fill('[data-k="discount.value"]', '5');
    await fill('[data-k="entry.value"]', '30');
    await page.selectOption('[data-k="installments"]', '2');
    await page.waitForTimeout(200);
    const sum = await page.textContent('#sumVal');
    if (sum !== 'R$ 1.005,10') throw new Error('Valor final errado: ' + sum);
    if (await page.locator('[data-k="showCard"]').count()) throw new Error('Opção de cartão ainda aparece no orçamento');
    await shot(page, '06-pagamento');
    await page.click('#next');
    await page.waitForSelector('[data-k="duration"]');
  });

  await step('Orçamento etapa 5: condições e concluir', async () => {
    await fill('[data-k="startDate"]', '2026-12-10');
    await fill('[data-k="duration"]', '8 dias úteis');
    await fill('[data-k="notes"]', 'Cor das paredes: branco gelo. Teto: branco neve.');
    await page.click('#next');
    await page.waitForSelector('[data-a="download"]');
    quoteUrl = page.url();
    await shot(page, '07-orcamento-pronto');
  });

  await step('Enviar PDF no WhatsApp (computador: baixa o PDF e abre o WhatsApp com a mensagem)', async () => {
    await ctx.route('https://wa.me/**', r => r.fulfill({ status: 200, body: 'whatsapp' }));
    await page.waitForSelector('[data-a="wa"]:not([disabled])');
    if ((await page.textContent('[data-a="wa"]')).trim() !== 'Enviar PDF no WhatsApp') throw new Error('Botão não ficou pronto');
    const [d, popup] = await Promise.all([page.waitForEvent('download'), ctx.waitForEvent('page'), page.click('[data-a="wa"]')]);
    const p = path.join(OUT, 'orcamento-whatsapp.pdf'); await d.saveAs(p);
    if (fs.readFileSync(p).subarray(0, 5).toString() !== '%PDF-') throw new Error('Não baixou o PDF');
    const u = decodeURIComponent(popup.url());
    if (!u.startsWith('https://wa.me/5512988887777?text=Olá, Marta!') || !u.includes('orçamento de pintura (nº 0001)')) throw new Error('Mensagem do WhatsApp errada: ' + u.slice(0, 120));
    await popup.close();
    await page.waitForSelector('.modal');
    await page.click('.modal [data-r="1"]');
    await page.waitForSelector('.pill.info');
  });

  await step('Ver PDF dentro do app', async () => {
    await page.waitForSelector('[data-a="view"]:not([disabled])');
    await page.click('[data-a="view"]');
    await page.waitForSelector('.pdfwrap iframe');
    await page.click('.viewer-close');
  });

  await step('Gera e baixa o PDF do orçamento', async () => {
    const p = await download(() => page.click('[data-a="download"]'), 'orcamento.pdf');
    const head = fs.readFileSync(p).subarray(0, 5).toString();
    if (head !== '%PDF-') throw new Error('Arquivo não é PDF');
    const size = fs.statSync(p).size;
    if (size < 20000) throw new Error('PDF pequeno demais: ' + size);
  });

  await step('Simulador do cartão só para o Bruno (fora do PDF)', async () => {
    await page.locator('a', { hasText: 'Simular no cartão' }).click();
    await page.waitForSelector('#out table');
    const rows = await page.locator('#out tbody tr').count();
    if (rows !== 12) throw new Error('Simulador não mostra 12 opções: ' + rows);
    if (!(await page.inputValue('#v')).startsWith('1005,1')) throw new Error('Valor não veio do orçamento');
    await shot(page, '06b-simulador-cartao');
    await page.goBack();
    await page.waitForSelector('[data-status="aprovado"]');
  });

  await step('Marca como aprovado e cria a obra', async () => {
    await page.locator('[data-status="aprovado"]').dblclick();
    await page.waitForSelector('[data-a="job"]');
    await page.locator('[data-a="job"]').dblclick();
    await page.waitForSelector('#checklist');
    await page.waitForTimeout(300);
    const nj = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('bruno-alves-pinturas'); q.onsuccess = () => { const g = q.result.transaction('jobs').objectStore('jobs').count(); g.onsuccess = () => r(g.result); }; }));
    if (nj !== 1) throw new Error('Toque duplo criou ' + nj + ' obras');
    if (!(await page.textContent('.view-root')).includes('R$ 1.005,10')) throw new Error('Valor da obra errado');
  });

  await step('Marca etapas do checklist', async () => {
    await page.click('[data-ck="0"]');
    await page.click('[data-ck="1"]');
    await page.waitForTimeout(200);
    if ((await page.textContent('#ckCount')) !== '2 de 10') throw new Error('Checklist não marcou');
  });

  await step('Adiciona foto de antes', async () => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP4z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64');
    await page.setInputFiles('input[data-stage="antes"]', { name: 'antes.png', mimeType: 'image/png', buffer: png });
    await page.waitForSelector('[data-photo]', { timeout: 5000 });
    await shot(page, '08-obra');
  });

  await step('Registra entrada e confere saldo', async () => {
    await page.locator('a', { hasText: 'Registrar pagamento' }).click();
    await page.waitForSelector('#f-amount');
    await fill('#f-amount', '301,53');
    await page.click('button[type=submit]');
    await page.waitForSelector('#checklist');
    const txt = await page.textContent('.card-gold');
    if (!txt.includes('R$ 301,53') || !txt.includes('R$ 703,57')) throw new Error('Saldo errado: ' + txt);
  });

  await step('Pagamento parcial vai para Recebidos com obra e orçamento de origem', async () => {
    // segundo pagamento com data de outro mês (como quando o cliente pagou antes)
    await go('#/financeiro?ver=receber&mes=todos');
    await page.waitForSelector('.item.recv');
    if (!(await page.textContent('.item.recv')).includes('Orçamento nº 0001')) throw new Error('Contas a receber sem a origem');
    await page.locator('.item.recv a.btn', { hasText: 'Pagamento' }).click();
    await page.waitForSelector('#f-amount');
    if (!(await page.textContent('#balInfo')).includes('Orçamento nº 0001')) throw new Error('Formulário sem a origem');
    await fill('#f-amount', '100');
    await fill('#f-date', '2026-11-20');
    await page.click('button[type=submit]');
    await page.waitForSelector('#checklist');
    await go('#/financeiro?ver=entradas&mes=2026-12');
    await page.waitForSelector('#topTitle:has-text("Recebidos")');
    const dez = await page.textContent('.view-root');
    if (!dez.includes('R$ 301,53') || !dez.includes('Orçamento nº 0001') || !dez.includes('Marta Souza Teste')) throw new Error('Recebidos sem o pagamento ou sem a origem');
    if (!dez.includes('há 1 em outros meses') && (await page.locator('.list .item').count()) !== 1) throw new Error('Contagem do mês errada');
    await page.locator('.chips .chip', { hasText: 'Todo o período' }).click();
    await page.waitForTimeout(250);
    if (await page.locator('.list .item').count() !== 2) throw new Error('Todo o período deveria mostrar os 2 pagamentos');
    await shot(page, '09b-recebidos');
    // apaga o pagamento extra para os números seguintes do teste
    await page.locator('.list .item', { hasText: '100,00' }).click();
    await page.waitForSelector('#del');
    await page.click('#del');
    await page.click('.modal [data-r="1"]');
    await page.waitForSelector('.fin-hero');
  });

  await step('Lança despesa', async () => {
    await go('#/financeiro/novo?tipo=out');
    await fill('#f-amount', '80');
    await page.selectOption('#f-category', 'deslocamento');
    await page.click('button[type=submit]');
    await page.waitForSelector('.fin-hero');
  });

  await step('Financeiro separa faturamento, recebido, a receber e despesas', async () => {
    await go('#/financeiro?mes=2026-12');
    if (!(await page.textContent('.fin-hero')).includes('R$ 1.005,10')) throw new Error('Faturamento errado');
    const t = await page.textContent('.fgrid4');
    for (const v of ['R$ 301,53', 'R$ 703,57', 'R$ 80,00', 'R$ 221,53']) if (!t.includes(v)) throw new Error(`Faltou ${v} em: ${t}`);
    await shot(page, '09-financeiro');
    await page.locator('.navlist a', { hasText: 'Contas a receber' }).click();
    await page.waitForSelector('#topTitle:has-text("Contas a receber")');
    if (!(await page.textContent('.view-root')).includes('R$ 703,57')) throw new Error('Contas a receber errada');
    await page.click('#backBtn');
    await page.waitForSelector('.fin-hero');
  });

  await step('Etapa marcada como paga no orçamento vai para Recebidos e sai do "a receber"', async () => {
    await page.goto(quoteUrl);
    await page.waitForSelector('[data-a="stage"][data-f="paid"]');
    await page.locator('[data-a="stage"][data-f="paid"]').first().dblclick();
    await page.waitForTimeout(600);
    const n = await page.evaluate(() => new Promise(r => { const q = indexedDB.open('bruno-alves-pinturas'); q.onsuccess = () => { const g = q.result.transaction('movements').objectStore('movements').getAll(); g.onsuccess = () => r(g.result.filter(m => (m.description || '').startsWith('Etapa:')).length); }; }));
    if (n !== 1) throw new Error('Etapa paga deveria criar 1 lançamento, criou ' + n);
    await go('#/financeiro?ver=entradas&mes=todos');
    await page.waitForSelector('#topTitle:has-text("Recebidos")');
    const rec = await page.textContent('.view-root');
    if (!rec.includes('Etapa: Pintura interna') || !rec.includes('Orçamento nº 0001')) throw new Error('Etapa paga não apareceu em Recebidos com a origem');
    await go('#/financeiro?ver=receber&mes=todos');
    await page.waitForSelector('.view-root');
    const ar = await page.textContent('.view-root');
    if (ar.includes('R$ 703,57') || !ar.includes('Falta receber')) throw new Error('A receber não diminuiu: ' + ar.slice(0, 200));
    if (ar.includes('recebido R$')) throw new Error('Contas a receber ainda mistura o recebido');
    await go('#/');
    if (!(await page.textContent('.fat')).includes('A receber')) throw new Error('Início deveria mostrar o total a receber');
    await page.click('.fat');
    await page.waitForSelector('.fin-hero');
    // desmarca: o lançamento sai de Recebidos e o valor volta para "a receber"
    await page.goto(quoteUrl);
    await page.waitForSelector('[data-a="stage"][data-f="paid"]');
    await page.locator('[data-a="stage"][data-f="paid"]').first().click();
    await page.waitForSelector('.modal');
    await page.click('.modal [data-r="1"]');
    await page.waitForTimeout(400);
    await go('#/financeiro?ver=receber&mes=todos');
    if (!(await page.textContent('.view-root')).includes('R$ 703,57')) throw new Error('Desmarcar não devolveu o valor para a receber');
  });

  await step('Mensagem pronta com nome do cliente, copiar e abrir WhatsApp', async () => {
    await page.goto(quoteUrl);
    await page.waitForSelector('a', { hasText: 'Mensagem' });
    await page.locator('a.btn', { hasText: 'Mensagem' }).click();
    await page.waitForSelector('#txt');
    const txt = await page.inputValue('#txt');
    if (!txt.startsWith('Olá, Marta!') || !txt.includes('R$ 1.005,10')) throw new Error('Mensagem sem dados: ' + txt.slice(0, 80));
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.click('#copy');
    await page.waitForTimeout(200);
    if (!(await toastText()).includes('copiado')) throw new Error('Copiar falhou');
    await page.waitForSelector('#wapdf:not([disabled])');
    if (!(await page.textContent('#wapdf')).includes('nº 0001')) throw new Error('Botão de PDF na mensagem não apareceu');
    const [popup] = await Promise.all([ctx.waitForEvent('page'), page.click('#wa')]);
    const u = popup.url();
    if (!u.startsWith('https://wa.me/5512988887777?text=Ol')) throw new Error('Link do WhatsApp errado: ' + u);
    await popup.close();
    await shot(page, '10-mensagens');
  });

  await step('Mensagens prontas em cartões (copiar e WhatsApp)', async () => {
    await go('#/mensagens');
    await page.waitForSelector('.msgcard');
    if (await page.locator('.msgcard').count() !== 15) throw new Error('Deveriam ser 15 modelos');
    await page.locator('#cats .chip', { hasText: 'Orçamento' }).click();
    if (await page.locator('.msgcard').count() !== 3) throw new Error('Filtro por tipo falhou');
    await page.selectOption('#cli', { label: 'Marta Souza Teste' });
    if (!(await page.textContent('.msgcard')).includes('Marta')) throw new Error('Cartão sem o nome do cliente');
    await page.locator('.msgcard [data-copy]').first().click();
    await page.waitForTimeout(150);
    if (!(await toastText()).includes('copiado')) throw new Error('Copiar do cartão falhou');
    await shot(page, '10b-mensagens-cartoes');
  });

  await step('Painel mostra os números atualizados', async () => {
    await go('#/');
    const t = await page.textContent('.kgrid');
    if (!t.includes('Clientes1')) throw new Error('Contagem de clientes errada: ' + t);
    if (!t.includes('Faturamento do mêsR$ 1.005,10')) throw new Error('Faturamento do mês errado: ' + t);
    console.log('    a receber no cartão grande:', (await page.textContent('.fat')).trim().replace(/\s+/g, ' '));
    await shot(page, '11-inicio-com-dados');
    await page.click('#bell');
    await page.waitForSelector('.sheet .sheet-item');
    await page.click('.sheet [data-close]');
  });

  await step('Orçamento por etapas (unidade e diária), aprovado sem obra, entra no faturamento', async () => {
    await go('#/clientes');
    await page.locator('#list .item').first().click();
    await page.waitForSelector('.actions-row');
    await page.locator('.actions-row a', { hasText: 'Orçamento' }).click();
    await page.waitForSelector('#clientSel');
    await page.click('#next'); await page.waitForSelector('text=Adicionar ambiente');
    await page.click('#next'); await page.waitForSelector('#addSvc');
    const stage = async (i, name, unit, qty, price) => {
      await page.click('[data-act="addStage"]');
      await fill(`[data-item="${i}"][data-f="name"]`, name);
      await page.selectOption(`[data-item="${i}"][data-f="unit"]`, unit);
      await page.waitForSelector(`[data-item="${i}"][data-f="qty"]`);
      await fill(`[data-item="${i}"][data-f="qty"]`, qty);
      await fill(`[data-item="${i}"][data-f="unitPrice"]`, price);
    };
    await stage(0, 'Pintura do banco', 'un', '2', '150');
    await stage(1, 'Diárias de acabamento', 'dia', '3', '200');
    await page.waitForTimeout(200);
    if ((await page.textContent('#sumVal')) !== 'R$ 900,00') throw new Error('Total por etapas errado: ' + await page.textContent('#sumVal'));
    await shot(page, '11a-etapas-orcamento');
    await page.click('#next'); await page.waitForSelector('[data-k="discount.value"]');
    await page.click('#next'); await page.waitForSelector('[data-k="duration"]');
    await page.click('#next'); await page.waitForSelector('[data-a="download"]');
    await page.click('[data-status="aprovado"]'); await page.waitForTimeout(400);
    await page.click('[data-a="stage"][data-f="done"][data-kind="i"][data-idx="0"]'); await page.waitForTimeout(400);
    await page.click('[data-a="stage"][data-f="paid"][data-kind="i"][data-idx="0"]'); await page.waitForTimeout(400);
    const card = await page.textContent('.view-root');
    if (!card.includes('1 de 2 concluída(s)') || !card.includes('Falta R$ 600,00')) throw new Error('Andamento das etapas errado');
    await page.locator('text=Etapas do serviço').scrollIntoViewIfNeeded();
    await shot(page, '11b-etapas-andamento');
    await go('#/');
    const fat = await page.textContent('.kgrid');
    if (!fat.includes('Faturamento do mêsR$ 1.905,10')) throw new Error('Faturamento não somou o orçamento aprovado: ' + fat);
    // cartão grande: total a receber = obra (saldo) + orçamento aprovado (falta R$ 600)
    const big = (await page.textContent('.fat')).replace(/\s+/g, ' ');
    if (!big.includes('A receber')) throw new Error('Cartão grande não mostra A receber: ' + big);
    console.log('    cartão grande:', big.trim());
    await page.click('.fat'); await page.waitForSelector('.ftile');
    if (!(await page.evaluate(() => location.hash)).startsWith('#/financeiro')) throw new Error('Cartão não abriu o financeiro');
    await go('#/');
    await page.locator('.fat').scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollBy(0, 220));
    await shot(page, '11c-faturamento');
  });

  await step('Relatório em PDF', async () => {
    await go('#/relatorios');
    await page.click('#pdf');
    await page.waitForSelector('.modal [data-r="download"]');
    const p = await download(() => page.click('.modal [data-r="download"]'), 'relatorio.pdf');
    if (fs.readFileSync(p).subarray(0, 5).toString() !== '%PDF-') throw new Error('Relatório não é PDF');
  });

  await step('Portfólio mostra a foto', async () => {
    await go('#/portfolio');
    if (await page.locator('[data-photo]').count() !== 1) throw new Error('Foto não aparece no portfólio');
    await page.locator('#fmode .chip', { hasText: 'Antes e Depois' }).click();
    if (!(await page.textContent('#grid')).includes('Nenhum antes e depois')) throw new Error('Antes e depois sem par deveria avisar');
  });

  let backupPath = '';
  await step('Faz backup completo', async () => {
    await go('#/config?sec=backup');
    await page.click('#export');
    await page.waitForSelector('.modal [data-r="download"]');
    backupPath = await download(() => page.click('.modal [data-r="download"]'), 'backup.json');
    const data = JSON.parse(fs.readFileSync(backupPath, 'utf8'));
    if (data.clients.length !== 1 || data.quotes.length !== 2 || data.photos.length !== 1 || !data.photos[0].blob.startsWith('data:image')) throw new Error('Backup incompleto');
  });

  await step('Dados continuam depois de recarregar a página', async () => {
    await page.reload();
    await go('#/clientes');
    if (await page.locator('#list .item').count() !== 1) throw new Error('Dados sumiram após recarregar');
  });

  await step('Proteção contra sair sem salvar', async () => {
    await go('#/clientes/novo');
    await fill('#f-name', 'Rascunho');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.modal');
    await page.click('.modal [data-r="0"]');
    await page.waitForTimeout(200);
    if (!page.url().includes('#/clientes/novo')) throw new Error('Saiu sem perguntar');
    if ((await page.inputValue('#f-name')) !== 'Rascunho') throw new Error('Perdeu o texto digitado');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForSelector('.modal');
    await page.click('.modal [data-r="1"]');
    await page.waitForSelector('.hero');
  });

  await step('Excluir pede confirmação e cliente com obra fica protegido', async () => {
    await go('#/clientes');
    await page.locator('#list .item').first().click();
    await page.waitForSelector('.detail-head');
    await page.click('[aria-label="Editar cliente"]');
    await page.click('#del');
    await page.waitForSelector('.modal');
    if (!(await page.textContent('.modal')).includes('Não é possível excluir')) throw new Error('Permitiu excluir cliente com histórico');
    await page.click('.modal [data-r="1"]');
  });

  await step('Restaura o backup', async () => {
    await go('#/config?sec=backup');
    await page.setInputFiles('#importFile', backupPath);
    await page.waitForSelector('.modal');
    await page.click('.modal [data-r="1"]');
    await page.waitForSelector('.hero');
    await go('#/obras');
    if (await page.locator('#list .item').count() !== 1) throw new Error('Obra não voltou do backup');
  });

  await step('Funciona sem internet', async () => {
    await page.goto(BASE);
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForTimeout(500);
    await ctx.setOffline(true);
    await page.reload();
    await page.waitForSelector('.hero .lockup', { timeout: 5000 });
    await go('#/orcamentos');
    if (await page.locator('#list .item').count() !== 2) throw new Error('Sem dados offline');
    if (await page.locator('#offline').isHidden()) throw new Error('Aviso de offline não apareceu');
    await go(new URL(quoteUrl).hash);
    const p = await download(() => page.click('[data-a="download"]'), 'orcamento-offline.pdf');
    if (fs.readFileSync(p).subarray(0, 5).toString() !== '%PDF-') throw new Error('PDF offline falhou');
    await shot(page, '12-offline');
    await ctx.setOffline(false);
  });
} catch {
  // detalhes já impressos
}

await browser.close();
const relevant = errors.filter(e => !e.includes('net::ERR_INTERNET_DISCONNECTED') && !e.includes('Failed to load resource'));
console.log(`\n${results.filter(r => r[0] === 'ok').length}/${results.length} etapas ok`);
if (relevant.length) console.log('Erros no console:\n' + relevant.join('\n'));
process.exit(results.some(r => r[0] !== 'ok') || relevant.length ? 1 : 0);
