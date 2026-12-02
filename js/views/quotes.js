import { list, get, save, remove, getSettings, nextQuoteNumber, newQuote, loadAll, log, newJob, createStageMovement } from '../store.js';
import { quoteTotals, quoteProgress, roomTotals, measurementsTotal, measurementsValue, surfaceArea, itemTotal, cardOptions, jobBalance, UNITS, QUOTE_STATUS, quoteStatus } from '../calc.js';
import { esc, money, num, area, parseNum, toInput, dateBR, addDays, uid, normalize, today, waNumber } from '../format.js';
import { icon, empty, pill, confirmDialog, toast, downloadBlob, openExternal, shareNow, canShareFiles, copyText, pdfViewer } from '../ui.js';
import { TEMPLATES, fillTemplate, messageData } from '../messages.js';
import { quotePdf, pdfFilename } from '../pdf.js';

const pad = n => String(n || 0).padStart(4, '0');
const ROOM_PRESETS = ['Sala', 'Quarto', 'Cozinha', 'Banheiro', 'Corredor', 'Área de serviço', 'Fachada', 'Muro', 'Área externa', 'Teto'];
const STEPS = ['Cliente', 'Medição', 'Serviços', 'Pagamento', 'Condições'];

// ======================= LISTA =======================
export async function listView({ query }) {
  const { quotes, clients } = await loadAll();
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  const rows = quotes.sort((a, b) => (b.number || 0) - (a.number || 0));
  const counts = Object.fromEntries(QUOTE_STATUS.map(s => [s.key, rows.filter(q => q.status === s.key).length]));
  const html = `<div class="page">
    <div class="searchbox">${icon('search')}<input id="q" type="search" placeholder="Buscar por cliente ou número" aria-label="Buscar orçamento" autocomplete="off"></div>
    <div class="chips">
      <button class="chip ${!query.s ? 'on' : ''}" data-s="">Todos (${rows.length})</button>
      ${QUOTE_STATUS.map(s => `<button class="chip ${query.s === s.key ? 'on' : ''}" data-s="${s.key}">${s.label} (${counts[s.key]})</button>`).join('')}
    </div>
    <div id="list" class="list"></div>
    <a class="btn primary block" href="#/orcamentos/novo">${icon('plus')} Novo orçamento</a>
  </div>`;
  return {
    title: 'Orçamentos', html,
    action: `<a class="iconbtn" href="#/orcamentos/novo" aria-label="Novo orçamento">${icon('plus')}</a>`,
    mount(root) {
      let st = query.s || '';
      const input = root.querySelector('#q');
      const draw = () => {
        const term = normalize(input.value.trim());
        const r = rows.filter(q => (!st || q.status === st) && (!term || normalize(byId[q.clientId]?.name).includes(term) || pad(q.number).includes(term)));
        root.querySelector('#list').innerHTML = r.length ? r.map(q => {
          const s = quoteStatus(q.status); const t = quoteTotals(q);
          return `<a class="item" href="#/orcamentos/${q.id}">
            <span class="main"><span class="t">${esc(byId[q.clientId]?.name || 'Cliente não informado')}</span>
            <span class="s">Nº ${pad(q.number)} · ${dateBR(q.date)} · ${area(t.totalArea)}</span></span>
            <span class="r"><b class="num">${money(t.final)}</b>${pill(s.label, s.tone)}</span></a>`;
        }).join('') : (rows.length ? empty('search', 'Nada encontrado', 'Mude o filtro ou a busca.') : empty('doc', 'Nenhum orçamento ainda', 'Monte seu primeiro orçamento com medição e PDF.'));
      };
      input.addEventListener('input', draw);
      root.querySelectorAll('[data-s]').forEach(b => b.addEventListener('click', () => {
        st = b.dataset.s; root.querySelectorAll('[data-s]').forEach(x => x.classList.toggle('on', x === b)); draw();
      }));
      draw();
    },
  };
}

