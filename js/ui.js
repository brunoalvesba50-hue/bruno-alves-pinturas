// Componentes de interface: ícones, campos, avisos, confirmações.
import { esc } from './format.js';

export const icon = (name, cls = '') => `<svg class="ic ${cls}" aria-hidden="true"><use href="#i-${name}"/></svg>`;

export function toast(message, type = 'ok') {
  const root = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.setAttribute('role', type === 'error' ? 'alert' : 'status');
  el.textContent = message;
  // no máximo 2 avisos na tela: os mais antigos saem
  while (root.children.length >= 2) root.firstElementChild.remove();
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add('show'));
  if (type === 'error') try { navigator.vibrate?.([30, 40, 30]); } catch { /* sem vibração */ }
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, type === 'error' ? 5000 : 2600);
}

/** Janela de confirmação. Retorna Promise<boolean>. */
export function confirmDialog({ title, message = '', confirmText = 'Confirmar', cancelText = 'Cancelar', danger = false }) {
  return new Promise(resolve => {
    const root = document.getElementById('modalRoot');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    wrap.innerHTML = `
      <div class="modal" role="dialog" aria-modal="true" aria-labelledby="mdlTitle">
        <h2 id="mdlTitle">${esc(title)}</h2>
        ${message ? `<p>${esc(message).replace(/\n/g, '<br>')}</p>` : ''}
        <div class="modal-actions">
          <button class="btn ghost" data-r="0">${esc(cancelText)}</button>
          <button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(confirmText)}</button>
        </div>
      </div>`;
    const done = v => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 200); document.removeEventListener('keydown', onKey); resolve(v); };
    const onKey = e => { if (e.key === 'Escape') done(false); };
    wrap.addEventListener('click', e => {
      if (e.target === wrap) return done(false);
      const b = e.target.closest('[data-r]');
      if (b) done(b.dataset.r === '1');
    });
    document.addEventListener('keydown', onKey);
    root.appendChild(wrap);
    requestAnimationFrame(() => { wrap.classList.add('show'); wrap.querySelector('[data-r="1"]').focus(); });
  });
}

