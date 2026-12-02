import { getSettings, loadAll, recentHistory } from '../store.js';
import { financeSummary, lastMonths, monthlySeries, jobBalance, CONTRACTED, FINISHED, quoteTotals } from '../calc.js';
import { money, esc, relTime, monthLabel, monthKey, today, addDays, dateBR } from '../format.js';
import { icon, linkSheet } from '../ui.js';
import { lockupSVG, heroDecor, brandParts } from '../brand.js';

const ENTITY_ICON = { clients: 'user', quotes: 'doc', jobs: 'roller', movements: 'cash', services: 'ruler', photos: 'image', config: 'gear' };

/** Variação percentual de um mês para o outro (null quando não dá para comparar). */
const change = (cur, prev) => (prev > 0 ? Math.round((cur - prev) / prev * 100) : null);
const trend = v => (v === null ? '' : `<em class="trend ${v < 0 ? 'down' : ''}">${v >= 0 ? '+' : ''}${v}%</em>`);

/** Avisos importantes (sino do topo). */
export function buildAlerts({ s, clients, services, quotes, jobs, movements }) {
  const out = [];
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  const hasData = clients.length + quotes.length + jobs.length > 0;
  const days = s.lastBackupAt ? Math.floor((Date.now() - s.lastBackupAt) / 86400000) : null;
  if (hasData && (days === null || days >= 7)) out.push({ icon: 'shield', label: days === null ? 'Faça seu primeiro backup' : `Último backup há ${days} dias`, sub: 'Guarde uma cópia dos dados', href: '#/config?sec=backup', tone: 'warn' });
  const noPrice = services.filter(x => x.active !== false && !(Number(x.price) > 0)).length;
  if (noPrice) out.push({ icon: 'ruler', label: `${noPrice} ${noPrice === 1 ? 'serviço sem preço' : 'serviços sem preço'}`, sub: 'Defina o valor por m²', href: '#/servicos' });
  const t = today();
  for (const q of quotes.filter(q => q.status === 'enviado')) {
    const until = addDays(q.date, q.validityDays || 0);
    const name = byId[q.clientId]?.name || 'Cliente';
    if (until < t) out.push({ icon: 'calendar', label: `Orçamento de ${name} venceu`, sub: `Validade era ${dateBR(until)}`, href: `#/orcamentos/${q.id}` });
    else if (q.sentAt && Date.now() - q.sentAt > 3 * 86400000) out.push({ icon: 'chat', label: `${name} ainda não respondeu`, sub: `Orçamento de ${money(quoteTotals(q).final)}`, href: `#/mensagens?cliente=${q.clientId}&orcamento=${q.id}&modelo=acompanhamento` });
  }
  for (const j of jobs) {
    const name = byId[j.clientId]?.name || 'Cliente';
    if (['concluido', 'aguardando_pagamento'].includes(j.status)) {
      const b = jobBalance(j, movements);
      if (b.balance > 0) out.push({ icon: 'coins', label: `Falta receber ${money(b.balance)}`, sub: name, href: `#/obras/${j.id}` });
    }
    if (j.status === 'agendado' && j.startDate && (j.startDate === t || j.startDate === addDays(t, 1))) out.push({ icon: 'roller', label: `Obra começa ${j.startDate === t ? 'hoje' : 'amanhã'}`, sub: name, href: `#/obras/${j.id}` });
  }
  return out;
}