// ======================= EDITOR =======================
export async function editorView({ params, query, go, setDirty }) {
  const settings = await getSettings();
  const [clients, services] = await Promise.all([list('clients'), list('services')]);
  clients.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const activeServices = services.filter(s => s.active !== false).sort((a, b) => (a.order ?? 999) - (b.order ?? 999));
  let q;
  if (params.id) {
    q = await get('quotes', params.id);
    if (!q) return { title: 'Orçamento', html: `<div class="page">${empty('doc', 'Orçamento não encontrado', '')}</div>`, back: '#/orcamentos' };
    q = structuredClone(q);
  } else {
    q = newQuote(settings);
    if (query.cliente && clients.some(c => c.id === query.cliente)) {
      q.clientId = query.cliente;
      fillAddressFromClient(q, clients);
    }
  }
  let step = Math.min(4, Math.max(0, Number(query.etapa) || 0));
  let saved = !!q.id;

  const html = `<div class="page">
    <div class="steps" id="steps"></div>
    <div id="body" class="fgroup"></div>
    <div class="sumbar"><div class="sv"><small id="sumArea"></small><b id="sumVal"></b></div>
      <button class="btn ghost sm" id="prev">Voltar</button><button class="btn primary" id="next">Próximo</button></div>
  </div>`;

  return {
    title: q.id ? `Orçamento nº ${pad(q.number)}` : 'Novo orçamento', html, back: true, tab: 'orcamentos',
    mount(root) {
      const body = root.querySelector('#body');
      let timer = null;

      let saving = null;
      const persist = (silent = true) => {
        if (saving) return saving; // evita criar dois orçamentos com toque duplo
        saving = doPersist(silent).finally(() => { saving = null; });
        return saving;
      };
      const doPersist = async (silent) => {
        if (!q.clientId) return false;
        if (!q.number) q.number = await nextQuoteNumber();
        const isNew = !q.id;
        const rec = await save('quotes', q, isNew ? `Orçamento nº ${pad(q.number)} criado` : null);
        q.id = rec.id; q.createdAt = rec.createdAt; q.updatedAt = rec.updatedAt;
        if (isNew) history.replaceState(null, '', `#/orcamentos/${q.id}/editar?etapa=${step}`);
        saved = true; setDirty(false);
        if (!silent) toast('Orçamento salvo');
        return true;
      };
      const autosave = () => {
        if (!saved) { setDirty(true); return; }
        clearTimeout(timer); timer = setTimeout(() => persist(true), 600);
      };

      const drawSteps = () => {
        root.querySelector('#steps').innerHTML = STEPS.map((s, i) => `<button type="button" data-step="${i}" class="${i === step ? 'on' : i < step ? 'done' : ''}" aria-current="${i === step ? 'step' : 'false'}"><b>${i < step ? '✓' : i + 1}</b>${s}</button>`).join('');
        const next = root.querySelector('#next');
        next.textContent = step === 4 ? 'Concluir' : 'Próximo';
        root.querySelector('#prev').disabled = step === 0;
      };

      const refresh = () => {
        const t = quoteTotals(q);
        root.querySelector('#sumVal').textContent = step === 1 ? area(measurementsTotal(q.rooms)) : money(t.final);
        const mPrice = Number(q.m2Price) > 0 ? Number(q.m2Price) : 0;
        const mValue = measurementsValue(q.rooms, mPrice);
        root.querySelector('#sumArea').textContent = step === 1 ? (mPrice ? `Total medido · ${money(mValue)}` : 'Total medido') : `Total · ${area(t.totalArea)}`;
        const mv = body.querySelector('[data-out="mvalue"]');
        if (mv) mv.innerHTML = mPrice
          ? `<span>${area(measurementsTotal(q.rooms))} × ${money(mPrice)}</span><b class="bigvalue">${money(mValue)}</b>`
          : '<span class="muted small">Digite o valor por m² para ver quanto fica.</span>';
        (q.rooms || []).forEach((r, i) => {
          const o = body.querySelector(`[data-out="rval-${i}"]`);
          if (o) o.textContent = mPrice ? money(roomTotals(r).total * mPrice) : area(roomTotals(r).total);
          const n = body.querySelector(`[data-out="rname-${i}"]`); if (n) n.textContent = r.name || `Ambiente ${i + 1}`;
        });
        (q.rooms || []).forEach((r, i) => {
          const rt = roomTotals(r);
          const out = body.querySelector(`[data-out="room-${i}"]`);
          if (out) out.innerHTML = `<span>${r.mode === 'manual' ? 'Área informada' : `Bruta ${num(rt.gross)} − desc. ${num(rt.deductions)}`}${rt.count > 1 ? ` × ${rt.count}` : ''}</span><b>${area(rt.total)}</b>`;
          (r.surfaces || []).forEach((s, j) => { const o = body.querySelector(`[data-out="s-${i}-${j}"]`); if (o) o.textContent = `= ${area(surfaceArea(s))}`; });
          (r.deductions || []).forEach((s, j) => { const o = body.querySelector(`[data-out="d-${i}-${j}"]`); if (o) o.textContent = `= −${area(surfaceArea(s))}`; });
        });
        const mt = body.querySelector('[data-out="mtotal"]'); if (mt) mt.textContent = area(measurementsTotal(q.rooms));
        (q.items || []).forEach((it, i) => {
          const o = body.querySelector(`[data-out="item-${i}"]`); if (o) o.textContent = money(itemTotal(it));
          const sb = body.querySelector(`[data-out="itemsub-${i}"]`); if (sb) sb.textContent = `${num(it.qty || 0)} ${UNITS[it.unit || 'm2'].short} × ${money(it.unitPrice || 0)}`;
        });
        (q.extras || []).forEach((x, i) => { const o = body.querySelector(`[data-out="extra-${i}"]`); if (o) o.textContent = money(x.value || 0); });
        const ta = body.querySelector('[data-out="tarea"]'); if (ta) ta.innerHTML = `<b>${area(t.totalArea)}</b>`;
        const tm = body.querySelector('[data-out="tmo"]'); if (tm) tm.textContent = money(t.subtotal);
        const sum = body.querySelector('[data-out="paysum"]'); if (sum) sum.innerHTML = paySummary(q, t);
      };

      const draw = () => {
        drawSteps();
        body.innerHTML = [stepClient, stepMeasure, stepItems, stepPayment, stepTerms][step](q, { clients, activeServices, settings, ui });
        refresh();
      };

      // ---------- eventos ----------
      let editing = null;
      const ui = { open: '' };
      const calcPreview = ri => {
        const box = body.querySelector(`.calc[data-room="${ri}"]`); if (!box) return;
        const v = n => parseNum(box.querySelector(`[data-calc="${n}"]`).value);
        const len = v('len'), h = v('h'), qty = v('qty') > 0 ? v('qty') : 1;
        const out = box.querySelector('[data-out="calcprev"]');
        out.textContent = len > 0 && h > 0 ? `${num(len)} × ${num(h)}${qty !== 1 ? ` × ${num(qty, 0)}` : ''} = ${area(surfaceArea({ length: len, height: h, qty }))}` : 'Digite a medida e a altura';
      };
      const calcPush = (ri, kind) => {
        const box = body.querySelector(`.calc[data-room="${ri}"]`);
        const get = n => box.querySelector(`[data-calc="${n}"]`);
        const len = parseNum(get('len').value), h = parseNum(get('h').value);
        const qv = parseNum(get('qty').value); const qty = qv > 0 ? qv : 1;
        if (!(len > 0)) { toast('Digite o comprimento ou a largura.', 'error'); get('len').focus(); return false; }
        if (!(h > 0)) { toast('Digite a altura.', 'error'); get('h').focus(); return false; }
        const r = q.rooms[ri];
        const list = kind === 'd' ? r.deductions : r.surfaces;
        if (editing && editing.ri === ri && editing.kind === kind) {
          // correção: volta para o mesmo lugar, com o mesmo nome
          list.splice(Math.min(editing.idx, list.length), 0, { id: uid(), label: editing.label, length: len, height: h, qty });
        } else {
          list.push({ id: uid(), label: kind === 'd' ? `Desconto ${list.length + 1}` : `Parede ${list.length + 1}`, length: len, height: h, qty });
        }
        editing = null;
        if (kind !== 'd') r.lastHeight = h;
        draw();
        body.querySelector(`.calc[data-room="${ri}"] [data-calc="len"]`)?.focus();
        return true;
      };

      body.addEventListener('keydown', e => {
        const el = e.target;
        if (e.key !== 'Enter' || el.dataset.calc === undefined) return;
        e.preventDefault();
        const box = el.closest('.calc');
        if (el.dataset.calc === 'len' && !box.querySelector('[data-calc="h"]').value) box.querySelector('[data-calc="h"]').focus();
        else if (calcPush(+box.dataset.room, 's')) autosave();
      });

      body.addEventListener('input', e => {
        const el = e.target;
        if (el.dataset.calc !== undefined) { calcPreview(el.closest('.calc').dataset.room); return; }
        const v = el.type === 'checkbox' ? el.checked : el.value;
        const nv = el.dataset.num !== undefined ? (v === '' ? '' : parseNum(v)) : v;
        if (el.dataset.k) setPath(q, el.dataset.k, nv);
        else if (el.dataset.room !== undefined) {
          const r = q.rooms[+el.dataset.room];
          if (el.dataset.s !== undefined) r.surfaces[+el.dataset.s][el.dataset.f] = nv;
          else if (el.dataset.d !== undefined) r.deductions[+el.dataset.d][el.dataset.f] = nv;
          else r[el.dataset.f] = nv;
        } else if (el.dataset.item !== undefined) q.items[+el.dataset.item][el.dataset.f] = nv;
        else if (el.dataset.extra !== undefined) q.extras[+el.dataset.extra][el.dataset.f] = nv;
        else if (el.dataset.pm !== undefined) {
          const set = new Set(q.paymentMethods || []);
          if (el.checked) set.add(el.dataset.pm); else set.delete(el.dataset.pm);
          q.paymentMethods = (settings.paymentMethods || []).filter(m => set.has(m));
        } else return;
        refresh();
        autosave();
      });

      body.addEventListener('change', e => {
        const el = e.target;
        if (el.id === 'clientSel') {
          q.clientId = el.value;
          if (q.workAddress.sameAsClient) fillAddressFromClient(q, clients);
          draw(); autosave();
        } else if (el.dataset.k === 'workAddress.sameAsClient') {
          if (el.checked) fillAddressFromClient(q, clients);
          draw();
        } else if (el.dataset.item !== undefined && el.dataset.f === 'unit') {
          draw(); autosave();
        } else if (el.dataset.usearea !== undefined) {
          const i = +el.dataset.usearea;
          if (el.value !== '') { q.items[i].qty = Number(el.value); draw(); autosave(); }
        } else if (el.id === 'addSvc') {
          const s = activeServices.find(x => x.id === el.value);
          if (s) {
            const mt = measurementsTotal(q.rooms);
            q.items.push({ id: uid(), serviceId: s.id, name: s.name, description: s.description || '', unit: s.unit || 'm2', qty: (s.unit || 'm2') === 'm2' && mt ? mt : (s.unit === 'vb' ? 1 : ''), unitPrice: Number(s.price) > 0 ? Number(s.price) : ((s.unit || 'm2') === 'm2' && Number(q.m2Price) > 0 ? Number(q.m2Price) : '') });
            const last = q.items[q.items.length - 1];
            ui.open = !(Number(last.qty) > 0) || !(Number(last.unitPrice) > 0) ? `i${q.items.length - 1}` : '';
            draw(); autosave();
            if (!(Number(last.unitPrice) > 0)) toast(`"${s.name}" está sem preço. Informe o valor por ${UNITS[s.unit || 'm2'].short}.`, 'warn');
          }
        }
      });

      body.addEventListener('click', async e => {
        const b = e.target.closest('[data-act]');
        if (!b) return;
        const a = b.dataset.act;
        const ri = b.dataset.room !== undefined ? +b.dataset.room : null;
        if (a === 'addRoom') {
          q.rooms.push({ id: uid(), name: b.dataset.name === 'Outro' ? '' : b.dataset.name, count: 1, mode: 'measure', surfaces: [], deductions: [], manualArea: '', lastHeight: '' });
          draw();
          const ni = q.rooms.length - 1;
          body.querySelector(b.dataset.name === 'Outro' ? `[data-room="${ni}"][data-f="name"]` : `.calc[data-room="${ni}"] [data-calc="len"]`)?.focus();
        }
        else if (a === 'calcAdd') { if (!calcPush(ri, 's')) return; }
        else if (a === 'calcSub') { if (!calcPush(ri, 'd')) return; }
        else if (a === 'calcEdit') {
          const r = q.rooms[ri];
          const list = b.dataset.kind === 'd' ? r.deductions : r.surfaces;
          const [it] = list.splice(+b.dataset.idx, 1);
          editing = { ri, kind: b.dataset.kind, idx: +b.dataset.idx, label: it.label };
          draw();
          const box = body.querySelector(`.calc[data-room="${ri}"]`);
          box.querySelector('[data-calc="len"]').value = toInput(it.length);
          box.querySelector('[data-calc="h"]').value = toInput(it.height);
          box.querySelector('[data-calc="qty"]').value = it.qty ?? 1;
          calcPreview(ri);
          box.querySelector('[data-calc="len"]').focus();
          toast('Corrija os valores e toque em Somar (ou Descontar).');
        }
        else if (a === 'delRoom') { if (await confirmDialog({ title: 'Remover ambiente?', message: `"${q.rooms[ri].name || 'Ambiente'}" e suas medidas serão removidos.`, confirmText: 'Remover', danger: true })) { q.rooms.splice(ri, 1); draw(); } }
        else if (a === 'mode') { q.rooms[ri].mode = b.dataset.mode; draw(); }
        else if (a === 'addSurf') { const r = q.rooms[ri]; const last = r.surfaces[r.surfaces.length - 1]; r.surfaces.push({ id: uid(), label: `Parede ${r.surfaces.length + 1}`, length: '', height: last?.height || '', qty: 1 }); draw(); }
        else if (a === 'delSurf') { q.rooms[ri].surfaces.splice(+b.dataset.s, 1); draw(); }
        else if (a === 'addDed') { q.rooms[ri].deductions.push({ id: uid(), label: b.dataset.label, length: Number(b.dataset.w) || '', height: Number(b.dataset.h) || '', qty: 1 }); draw(); toast(`${b.dataset.label} descontada`); }
        else if (a === 'delDed') { q.rooms[ri].deductions.splice(+b.dataset.d, 1); draw(); }
        else if (a === 'gen4') {
          const box = b.closest('.gen4');
          const C = parseNum(box.querySelector('[name=gC]').value), L = parseNum(box.querySelector('[name=gL]').value), H = parseNum(box.querySelector('[name=gH]').value);
          if (!(C > 0 && L > 0 && H > 0)) { toast('Informe comprimento, largura e altura do ambiente.', 'error'); return; }
          const r = q.rooms[ri];
          const has = r.surfaces.some(s => Number(s.length) > 0);
          if (has && !(await confirmDialog({ title: 'Substituir paredes?', message: 'As paredes já lançadas neste ambiente serão trocadas pelas 4 novas.', confirmText: 'Substituir' }))) return;
          r.surfaces = [[C, 'Parede 1'], [L, 'Parede 2'], [C, 'Parede 3'], [L, 'Parede 4']].map(([len, label]) => ({ id: uid(), label, length: len, height: H, qty: 1 }));
          if (box.querySelector('[name=gT]').checked) {
            q.rooms.splice(ri + 1, 0, { id: uid(), name: `${r.name || 'Ambiente'} (teto)`, count: r.count || 1, mode: 'measure', surfaces: [{ id: uid(), label: 'Teto', length: C, height: L, qty: 1 }], deductions: [], manualArea: '' });
          }
          draw(); toast('Paredes geradas');
        }
        else if (a === 'toggle') { ui.open = ui.open === b.dataset.key ? '' : b.dataset.key; draw(); return; }
        else if (a === 'addStage') { q.items.push({ id: uid(), serviceId: '', name: '', description: '', unit: 'vb', qty: 1, unitPrice: '' }); ui.open = `i${q.items.length - 1}`; draw(); body.querySelector(`[data-item="${q.items.length - 1}"][data-f="name"]`)?.focus(); }
        else if (a === 'delItem') { q.items.splice(+b.dataset.item, 1); ui.open = ''; draw(); }
        else if (a === 'addExtra') { q.extras.push({ id: uid(), name: '', value: '' }); ui.open = `e${q.extras.length - 1}`; draw(); body.querySelector(`[data-extra="${q.extras.length - 1}"][data-f="name"]`)?.focus(); }
        else if (a === 'delExtra') { q.extras.splice(+b.dataset.extra, 1); ui.open = ''; draw(); }
        else if (a === 'seg') { setPath(q, b.dataset.k, b.dataset.v); draw(); }
        else if (a === 'newClient') { go(`#/clientes/novo?voltar=${encodeURIComponent('#/orcamentos/novo?cliente={id}')}`); return; }
        else return;
        autosave();
      });

      root.querySelector('#steps').addEventListener('click', async e => {
        const b = e.target.closest('[data-step]'); if (!b) return;
        const to = +b.dataset.step;
        if (to > 0 && !q.clientId) { toast('Selecione o cliente primeiro.', 'error'); return; }
        if (to > step) { const err = validateStep(step, q); if (err) { toast(err, 'error'); return; } }
        step = to; await persist(true); draw(); window.scrollTo(0, 0);
        if (q.id) history.replaceState(null, '', `#/orcamentos/${q.id}/editar?etapa=${step}`);
      });
      root.querySelector('#prev').addEventListener('click', () => { if (step > 0) { step--; draw(); window.scrollTo(0, 0); } });
      root.querySelector('#next').addEventListener('click', async e => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        const err = validateStep(step, q);
        if (err) { toast(err, 'error'); return; }
        btn.disabled = true;
        try { await persist(true); } finally { btn.disabled = false; }
        if (step < 4) {
          step++; draw(); window.scrollTo(0, 0);
          history.replaceState(null, '', `#/orcamentos/${q.id}/editar?etapa=${step}`);
        } else {
          clearTimeout(timer);
          await save('quotes', q, `Orçamento nº ${pad(q.number)} salvo`);
          toast('Orçamento pronto');
          go(`#/orcamentos/${q.id}`, { replace: true });
        }
      });

      draw();
      return () => { clearTimeout(timer); if (saved && q.id) save('quotes', q); };
    },
  };
}