/** Folha de opções (lista de ações). Retorna a chave escolhida ou null. */
export function actionSheet(title, options) {
  return new Promise(resolve => {
    const root = document.getElementById('modalRoot');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap sheet-wrap';
    wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <h2>${esc(title)}</h2>
      <div class="sheet-list">${options.map(o => `<button class="sheet-item ${o.danger ? 'danger' : ''} ${o.active ? 'active' : ''}" data-k="${esc(o.key)}">${o.icon ? icon(o.icon) : ''}<span>${esc(o.label)}</span></button>`).join('')}</div>
      <button class="btn ghost block" data-k="">Cancelar</button></div>`;
    const done = v => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 200); resolve(v); };
    wrap.addEventListener('click', e => {
      if (e.target === wrap) return done(null);
      const b = e.target.closest('[data-k]');
      if (b) done(b.dataset.k || null);
    });
    root.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
  });
}

/** Visualizador de imagem em tela cheia. */
export function viewer(html, onMount) {
  const root = document.getElementById('modalRoot');
  const wrap = document.createElement('div');
  wrap.className = 'viewer';
  wrap.innerHTML = `<button class="iconbtn viewer-close" aria-label="Fechar">${icon('x')}</button>${html}`;
  const close = () => { wrap.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  wrap.querySelector('.viewer-close').addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  root.appendChild(wrap);
  onMount?.(wrap, close);
  return close;
}

// ---------- campos de formulário ----------
const attrs = a => Object.entries(a || {}).filter(([, v]) => v !== false && v != null).map(([k, v]) => v === true ? k : `${k}="${esc(v)}"`).join(' ');

export function field({ label, name, value = '', type = 'text', hint = '', required = false, placeholder = '', inputmode, extra = {}, prefix = '', suffix = '' }) {
  const id = `f-${name}`;
  return `<label class="field" for="${id}">
    <span class="flabel">${esc(label)}${required ? ' <b class="req" aria-hidden="true">*</b>' : ''}</span>
    <span class="finput ${prefix ? 'has-prefix' : ''} ${suffix ? 'has-suffix' : ''}">
      ${prefix ? `<i class="fx">${esc(prefix)}</i>` : ''}
      <input id="${id}" name="${esc(name)}" type="${type}" value="${esc(value)}" ${attrs({ required, placeholder, inputmode, ...extra })}>
      ${suffix ? `<i class="fx sfx">${esc(suffix)}</i>` : ''}
    </span>
    ${hint ? `<small class="hint">${esc(hint)}</small>` : ''}
    <small class="err" data-err="${esc(name)}"></small>
  </label>`;
}

export function textarea({ label, name, value = '', rows = 3, hint = '', placeholder = '' }) {
  return `<label class="field" for="f-${name}">
    <span class="flabel">${esc(label)}</span>
    <textarea id="f-${name}" name="${esc(name)}" rows="${rows}" ${placeholder ? `placeholder="${esc(placeholder)}"` : ''}>${esc(value)}</textarea>
    ${hint ? `<small class="hint">${esc(hint)}</small>` : ''}
  </label>`;
}

export function select({ label, name, value = '', options = [], required = false, hint = '' }) {
  return `<label class="field" for="f-${name}">
    <span class="flabel">${esc(label)}${required ? ' <b class="req" aria-hidden="true">*</b>' : ''}</span>
    <span class="finput select"><select id="f-${name}" name="${esc(name)}" ${required ? 'required' : ''}>
      ${options.map(o => `<option value="${esc(o.value)}" ${String(o.value) === String(value) ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
    </select></span>
    ${hint ? `<small class="hint">${esc(hint)}</small>` : ''}
    <small class="err" data-err="${esc(name)}"></small>
  </label>`;
}

export function setError(root, name, msg) {
  const el = root.querySelector(`[data-err="${CSS.escape(name)}"]`);
  if (el) el.textContent = msg || '';
  const input = root.querySelector(`[name="${CSS.escape(name)}"]`);
  if (input) input.toggleAttribute('aria-invalid', !!msg);
  if (msg && input) input.focus();
}
export function clearErrors(root) {
  root.querySelectorAll('[data-err]').forEach(e => { e.textContent = ''; });
  root.querySelectorAll('[aria-invalid]').forEach(e => e.removeAttribute('aria-invalid'));
}

export const pill = (label, tone = 'wait') => `<span class="pill ${tone}">${esc(label)}</span>`;

export function empty(iconName, title, text, action = '') {
  return `<div class="empty">${icon(iconName)}<h3>${esc(title)}</h3>${text ? `<p>${esc(text)}</p>` : ''}${action}</div>`;
}

export function formData(form) {
  const out = {};
  for (const el of form.elements) {
    if (!el.name) continue;
    if (el.type === 'checkbox') out[el.name] = el.checked;
    else if (el.type === 'radio') { if (el.checked) out[el.name] = el.value; }
    else out[el.name] = el.value.trim();
  }
  return out;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    ta.remove();
    return ok;
  }
}

export function openExternal(url) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener';
  document.body.appendChild(a); a.click(); a.remove();
}

/** O aparelho consegue compartilhar arquivos (iPhone/Android)? */
export function canShareFiles() {
  try { return !!navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.pdf', { type: 'application/pdf' })] }); }
  catch { return false; }
}

/**
 * Abre o menu de compartilhar do celular com o arquivo (e o texto, se houver).
 * Precisa ser chamado direto no toque do botão, com o arquivo já pronto:
 * o iPhone bloqueia o compartilhar se houver espera antes.
 */
export async function shareNow(file, { title = '', text = '' } = {}) {
  if (!canShareFiles()) { downloadBlob(file, file.name); return 'downloaded'; }
  try {
    await navigator.share(text ? { files: [file], title, text } : { files: [file], title });
    return 'shared';
  } catch (e) {
    if (e?.name === 'AbortError') return 'cancelled';
    if (e?.name === 'NotAllowedError') return 'blocked';
    downloadBlob(file, file.name);
    return 'downloaded';
  }
}

/** Arquivo gerado depois de uma espera: mostra "pronto" e compartilha num novo toque. */
export function shareReady(file, { heading = 'Arquivo pronto', message = '', title = '', text = '' } = {}) {
  return new Promise(resolve => {
    const root = document.getElementById('modalRoot');
    const wrap = document.createElement('div');
    wrap.className = 'modal-wrap';
    const share = canShareFiles();
    wrap.innerHTML = `<div class="modal" role="dialog" aria-modal="true" aria-labelledby="srTitle">
      <h2 id="srTitle">${esc(heading)}</h2>
      <p>${esc(message || file.name)}</p>
      <div class="fgroup" style="gap:10px">
        ${share ? `<button class="btn primary block" data-r="share">${icon('share')} Compartilhar / salvar</button>` : ''}
        <button class="btn ${share ? 'secondary' : 'primary'} block" data-r="download">${icon('download')} Baixar arquivo</button>
        <button class="btn ghost block" data-r="close">Fechar</button>
      </div></div>`;
    const done = v => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 200); resolve(v); };
    wrap.addEventListener('click', e => {
      if (e.target === wrap) return done('cancelled');
      const b = e.target.closest('[data-r]'); if (!b) return;
      if (b.dataset.r === 'share') shareNow(file, { title, text }).then(r => { if (r !== 'blocked') done(r); });
      else if (b.dataset.r === 'download') { downloadBlob(file, file.name); done('downloaded'); }
      else done('cancelled');
    });
    root.appendChild(wrap);
    requestAnimationFrame(() => wrap.classList.add('show'));
  });
}

/** Mostra um PDF dentro do app (sem abrir outra aba, que falha no app instalado do iPhone). */
export function pdfViewer(file, actions = '', onMount) {
  const url = URL.createObjectURL(file);
  return viewer(`<div class="pdfwrap"><iframe src="${url}#view=FitH" title="${esc(file.name)}"></iframe></div>
    <div class="vbar">${actions}<a class="btn ghost sm" href="${url}" target="_blank" rel="noopener" download="${esc(file.name)}">${icon('eye')} Abrir em tela cheia</a></div>`,
  (wrap, close) => {
    const obs = new MutationObserver(() => { if (!wrap.isConnected) { URL.revokeObjectURL(url); obs.disconnect(); } });
    obs.observe(wrap.parentNode, { childList: true });
    onMount?.(wrap, close);
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Envio de formulário protegido contra toque duplo: o botão fica travado até terminar. */
export function onSubmit(form, handler) {
  let busy = false;
  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    const btns = form.querySelectorAll('button[type=submit]');
    btns.forEach(b => { b.disabled = true; });
    try { await handler(e); }
    catch (err) { console.error(err); toast('Não foi possível salvar: ' + (err.message || err), 'error'); }
    finally { busy = false; btns.forEach(b => { b.disabled = false; }); }
  });
}

/** Painel com lista de links (ex.: avisos). items: [{ icon, label, sub, href, tone }] */
export function linkSheet(title, items) {
  const root = document.getElementById('modalRoot');
  const wrap = document.createElement('div');
  wrap.className = 'modal-wrap sheet-wrap';
  wrap.innerHTML = `<div class="modal sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
    <h2>${esc(title)}</h2>
    <div class="sheet-list">${items.map(i => `<${i.href ? `a href="${esc(i.href)}"` : 'div'} class="sheet-item ${i.tone || ''}">${icon(i.icon || 'chev')}<span><b>${esc(i.label)}</b>${i.sub ? `<small>${esc(i.sub)}</small>` : ''}</span></${i.href ? 'a' : 'div'}>`).join('')}</div>
    <button class="btn ghost block" data-close>Fechar</button></div>`;
  const close = () => { wrap.classList.remove('show'); setTimeout(() => wrap.remove(), 200); };
  wrap.addEventListener('click', e => { if (e.target === wrap || e.target.closest('[data-close]') || e.target.closest('a')) close(); });
  root.appendChild(wrap);
  requestAnimationFrame(() => wrap.classList.add('show'));
}