function areaChart(values) {
  const max = Math.max(1, ...values);
  const W = 200, H = 60;
  const pts = values.map((v, i) => [i / (values.length - 1) * W, H - 6 - v / max * (H - 14)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
  return `<svg class="fat-chart" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="fatg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e9c46a" stop-opacity=".55"/><stop offset="1" stop-color="#e9c46a" stop-opacity="0"/></linearGradient></defs>
    <path d="${line} L${W} ${H} L0 ${H} Z" fill="url(#fatg)"/><path d="${line}" fill="none" stroke="#f0d08a" stroke-width="2" vector-effect="non-scaling-stroke"/></svg>`;
}

export async function view() {
  const [s, data, hist] = await Promise.all([getSettings(), loadAll(), recentHistory(6)]);
  const { clients, quotes, jobs, movements } = data;
  const all = financeSummary(jobs, movements, null, quotes);
  const series = monthlySeries(jobs, movements, lastMonths(6), quotes);
  const cur = series[series.length - 1], prev = series[series.length - 2];
  const mk = monthKey(today());
  const pk = series[series.length - 2].key;
  const inMonth = (iso, k) => (iso || '').startsWith(k);
  const tsMonth = ts => (ts ? monthKey(new Date(ts).toISOString().slice(0, 10)) : '');
  const sent = quotes.filter(q => q.status !== 'rascunho');
  const approved = quotes.filter(q => q.status === 'aprovado');
  const alerts = buildAlerts({ s, ...data });

  const h = new Date().getHours();
  const hello = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  const { name, sub } = brandParts(s.companyName);

  const kpis = [
    ['users', 'Clientes', clients.length, trend(change(clients.filter(c => tsMonth(c.createdAt) === mk).length, clients.filter(c => tsMonth(c.createdAt) === pk).length)), '#/clientes'],
    ['doc', 'Orçamentos', quotes.length, trend(change(quotes.filter(q => inMonth(q.date, mk)).length, quotes.filter(q => inMonth(q.date, pk)).length)), '#/orcamentos'],
    ['checkc', 'Aprovados', approved.length, sent.length ? `<em class="trend gold">${Math.round(approved.length / sent.length * 100)}%</em>` : '', '#/orcamentos?s=aprovado'],
    ['roller', 'Obras ativas', jobs.filter(j => ['aprovado', 'agendado', 'andamento'].includes(j.status)).length, '', '#/obras?g=ativas'],
    ['checkc ok', 'Concluídas', jobs.filter(j => FINISHED.has(j.status)).length, '', '#/obras?g=concluidas'],
    ['coins', 'A receber', money(all.receivable), '', '#/financeiro?ver=receber'],
  ];
  const quick = [
    ['#/clientes/novo', 'userplus', 'Novo Cliente'],
    ['#/orcamentos/novo', 'doc', 'Novo Orçamento'],
    ['#/obras/nova', 'roller', 'Nova Obra'],
    ['#/financeiro', 'coins', 'Financeiro'],
    ['#/mensagens', 'wa', 'Mensagens'],
    ['#/servicos', 'layers', 'Serviços'],
    ['#/portfolio', 'image', 'Portfólio'],
    ['#/relatorios', 'chart', 'Relatórios'],
  ];
  const fatChange = change(cur.contracted, prev.contracted);

  const html = `
  <section class="hero">
    ${heroDecor()}
    <div class="hero-top">
      <a class="iconbtn" href="#/mais" aria-label="Menu">${icon('menu')}</a>
      <button class="iconbtn bell" id="bell" aria-label="Avisos${alerts.length ? ` (${alerts.length})` : ''}">${icon('bell')}${alerts.length ? `<i class="badge">${alerts.length > 9 ? '9+' : alerts.length}</i>` : ''}</button>
    </div>
    <div class="hero-brand">${lockupSVG({ name, sub })}<div class="slogan">${esc(s.slogan)}</div></div>
  </section>
  <div class="page">
    <div class="greet"><h2>Olá, ${esc(s.ownerName || 'Bruno')}!</h2><p>${hello}! Veja o resumo do seu negócio hoje.</p></div>

    <div class="kgrid">${kpis.map(([ic, l, v, extra, href]) => `<a class="kcard" href="${href}"><span class="kic ${ic.includes('ok') ? 'ok' : ''}">${icon(ic.split(' ')[0])}</span><span class="kt"><span>${l}</span><b class="${typeof v === 'string' ? 'money' : ''}">${v}</b></span>${extra}</a>`).join('')}</div>

    <a class="fat" href="#/financeiro">
      ${areaChart(series.map(m => m.contracted))}
      <span class="fat-ic">${icon('chart')}</span>
      <span class="fat-t"><span>Faturamento do Mês</span><b>${money(cur.contracted)}</b></span>
      ${fatChange === null ? '' : `<em class="trend ${fatChange < 0 ? 'down' : ''}">${icon('trend')}${fatChange >= 0 ? '+' : ''}${fatChange}%</em>`}
    </a>
    <p class="muted small" style="margin:-4px 0 0">Orçamentos aprovados e obras de ${monthLabel(cur.key, true)}. Recebido no mês: ${money(cur.received)}.</p>
    ${cur.openCount ? `<a class="card flat" href="#/orcamentos" style="display:flex;justify-content:space-between;align-items:center;gap:8px;text-decoration:none;color:inherit"><span><b>Em orçamentos</b><br><span class="muted small">${cur.openCount} aguardando aprovação · marque "Aprovado" para entrar no faturamento</span></span><b class="num">${money(cur.openQuotes)}</b></a>` : ''}

    <div class="sec-title"><h2>Acessos Rápidos</h2></div>
    <div class="quick">${quick.map(([href, ic, l]) => `<a href="${href}">${icon(ic)}<span>${l}</span></a>`).join('')}</div>

    <div class="sec-title"><h2>Atividades recentes</h2>${hist.length ? '<a href="#/config?sec=historico">Ver tudo</a>' : ''}</div>
    ${hist.length ? `<div class="card feed">${hist.map(e => `<div class="row"><span style="display:flex;align-items:center;gap:10px">${icon(ENTITY_ICON[e.entity] || 'history', 'goldtxt')}<span>${esc(e.summary)}</span></span><span class="muted small nowrap">${relTime(e.at)}</span></div>`).join('')}</div>`
      : `<div class="card"><div class="empty" style="padding:16px">${icon('user')}<h3>Comece pelo primeiro cliente</h3><p>Cadastre um cliente, meça a obra e monte o orçamento em PDF.</p><a class="btn primary" href="#/clientes/novo">${icon('plus')} Novo cliente</a></div></div>`}
  </div>`;

  return {
    title: '', hideTop: true, tab: 'inicio', html,
    mount(root) {
      root.querySelector('#bell').addEventListener('click', () => {
        linkSheet('Avisos', alerts.length ? alerts : [{ icon: 'checkc', label: 'Tudo em dia', sub: 'Nenhum aviso no momento.' }]);
      });
    },
  };
}