function setPath(obj, path, v) {
  const parts = path.split('.');
  let o = obj;
  for (let i = 0; i < parts.length - 1; i++) { o[parts[i]] = o[parts[i]] || {}; o = o[parts[i]]; }
  o[parts[parts.length - 1]] = v;
}

function fillAddressFromClient(q, clients) {
  const c = clients.find(x => x.id === q.clientId);
  if (!c) return;
  q.workAddress = { ...q.workAddress, address: c.address || '', district: c.district || '', city: c.city || '' };
}

function validateStep(step, q) {
  if (step === 0) {
    if (!q.clientId) return 'Selecione o cliente.';
    if (!q.workAddress.address && !q.workAddress.city) return 'Informe o endereço da obra.';
  }
  if (step === 2) {
    if (!q.items.length && !q.extras.length) return 'Adicione pelo menos um serviço.';
    const noName = q.items.findIndex(i => !String(i.name || '').trim());
    if (noName >= 0) return 'Dê um nome para cada serviço ou etapa.';
    const bad = q.items.findIndex(i => !(Number(i.qty) > 0) || !(Number(i.unitPrice) > 0));
    if (bad >= 0) return `Confira "${q.items[bad].name}": informe a metragem e o valor.`;
    const be = q.extras.findIndex(x => !x.name || !(Number(x.value) > 0));
    if (be >= 0) return 'Confira os serviços extras: nome e valor.';
  }
  if (step === 3) {
    const t = quoteTotals(q);
    if (t.final <= 0) return 'O valor final precisa ser maior que zero.';
  }
  return '';
}

