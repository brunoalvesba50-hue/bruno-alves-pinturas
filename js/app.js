// Inicialização, rotas e navegação.
import { init } from './store.js';
import { requestPersistence } from './db.js';
import { toast, confirmDialog } from './ui.js';
import { esc } from './format.js';
import * as dashboard from './views/dashboard.js';
import * as clients from './views/clients.js';
import * as services from './views/services.js';
import * as quotes from './views/quotes.js';
import * as jobs from './views/jobs.js';
import * as finance from './views/finance.js';
import * as messages from './views/messages.js';
import * as portfolio from './views/portfolio.js';
import * as reports from './views/reports.js';
import * as settings from './views/settings.js';
import * as more from './views/more.js';
import * as cardsim from './views/cardsim.js';

const routes = [
  ['/', dashboard.view],
  ['/clientes', clients.listView],
  ['/clientes/novo', clients.formView],
  ['/clientes/:id', clients.detailView],
  ['/clientes/:id/editar', clients.formView],
  ['/servicos', services.listView],
  ['/servicos/novo', services.formView],
  ['/servicos/:id', services.formView],
  ['/orcamentos', quotes.listView],
  ['/orcamentos/novo', quotes.editorView],
  ['/orcamentos/:id', quotes.detailView],
  ['/orcamentos/:id/editar', quotes.editorView],
  ['/obras', jobs.listView],
  ['/obras/nova', jobs.formView],
  ['/obras/:id', jobs.detailView],
  ['/obras/:id/editar', jobs.formView],
  ['/financeiro', finance.view],
  ['/financeiro/novo', finance.formView],
  ['/financeiro/:id', finance.formView],
  ['/mensagens', messages.view],
  ['/portfolio', portfolio.view],
  ['/relatorios', reports.view],
  ['/config', settings.view],
  ['/mais', more.view],
  ['/cartao', cardsim.view],
];

const compiled = routes.map(([path, handler]) => {
  const keys = [];
  const re = new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '/?$');
  return { re, keys, handler };
});

function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/';
  const [path, qs] = raw.split('?');
  return { path: path || '/', query: Object.fromEntries(new URLSearchParams(qs || '')) };
}

// ---------- proteção contra perda de dados ----------
let dirty = false;
let lastHash = location.hash || '#/';
let ignoreNext = false;
export function setDirty(v) { dirty = !!v; }

window.addEventListener('beforeunload', e => {
  if (dirty) { e.preventDefault(); e.returnValue = ''; }
});

export function go(hash, { replace = false } = {}) {
  const h = hash.startsWith('#') ? hash : '#' + hash;
  if (replace) { history.replaceState(null, '', h); render(); }
  else if (location.hash === h) render();
  else location.hash = h;
}

let cleanup = null;
let renderSeq = 0;

async function render() {
  const seq = ++renderSeq;
  const { path, query } = parseHash();
  let match = null, params = {};
  for (const r of compiled) {
    const m = r.re.exec(path);
    if (m) { match = r; r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); }); break; }
  }
  const viewEl = document.getElementById('view');
  if (cleanup) { try { cleanup(); } catch { /* ignore */ } cleanup = null; }
  dirty = false;

  if (!match) {
    viewEl.innerHTML = `<div class="page"><div class="empty"><h3>Página não encontrada</h3><a class="btn primary" href="#/">Voltar ao início</a></div></div>`;
    return;
  }
  let v;
  try {
    v = await match.handler({ params, query, go, setDirty });
  } catch (err) {
    console.error(err);
    v = { title: 'Erro', html: `<div class="page"><div class="empty"><h3>Não foi possível abrir esta tela</h3><p>${esc(err.message || err)}</p><a class="btn primary" href="#/">Voltar ao início</a></div></div>` };
  }
  if (seq !== renderSeq) return;
  if (v.redirect) { go(v.redirect, { replace: true }); return; }

  const top = document.getElementById('topbar');
  top.hidden = !!v.hideTop;
  document.getElementById('topTitle').textContent = v.title || '';
  document.title = v.title ? `${v.title} · Bruno Alves Pinturas` : 'Bruno Alves Pinturas';
  const back = document.getElementById('backBtn');
  back.style.visibility = v.back ? 'visible' : 'hidden'; // mantém o título centralizado
  back.onclick = () => { if (v.back === true) history.back(); else go(v.back); };
  document.getElementById('topAction').innerHTML = v.action || '';
  document.body.classList.toggle('has-top', !v.hideTop);

  const tab = v.tab || path.split('/')[1] || 'inicio';
  document.querySelectorAll('#tabbar a').forEach(a => {
    const on = a.dataset.tab === (tab === '' ? 'inicio' : tab);
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });

  // Um container novo a cada tela: os eventos da tela anterior não se acumulam.
  const page = document.createElement('div');
  page.className = 'view-root';
  page.innerHTML = v.html;
  viewEl.replaceChildren(page);
  window.scrollTo(0, 0);
  if (v.mount) {
    try { cleanup = (await v.mount(page)) || null; }
    catch (err) { console.error(err); toast('Erro ao carregar: ' + (err.message || err), 'error'); }
  }
  lastHash = location.hash || '#/';
}

window.addEventListener('hashchange', async () => {
  if (ignoreNext) { ignoreNext = false; return; }
  if (dirty) {
    const target = location.hash;
    ignoreNext = true;
    history.replaceState(null, '', lastHash);
    ignoreNext = false;
    const ok = await confirmDialog({ title: 'Sair sem salvar?', message: 'Você fez alterações que ainda não foram salvas.', confirmText: 'Sair sem salvar', cancelText: 'Continuar editando', danger: true });
    if (!ok) return;
    dirty = false;
    location.hash = target;
    return;
  }
  render();
});

// ---------- conexão ----------
function updateOnline() {
  document.getElementById('offline').hidden = navigator.onLine;
}
window.addEventListener('online', updateOnline);
window.addEventListener('offline', updateOnline);

// ---------- nova versão ----------
function showUpdateBar() {
  if (document.querySelector('.update-bar')) return;
  const bar = document.createElement('div');
  bar.className = 'update-bar';
  bar.setAttribute('role', 'status');
  bar.innerHTML = '<span>Nova versão do app instalada.</span><button class="btn primary sm">Atualizar</button>';
  bar.querySelector('button').addEventListener('click', async () => {
    if (dirty && !(await confirmDialog({ title: 'Atualizar agora?', message: 'Há alterações não salvas nesta tela.', confirmText: 'Atualizar', danger: true }))) return;
    dirty = false;
    location.reload();
  });
  document.body.appendChild(bar);
}

// ---------- início ----------
async function boot() {
  try {
    await init();
  } catch (err) {
    document.getElementById('view').innerHTML = `<div class="page"><div class="empty"><h3>Não foi possível abrir o banco de dados</h3><p>${esc(err.message || err)}</p><p>Verifique se o navegador não está em modo privado.</p></div></div>`;
    return;
  }
  updateOnline();
  requestPersistence();
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadController) { hadController = true; return; } // primeira instalação
      showUpdateBar();
    });
    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(reg => {
      // procura versão nova sempre que o app volta para a tela
      document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}); });
    }).catch(() => { /* app funciona sem cache offline */ });
  }
  await render();
  window.__bapBooted = true;
}
boot();