const inp = (attrs, value, extra = '') => `<input ${attrs} value="${esc(value)}" ${extra}>`;

function stepClient(q, { clients }) {
  const c = clients.find(x => x.id === q.clientId);
  return `
  <div class="card flat fgroup">
    <h3>1. Cliente</h3>
    ${clients.length ? `<label class="field" for="clientSel"><span class="flabel">Selecione o cliente <b class="req">*</b></span>
      <span class="finput select"><select id="clientSel"><option value="">Escolha…</option>${clients.map(x => `<option value="${x.id}" ${x.id === q.clientId ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></span></label>` : '<p class="muted">Você ainda não tem clientes cadastrados.</p>'}
    <button type="button" class="btn secondary" data-act="newClient">${icon('plus')} Cadastrar novo cliente</button>
  </div>
  <div class="card flat fgroup">
    <h3>2. Endereço da obra</h3>
    ${c ? `<label class="check"><input type="checkbox" data-k="workAddress.sameAsClient" ${q.workAddress.sameAsClient ? 'checked' : ''}> Mesmo endereço do cadastro do cliente</label>` : ''}
    <label class="field"><span class="flabel">Endereço</span>${inp('data-k="workAddress.address" placeholder="Rua, número"', q.workAddress.address)}</label>
    <div class="fgrid">
      <label class="field"><span class="flabel">Bairro</span>${inp('data-k="workAddress.district"', q.workAddress.district)}</label>
      <label class="field"><span class="flabel">Cidade</span>${inp('data-k="workAddress.city" placeholder="Sapucaí-Mirim"', q.workAddress.city)}</label>
    </div>
    <label class="field"><span class="flabel">Data do orçamento</span>${inp('type="date" data-k="date"', q.date)}</label>
  </div>`;
}

function stepMeasure(q) {
  const rooms = q.rooms || [];
  return `
  <div class="note">Funciona como calculadora: digite <b>comprimento (ou largura) × altura</b> e toque em <b>Somar</b>. Cada parede vai somando no total. Use <b>Descontar</b> para portas e janelas. Esta etapa é opcional.</div>
  ${rooms.map((r, i) => roomCard(r, i)).join('')}
  <div class="card flat fgroup">
    <h3>Adicionar ambiente</h3>
    <div class="chips wrap">${[...ROOM_PRESETS, 'Outro'].map(n => `<button type="button" class="chip" data-act="addRoom" data-name="${n}">+ ${n}</button>`).join('')}</div>
  </div>
  ${rooms.length ? `<div class="card card-gold"><div style="display:flex;justify-content:space-between;align-items:center"><span><b>Total medido</b><br><span class="muted small">${rooms.length} ambiente(s)</span></span><span class="bigvalue" data-out="mtotal"></span></div></div>
  <div class="card flat fgroup">
    <h3>Valor por m²</h3>
    <label class="field"><span class="flabel">Quanto cobra por m²</span><span class="finput has-suffix">${inp('data-k="m2Price" data-num inputmode="decimal" placeholder="Ex.: 50,00"', toInput(q.m2Price))}<i class="fx sfx">R$/m²</i></span></label>
    <ul class="mval-list" style="list-style:none;margin:0;padding:0">${rooms.map((r, i) => `<li style="display:flex;justify-content:space-between;gap:8px;padding:4px 0;border-bottom:1px solid var(--line, rgba(0,0,0,.08))"><span data-out="rname-${i}">${esc(r.name || `Ambiente ${i + 1}`)}</span><b data-out="rval-${i}"></b></li>`).join('')}</ul>
    <div data-out="mvalue" style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap"></div>
    <p class="muted small" style="margin:0">É só uma conta rápida: mude as medidas ou o valor quando quiser. Os valores de cada serviço ficam no próximo passo.</p>
  </div>` : ''}`;
}

function roomCard(r, i) {
  const manual = r.mode === 'manual';
  const lastH = r.lastHeight || (r.surfaces || []).slice(-1)[0]?.height || '';
  const line = (it, j, kind) => `<li class="tline ${kind === 'd' ? 'minus' : ''}">
      <button type="button" class="tbody" data-act="calcEdit" data-room="${i}" data-kind="${kind}" data-idx="${j}" aria-label="Corrigir ${esc(it.label)}">
        <span class="tl">${esc(it.label)}</span>
        <span class="tm">${num(it.length)} × ${num(it.height)}${Number(it.qty) > 1 ? ` × ${num(it.qty, 0)}` : ''}</span>
        <b>${kind === 'd' ? '−' : '+'} ${num(surfaceArea(it))}</b>
      </button>
      <button type="button" class="tdel" data-act="${kind === 'd' ? 'delDed' : 'delSurf'}" data-room="${i}" ${kind === 'd' ? `data-d="${j}"` : `data-s="${j}"`} aria-label="Apagar ${esc(it.label)}">${icon('x')}</button>
    </li>`;
  const lines = [...(r.surfaces || []).map((x, j) => line(x, j, 's')), ...(r.deductions || []).map((x, j) => line(x, j, 'd'))];
  return `<div class="card flat fgroup room">
    <div class="room-head">
      <label class="field"><span class="flabel">Ambiente</span>${inp(`data-room="${i}" data-f="name" placeholder="Ex.: Quarto do casal"`, r.name)}</label>
      <label class="field" style="max-width:84px"><span class="flabel">Qtd.</span>${inp(`data-room="${i}" data-f="count" data-num inputmode="numeric"`, r.count ?? 1)}</label>
      <button type="button" class="iconbtn" data-act="delRoom" data-room="${i}" aria-label="Remover ambiente" style="color:var(--bad)">${icon('trash')}</button>
    </div>
    <div class="seg"><button type="button" class="${!manual ? 'on' : ''}" data-act="mode" data-mode="measure" data-room="${i}">Calcular medidas</button><button type="button" class="${manual ? 'on' : ''}" data-act="mode" data-mode="manual" data-room="${i}">Já tenho a área</button></div>
    ${manual ? `<label class="field"><span class="flabel">Área total do ambiente</span><span class="finput has-suffix">${inp(`data-room="${i}" data-f="manualArea" data-num inputmode="decimal" placeholder="0,00"`, toInput(r.manualArea))}<i class="fx sfx">m²</i></span></label>` : `
    <div class="calc" data-room="${i}">
      <div class="calc-in">
        <label class="field"><span class="flabel">Comprimento ou largura</span><span class="finput has-suffix"><input data-calc="len" inputmode="decimal" enterkeyhint="next" placeholder="0,00" autocomplete="off"><i class="fx sfx">m</i></span></label>
        <span class="calc-x" aria-hidden="true">×</span>
        <label class="field"><span class="flabel">Altura</span><span class="finput has-suffix"><input data-calc="h" inputmode="decimal" enterkeyhint="done" placeholder="0,00" value="${esc(toInput(lastH))}" autocomplete="off"><i class="fx sfx">m</i></span></label>
        <label class="field calc-q"><span class="flabel">Vezes</span><input data-calc="qty" inputmode="numeric" value="1" autocomplete="off"></label>
      </div>
      <div class="calc-prev" data-out="calcprev">Digite a medida e a altura</div>
      <div class="calc-btns">
        <button type="button" class="btn primary" data-act="calcAdd" data-room="${i}">${icon('plus')} Somar</button>
        <button type="button" class="btn danger" data-act="calcSub" data-room="${i}">− Descontar</button>
      </div>
      <div class="presets"><span class="muted small">Descontar rápido:</span>
        <button type="button" class="chip" data-act="addDed" data-room="${i}" data-label="Porta" data-w="0.8" data-h="2.1">Porta 0,80×2,10</button>
        <button type="button" class="chip" data-act="addDed" data-room="${i}" data-label="Janela" data-w="1.2" data-h="1">Janela 1,20×1,00</button>
      </div>
      ${lines.length ? `<ol class="tape">${lines.join('')}</ol><p class="muted small" style="margin:0">Toque numa linha para corrigir.</p>` : '<p class="muted small" style="margin:0">A altura fica guardada: na próxima parede, digite só o comprimento e toque em Somar.</p>'}
      <details class="gen4"><summary class="muted small" style="cursor:pointer;padding:4px 0">Atalho: gerar as 4 paredes pelas medidas do cômodo</summary>
        <div class="fgrid three" style="margin-top:8px">
          <label class="field"><span class="flabel">Comprim.</span><input name="gC" inputmode="decimal" placeholder="4,00"></label>
          <label class="field"><span class="flabel">Largura</span><input name="gL" inputmode="decimal" placeholder="3,00"></label>
          <label class="field"><span class="flabel">Altura</span><input name="gH" inputmode="decimal" placeholder="2,80"></label>
        </div>
        <label class="check"><input type="checkbox" name="gT"> Incluir o teto como ambiente separado</label>
        <button type="button" class="btn secondary sm" data-act="gen4" data-room="${i}">Gerar paredes</button>
      </details>
    </div>`}
    <div class="totline" data-out="room-${i}"></div>
  </div>`;
}

function stepItems(q, { activeServices, ui }) {
  const rooms = q.rooms || [];
  const mt = measurementsTotal(rooms);
  const areaOpts = [];
  if (mt > 0) areaOpts.push({ v: mt, l: `Total medido: ${area(mt)}` });
  rooms.forEach(r => { const t = roomTotals(r).total; if (t > 0) areaOpts.push({ v: t, l: `${r.name || 'Ambiente'}: ${area(t)}` }); });
  const used = new Set(q.items.map(i => i.serviceId));
  const t = quoteTotals(q);
  const rows = [
    ...q.items.map((it, i) => {
      const u = UNITS[it.unit || 'm2'];
      const open = ui.open === `i${i}`;
      const missing = !(Number(it.qty) > 0) || !(Number(it.unitPrice) > 0);
      return `<div class="qrow">
        <span class="qn"><b>${esc(it.name || 'Serviço')}</b><small data-out="itemsub-${i}">${num(it.qty || 0)} ${esc(u.short)} × ${money(it.unitPrice || 0)}</small>${missing ? '<small style="color:#b03a28;font-weight:600">Falta quantidade ou valor</small>' : ''}</span>
        <span class="qv" data-out="item-${i}"></span>
        <button type="button" class="qe" data-act="toggle" data-key="i${i}" aria-expanded="${open}" aria-label="Editar ${esc(it.name)}">${icon(open ? 'check' : 'edit')}</button>
      </div>
      ${open ? `<div class="qedit">
        <label class="field"><span class="flabel">Nome do serviço / etapa</span>${inp(`data-item="${i}" data-f="name" placeholder="Ex.: Pintura da área externa"`, it.name || '')}</label>
        <label class="field"><span class="flabel">Como cobra</span><span class="finput select"><select data-item="${i}" data-f="unit">${Object.entries(UNITS).map(([k, x]) => `<option value="${k}" ${(it.unit || 'm2') === k ? 'selected' : ''}>${x.label}</option>`).join('')}</select></span></label>
        <label class="field"><span class="flabel">Descrição no PDF</span>${inp(`data-item="${i}" data-f="description"`, it.description || '')}</label>
        <div class="fgrid">
          <label class="field"><span class="flabel">${u.qtyLabel || (it.unit === 'vb' || it.unit === 'un' ? 'Quantidade' : `Metragem (${u.short})`)}</span><span class="finput has-suffix">${inp(`data-item="${i}" data-f="qty" data-num inputmode="decimal" placeholder="0,00"`, toInput(it.qty))}<i class="fx sfx">${u.short}</i></span></label>
          <label class="field"><span class="flabel">${u.priceLabel}</span><span class="finput has-prefix"><i class="fx">R$</i>${inp(`data-item="${i}" data-f="unitPrice" data-num inputmode="decimal" placeholder="0,00"`, toInput(it.unitPrice))}</span></label>
        </div>
        ${(it.unit || 'm2') === 'm2' && areaOpts.length ? `<label class="field"><span class="flabel">Usar metragem da medição</span><span class="finput select"><select data-usearea="${i}"><option value="">Escolher…</option>${areaOpts.map(o => `<option value="${o.v}">${esc(o.l)}</option>`).join('')}</select></span></label>` : ''}
        <button type="button" class="btn danger sm" data-act="delItem" data-item="${i}">${icon('trash')} Remover serviço</button>
      </div>` : ''}`;
    }),
    ...q.extras.map((x, i) => {
      const open = ui.open === `e${i}`;
      return `<div class="qrow">
        <span class="qn"><b>${esc(x.name || 'Serviço extra')}</b><small>Adicional</small></span>
        <span class="qv" data-out="extra-${i}">${money(x.value || 0)}</span>
        <button type="button" class="qe" data-act="toggle" data-key="e${i}" aria-expanded="${open}" aria-label="Editar extra">${icon(open ? 'check' : 'edit')}</button>
      </div>
      ${open ? `<div class="qedit">
        <label class="field"><span class="flabel">Descrição</span>${inp(`data-extra="${i}" data-f="name" placeholder="Ex.: Correção de trinca"`, x.name)}</label>
        <label class="field"><span class="flabel">Valor</span><span class="finput has-prefix"><i class="fx">R$</i>${inp(`data-extra="${i}" data-f="value" data-num inputmode="decimal" placeholder="0,00"`, toInput(x.value))}</span></label>
        <button type="button" class="btn danger sm" data-act="delExtra" data-extra="${i}">${icon('trash')} Remover extra</button>
      </div>` : ''}`;
    }),
  ];
  return `
  <div class="note">Cada serviço é uma <b>etapa</b>: cobre por <b>m²</b>, por <b>diária</b>, por <b>unidade</b> (banco, mesa…) ou <b>valor fechado</b>. Só <b>mão de obra</b>: os materiais ficam por conta do cliente. Toque no lápis para ajustar.</div>
  <h3 style="margin:2px 0 -4px">Serviços e metragens</h3>
  ${rows.length ? `<div class="qrows">${rows.join('')}</div>` : '<div class="card flat muted small">Nenhum serviço ainda. Escolha abaixo.</div>'}
  <label class="addsvc" for="addSvc">${icon('plus')}<span>Adicionar serviço</span>
    <select id="addSvc" aria-label="Adicionar serviço da tabela"><option value="">Adicionar serviço</option>${activeServices.map(s => `<option value="${s.id}">${esc(s.name)}${Number(s.price) > 0 ? ` — ${money(s.price)}/${UNITS[s.unit || 'm2'].short}` : ' — sem preço'}${used.has(s.id) ? ' (já incluído)' : ''}</option>`).join('')}</select></label>
  <div class="btns">
    <button type="button" class="btn secondary sm" data-act="addStage">${icon('plus')} Etapa / serviço livre</button>
    <button type="button" class="btn secondary sm" data-act="addExtra">${icon('plus')} Serviço extra</button>
    <a class="btn ghost sm" href="#/servicos">${icon('ruler')} Tabela de preços</a>
  </div>
  <div class="row" style="border:0"><span>Área total</span><span data-out="tarea"><b>${area(t.totalArea)}</b></span></div>
  <div class="mo-card"><span>Valor da mão de obra</span><b data-out="tmo">${money(t.subtotal)}</b></div>`;
}

function seg(k, value, opts) {
  return `<div class="seg">${opts.map(([v, l]) => `<button type="button" data-act="seg" data-k="${k}" data-v="${v}" class="${value === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
}

function stepPayment(q, { settings }) {
  const d = q.discount || {}; const e = q.entry || {};
  return `
  <div class="card flat fgroup">
    <h3>Desconto</h3>
    <div class="inline">${seg('discount.type', d.type || 'percent', [['percent', '%'], ['value', 'R$']])}
      <label class="field"><span class="flabel">Valor do desconto</span>${inp('data-k="discount.value" data-num inputmode="decimal" placeholder="0"', toInput(d.value))}</label></div>
  </div>
  <div class="card flat fgroup">
    <h3>Entrada e parcelamento</h3>
    <div class="inline">${seg('entry.type', e.type || 'percent', [['percent', '%'], ['value', 'R$']])}
      <label class="field"><span class="flabel">Entrada</span>${inp('data-k="entry.value" data-num inputmode="decimal" placeholder="0"', toInput(e.value))}</label></div>
    <label class="field"><span class="flabel">Restante dividido em</span><span class="finput select"><select data-k="installments" data-num>${Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${Number(q.installments) === i + 1 ? 'selected' : ''}>${i === 0 ? '1 vez (na entrega)' : `${i + 1} parcelas`}</option>`).join('')}</select></span></label>
    <label class="field"><span class="flabel">Pagamento por etapa (opcional)</span><textarea data-k="stagePayment" rows="2" placeholder="Ex.: entrada no início, metade na conclusão das paredes, restante na entrega">${esc(q.stagePayment || '')}</textarea></label>
  </div>
  <div class="card flat fgroup">
    <h3>Formas de pagamento aceitas</h3>
    ${(settings.paymentMethods || []).map(m => `<label class="check"><input type="checkbox" data-pm="${esc(m)}" ${(q.paymentMethods || []).includes(m) ? 'checked' : ''}> ${esc(m)}</label>`).join('')}
  </div>
  <div class="card" data-out="paysum"></div>`;
}

function paySummary(q, t) {
  return `<h3>Resumo</h3>
    <div class="row"><span>Serviços</span><span class="num">${money(t.servicesTotal)}</span></div>
    ${t.extrasTotal ? `<div class="row"><span>Extras</span><span class="num">${money(t.extrasTotal)}</span></div>` : ''}
    ${t.discount ? `<div class="row"><span>Desconto</span><span class="num neg">− ${money(t.discount)}</span></div>` : ''}
    <div class="row"><span><b>Valor final (mão de obra)</b></span><span class="goldtxt"><b>${money(t.final)}</b></span></div>
    ${t.entry ? `<div class="row"><span>Entrada</span><span class="num">${money(t.entry)}</span></div>` : ''}
    ${t.entry || t.installments > 1 ? `<div class="row"><span>Restante</span><span class="num">${t.installments > 1 ? `${t.installments}× de ${money(t.installmentValue)}` : money(t.remaining)}</span></div>` : ''}`;
}

export function cardPreview(final, settings) {
  const c = settings.card || {};
  const opts = cardOptions(final, c.rates, c.max);
  return `<div class="cardgrid">${opts.map(o => `<div>${o.n === 1 ? 'À vista' : `${o.n}x de`}<b>${money(o.n === 1 ? o.total : o.installment)}</b></div>`).join('')}</div>`;
}

function stepTerms(q) {
  return `
  <div class="card flat fgroup">
    <h3>Prazo e validade</h3>
    <div class="fgrid">
      <label class="field"><span class="flabel">Data de início</span>${inp('type="date" data-k="startDate"', q.startDate || '')}</label>
      <label class="field"><span class="flabel">Validade (dias)</span>${inp('data-k="validityDays" data-num inputmode="numeric"', q.validityDays ?? 15)}</label>
    </div>
    <label class="field"><span class="flabel">Prazo estimado</span>${inp('data-k="duration" placeholder="Ex.: 8 dias úteis"', q.duration || '')}</label>
  </div>
  <div class="card flat fgroup">
    <h3>Condições do PDF</h3>
    <label class="field"><span class="flabel">Serviços incluídos</span><textarea data-k="included" rows="2">${esc(q.included || '')}</textarea></label>
    <label class="field"><span class="flabel">Preparação das superfícies</span><textarea data-k="preparation" rows="2">${esc(q.preparation || '')}</textarea></label>
    <label class="field"><span class="flabel">Condições comerciais</span><textarea data-k="terms" rows="4">${esc(q.terms || '')}</textarea></label>
    <label class="field"><span class="flabel">Observações</span><textarea data-k="notes" rows="3" placeholder="Cores, horários, detalhes combinados…">${esc(q.notes || '')}</textarea></label>
  </div>`;
}

// ======================= ETAPAS =======================
function stagesCard(q) {
  const steps = [...(q.items || []).map((it, i) => ({ it, i, kind: 'i', value: itemTotal(it), sub: `${num(it.qty || 0)} ${UNITS[it.unit || 'm2'].short} × ${money(it.unitPrice || 0)}` })),
    ...(q.extras || []).map((it, i) => ({ it, i, kind: 'x', value: Number(it.value) || 0, sub: 'Extra' }))];
  if (!steps.length) return '';
  const p = quoteProgress(q);
  const when = ts => (ts ? ` ${dateBR(new Date(ts - new Date(ts).getTimezoneOffset() * 60000).toISOString().slice(0, 10)).slice(0, 5)}` : '');
  return `<div class="card">
      <h3>Etapas do serviço</h3>
      <p class="muted small" style="margin:0 0 8px">${p.done} de ${p.total} concluída(s) · Pago ${money(p.paid)} · <b>Falta ${money(p.remaining)}</b></p>
      ${steps.map(({ it, i, kind, value, sub }) => `<div class="stage" style="padding:10px 0;border-top:1px solid var(--line, rgba(0,0,0,.08))">
        <div style="display:flex;justify-content:space-between;gap:8px"><span><b>${esc(it.name || 'Etapa')}</b><br><small class="muted">${esc(sub)}</small></span><b class="num">${money(value)}</b></div>
        <div class="chips wrap" style="margin-top:6px">
          <button type="button" class="chip ${it.doneAt ? 'on' : ''}" data-a="stage" data-f="done" data-kind="${kind}" data-idx="${i}" aria-pressed="${!!it.doneAt}">${it.doneAt ? `✓ Concluída${when(it.doneAt)}` : 'Marcar concluída'}</button>
          <button type="button" class="chip ${it.paidAt ? 'on' : ''}" data-a="stage" data-f="paid" data-kind="${kind}" data-idx="${i}" aria-pressed="${!!it.paidAt}">${it.paidAt ? `✓ Paga${when(it.paidAt)}` : 'Marcar paga'}</button>
        </div>
      </div>`).join('')}
      <p class="muted small" style="margin:6px 0 0">Toque de novo para desmarcar.</p>
    </div>`;
}

// ======================= DETALHE =======================
export async function detailView({ params, go }) {
  const q = await get('quotes', params.id);
  if (!q) return { title: 'Orçamento', html: `<div class="page">${empty('doc', 'Orçamento não encontrado', 'Ele pode ter sido excluído.')}</div>`, back: '#/orcamentos' };
  const [client, settings, jobs] = await Promise.all([get('clients', q.clientId), getSettings(), list('jobs')]);
  const t = quoteTotals(q);
  const st = quoteStatus(q.status);
  const job = jobs.find(j => j.quoteId === q.id);
  const addr = [q.workAddress?.address, q.workAddress?.district, q.workAddress?.city].filter(Boolean).join(', ');
  const validUntil = addDays(q.date, q.validityDays || 0);
  const expired = q.status === 'enviado' && validUntil < today();

  const html = `<div class="page">
    <div class="card">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div><div class="muted small">Orçamento nº ${pad(q.number)} · ${dateBR(q.date)}</div><h2 style="font-size:24px;margin-top:2px">${esc(client?.name || 'Cliente excluído')}</h2><div class="muted small">${esc(addr)}</div></div>
        ${pill(st.label, st.tone)}
      </div>
      ${expired ? `<div class="banner" style="margin-top:10px">${icon('calendar')}<span>Validade venceu em ${dateBR(validUntil)}.</span></div>` : ''}
      <div class="totline"><span>Valor final da mão de obra</span><b>${money(t.final)}</b></div>
    </div>

    <div class="sendbox">
      <button class="btn wa block big" data-a="wa" disabled>${icon('wa')} <span data-pdflabel>Preparando PDF…</span></button>
      <p class="muted small" style="margin:0;text-align:center">${canShareFiles() ? 'Abre o WhatsApp com o PDF e a mensagem prontos. Você escolhe o contato e envia.' : 'Neste aparelho o PDF é baixado e o WhatsApp abre com a mensagem: anexe o arquivo baixado.'}</p>
      <div class="btns three">
        <button class="btn secondary sm" data-a="view" disabled>${icon('eye')} Ver PDF</button>
        <button class="btn secondary sm" data-a="download" disabled>${icon('download')} Baixar</button>
        <a class="btn secondary sm" href="#/mensagens?cliente=${q.clientId}&orcamento=${q.id}&modelo=envio">${icon('chat')} Mensagem</a>
      </div>
    </div>

    <div class="card">
      <h3>Status</h3>
      <div class="statusgrid">${QUOTE_STATUS.map(s => `<button class="chip ${q.status === s.key ? 'on' : ''}" data-status="${s.key}">${s.label}</button>`).join('')}</div>
      ${q.status === 'aprovado' ? (job ? `<div class="btns" style="margin-top:12px"><a class="btn secondary" href="#/obras/${job.id}">${icon('roller')} Ver obra</a><a class="btn primary" href="#/financeiro/novo?tipo=in&obra=${job.id}">${icon('cash')} Registrar pagamento</a></div>` : `<button class="btn primary block" style="margin-top:12px" data-a="job">${icon('roller')} Criar obra a partir deste orçamento</button>`) : ''}
    </div>

    ${stagesCard(q)}

    <div class="paper" style="padding:14px 16px">
      <h3 style="color:var(--navy);margin-bottom:6px">Serviços</h3>
      ${q.items.map(it => `<div class="row"><span>${esc(it.name)}<br><small>${num(it.qty)} ${esc(UNITS[it.unit || 'm2'].short)} × ${money(it.unitPrice)}</small></span><span class="num">${money(itemTotal(it))}</span></div>`).join('')}
      ${q.extras.map(x => `<div class="row"><span>${esc(x.name)} <small>(extra)</small></span><span class="num">${money(x.value)}</span></div>`).join('')}
      <div class="row"><span>Área total</span><span>${area(t.totalArea)}</span></div>
      ${t.discount ? `<div class="row"><span>Desconto</span><span class="num" style="color:#b03a28">− ${money(t.discount)}</span></div>` : ''}
      <div class="row"><span><b>Valor final</b></span><span><b>${money(t.final)}</b></span></div>
      ${t.entry ? `<div class="row"><span>Entrada</span><span>${money(t.entry)}</span></div>` : ''}
      ${t.installments > 1 ? `<div class="row"><span>Restante</span><span>${t.installments}× de ${money(t.installmentValue)}</span></div>` : ''}
      <div class="row"><span>Início</span><span>${dateBR(q.startDate) || 'A combinar'}</span></div>
      <div class="row"><span>Prazo</span><span>${esc(q.duration || 'A combinar')}</span></div>
      <div class="row"><span>Validade</span><span>${q.validityDays} dias (até ${dateBR(validUntil)})</span></div>
    </div>

    <a class="btn ghost block" href="#/cartao?valor=${t.final}">${icon('cash')} Simular no cartão (só para você)</a>

    <div class="btns three">
      <a class="btn ghost sm" href="#/orcamentos/${q.id}/editar">${icon('edit')} Editar</a>
      <button class="btn ghost sm" data-a="dup">${icon('copyall')} Duplicar</button>
      <button class="btn danger sm" data-a="del">${icon('trash')} Excluir</button>
    </div>
  </div>`;

  return {
    title: `Orçamento ${pad(q.number)}`, html, back: '#/orcamentos', tab: 'orcamentos',
    mount(root) {
      // O PDF é preparado logo ao abrir: assim o "Enviar" abre o WhatsApp na hora (o iPhone exige isso).
      let pdfFile = null;
      let busy = false;
      const enable = on => root.querySelectorAll('[data-a="wa"],[data-a="view"],[data-a="download"]').forEach(x => { x.disabled = !on; });
      const prepare = async () => {
        if (!client) { root.querySelector('[data-pdflabel]').textContent = 'Cliente excluído: sem PDF'; return; }
        try {
          const blob = await quotePdf(q, client, settings);
          pdfFile = new File([blob], pdfFilename(q, client), { type: 'application/pdf' });
          if (!root.isConnected) return;
          root.querySelector('[data-pdflabel]').textContent = 'Enviar PDF no WhatsApp';
          enable(true);
        } catch (err) {
          console.error(err);
          root.querySelector('[data-pdflabel]').textContent = 'Erro ao gerar o PDF';
          toast('Não foi possível gerar o PDF: ' + err.message, 'error');
        }
      };
      prepare();

      const message = async () => {
        const [movements] = await Promise.all([list('movements')]);
        const data = messageData({ s: settings, client, quote: q, job, movements, helpers: { quoteTotals, jobBalance, money, dateBR, addDays } });
        return fillTemplate(TEMPLATES.find(x => x.key === 'envio').text, data);
      };
      let msgText = '';
      message().then(t => { msgText = t; });

      const markSent = async () => {
        if (q.status !== 'rascunho') return;
        const ok = await confirmDialog({ title: 'Marcar como enviado?', message: 'Assim ele entra na contagem de orçamentos enviados.', confirmText: 'Marcar enviado', cancelText: 'Agora não' });
        if (ok) { q.status = 'enviado'; q.sentAt = Date.now(); await save('quotes', q, `Orçamento nº ${pad(q.number)} enviado para ${client?.name}`); go(location.hash, { replace: true }); }
      };
      const sendWa = async () => {
        if (!pdfFile) return;
        // copia o texto antes (se o WhatsApp não colocar a mensagem junto, é só colar)
        copyText(msgText);
        if (canShareFiles()) {
          const r = await shareNow(pdfFile, { title: `Orçamento ${settings.companyName}`, text: msgText });
          if (r === 'cancelled') return;
          if (r === 'blocked') { toast('Toque de novo em Enviar.', 'warn'); return; }
          if (r === 'shared') toast('Mensagem também copiada: se precisar, cole no WhatsApp.');
        } else {
          downloadBlob(pdfFile, pdfFile.name);
          openExternal(`https://wa.me/${waNumber(client?.whatsapp || client?.phone)}?text=${encodeURIComponent(msgText)}`);
          toast('PDF baixado. No WhatsApp, anexe o arquivo e envie.');
        }
        await markSent();
      };

      let stageBusy = false; // evita lançar a mesma etapa duas vezes com toque duplo
      root.addEventListener('click', async e => {
        const b = e.target.closest('[data-a],[data-status]');
        if (!b || b.disabled) return;
        if (b.dataset.a === 'wa') { sendWa(); return; }
        if (b.dataset.a === 'stage') {
          if (stageBusy) return;
          stageBusy = true;
          setTimeout(() => { stageBusy = false; }, 1500);
          const lst = b.dataset.kind === 'x' ? q.extras : q.items;
          const it = lst[+b.dataset.idx]; if (!it) return;
          const f = b.dataset.f === 'paid' ? 'paidAt' : 'doneAt';
          if (f === 'paidAt') {
            const idx = +b.dataset.idx;
            if (!it.paidAt) {
              // etapa paga vira lançamento em Recebidos, com cliente, orçamento e obra
              const mv = await createStageMovement(q, b.dataset.kind, idx, job);
              it.paidAt = Date.now(); it.paidMovementId = mv.id;
              await save('quotes', q, `Recebido ${money(mv.amount)} · ${client?.name || ''} (etapa ${it.name || ''}, orçamento nº ${pad(q.number)})`);
              toast(`${money(mv.amount)} lançado em Recebidos`);
            } else {
              const ok = await confirmDialog({ title: 'Desmarcar pagamento?', message: `O valor desta etapa sai de Recebidos e volta para "a receber".`, confirmText: 'Desmarcar', danger: true });
              if (!ok) return;
              if (it.paidMovementId) await remove('movements', it.paidMovementId);
              it.paidAt = null; it.paidMovementId = null;
              await save('quotes', q, `Orçamento nº ${pad(q.number)}: ${it.name || 'etapa'} desmarcada como paga`);
            }
            go(location.hash, { replace: true });
            return;
          }
          it[f] = it[f] ? null : Date.now();
          await save('quotes', q, `Orçamento nº ${pad(q.number)}: ${it.name || 'etapa'} ${it[f] ? 'concluída' : 'reaberta'}`);
          go(location.hash, { replace: true });
          return;
        }
        if (b.dataset.a === 'view') {
          pdfViewer(pdfFile, `<button class="btn wa sm" data-v="wa">${icon('wa')} Enviar</button>`, (wrap, close) => {
            wrap.querySelector('[data-v="wa"]').addEventListener('click', () => { close(); sendWa(); });
          });
          return;
        }
        if (b.dataset.a === 'download') { downloadBlob(pdfFile, pdfFile.name); toast('PDF baixado'); return; }
        if (busy) return;
        busy = true;
        try {
        if (b.dataset.status) {
          const ns = b.dataset.status;
          if (ns === q.status) return;
          q.status = ns;
          if (ns === 'enviado' && !q.sentAt) q.sentAt = Date.now();
          if (ns === 'aprovado') q.approvedAt = Date.now();
          await save('quotes', q, `Orçamento nº ${pad(q.number)}: ${quoteStatus(ns).label.toLowerCase()}`);
          toast(`Status: ${quoteStatus(ns).label}`);
          go(location.hash, { replace: true });
          return;
        }
        const a = b.dataset.a;
        if (a === 'job') {
          const j = newJob();
          Object.assign(j, {
            clientId: q.clientId, quoteId: q.id, address: addr,
            services: [...q.items.map(i => i.name), ...q.extras.map(x => x.name)].join(', '),
            area: t.totalArea, value: t.final, startDate: q.startDate || '', status: q.startDate ? 'agendado' : 'aprovado',
            notes: q.notes || '',
          });
          const rec = await save('jobs', j, `Obra criada: ${client?.name || ''}`);
          for (const m of (await list('movements')).filter(m => m.quoteId === q.id && !m.jobId)) await save('movements', { ...m, jobId: rec.id });
          toast('Obra criada');
          go(`#/obras/${rec.id}`);
        } else if (a === 'dup') {
          const copy = structuredClone(q);
          delete copy.id; delete copy.createdAt; delete copy.sentAt; delete copy.approvedAt;
          copy.number = await nextQuoteNumber(); copy.status = 'rascunho'; copy.date = today();
          const rec = await save('quotes', copy, `Orçamento nº ${pad(copy.number)} criado (cópia do ${pad(q.number)})`);
          toast(`Cópia criada: nº ${pad(copy.number)}`);
          go(`#/orcamentos/${rec.id}/editar`);
        } else if (a === 'del') {
          const ok = await confirmDialog({ title: `Excluir orçamento nº ${pad(q.number)}?`, message: job ? 'A obra criada a partir dele continua existindo.' : 'Essa ação não pode ser desfeita.', confirmText: 'Excluir', danger: true });
          if (!ok) return;
          await remove('quotes', q.id, `Orçamento nº ${pad(q.number)} excluído`);
          toast('Orçamento excluído');
          go('#/orcamentos', { replace: true });
        }
        } finally { busy = false; }
      });
    },
  };
}
