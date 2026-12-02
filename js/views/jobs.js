import { list, get, save, remove, loadAll, newJob, DEFAULT_CHECKLIST } from '../store.js';
import { db } from '../db.js';
import { JOB_STATUS, jobStatus, jobBalance } from '../calc.js';
import { esc, money, dateBR, parseNum, toInput, normalize, area, waNumber } from '../format.js';
import { icon, onSubmit, field, textarea, select, empty, pill, formData, setError, clearErrors, confirmDialog, toast, viewer, actionSheet, shareNow } from '../ui.js';
import { addPhotos, photosOf, STAGES } from '../photos.js';
import { houseThumb } from '../brand.js';

export async function listView({ query }) {
  const [{ jobs, clients }, photos] = await Promise.all([loadAll(), db.all('photos')]);
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  // capa da obra: foto de "depois", senão "durante", senão "antes"
  const order = { depois: 3, durante: 2, antes: 1 };
  const cover = new Map();
  for (const p of photos.sort((a, b) => (order[a.stage] || 0) - (order[b.stage] || 0) || a.createdAt - b.createdAt)) if (p.jobId) cover.set(p.jobId, p.thumb);
  const rows = jobs.sort((a, b) => (b.startDate || '').localeCompare(a.startDate || '') || (b.createdAt || 0) - (a.createdAt || 0));
  const groups = [
    ['', 'Todas'],
    ['ativas', 'Ativas'],
    ['andamento', 'Em andamento'],
    ['agendado', 'Agendadas'],
    ['aguardando_pagamento', 'A receber'],
    ['concluidas', 'Concluídas'],
    ['cancelado', 'Canceladas'],
  ];
  const match = (j, g) => !g || (g === 'ativas' ? ['aprovado', 'agendado', 'andamento'].includes(j.status) : g === 'concluidas' ? ['concluido', 'recebido'].includes(j.status) : j.status === g);
  const html = `<div class="page">
    <div class="searchbox">${icon('search')}<input id="q" type="search" placeholder="Buscar por cliente ou endereço" aria-label="Buscar obra" autocomplete="off"></div>
    <div class="chips">${groups.map(([k, l]) => `<button class="chip ${(query.g || '') === k ? 'on' : ''}" data-g="${k}">${l} (${rows.filter(j => match(j, k)).length})</button>`).join('')}</div>
    <div id="list" class="list"></div>
  </div>`;
  return {
    title: 'Obras', html,
    action: `<a class="iconbtn" href="#/obras/nova" aria-label="Nova obra">${icon('plus')}</a>`,
    mount(root) {
      let g = query.g || '';
      const input = root.querySelector('#q');
      const draw = () => {
        const term = normalize(input.value.trim());
        const r = rows.filter(j => match(j, g) && (!term || normalize(byId[j.clientId]?.name).includes(term) || normalize(j.address).includes(term)));
        root.querySelector('#list').innerHTML = r.length ? r.map((j, idx) => {
          const st = jobStatus(j.status);
          const done = (j.checklist || []).filter(c => c.done).length, total = (j.checklist || []).length || 1;
          const pc = Math.round(done / total * 100);
          const ph = cover.get(j.id);
          return `<a class="item photo-item" href="#/obras/${j.id}">
            <span class="thumb">${ph ? `<img src="${ph}" alt="" loading="lazy">` : houseThumb(idx)}</span>
            <span class="main">
              <span class="t">${esc(byId[j.clientId]?.name || 'Cliente excluído')}</span>
              <span class="s">${esc(j.services || '')}${j.startDate ? ' · ' + dateBR(j.startDate) : ''}</span>
              <span>${pill(st.label, st.tone)}</span>
              <span class="progress-row"><span class="progress" aria-label="Checklist ${done} de ${total}"><i style="width:${pc}%"></i></span><span class="pct">${pc}%</span></span>
            </span>
            ${icon('chev', 'chev')}</a>`;
        }).join('') : (rows.length ? empty('search', 'Nenhuma obra aqui', 'Mude o filtro ou a busca.') : empty('roller', 'Nenhuma obra ainda', 'Crie uma obra direto ou a partir de um orçamento aprovado.'));
      };
      input.addEventListener('input', draw);
      root.querySelectorAll('[data-g]').forEach(b => b.addEventListener('click', () => { g = b.dataset.g; root.querySelectorAll('[data-g]').forEach(x => x.classList.toggle('on', x === b)); draw(); }));
      draw();
    },
  };
}

export async function formView({ params, query, go, setDirty }) {
  const isEdit = !!params.id;
  const j = isEdit ? await get('jobs', params.id) : newJob();
  if (isEdit && !j) return { title: 'Obra', html: `<div class="page">${empty('roller', 'Obra não encontrada', '')}</div>`, back: '#/obras' };
  const clients = (await list('clients')).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  if (!isEdit && query.cliente) {
    j.clientId = query.cliente;
    const c = clients.find(x => x.id === query.cliente);
    if (c) j.address = [c.address, c.district, c.city].filter(Boolean).join(', ');
  }

  const html = `<div class="page"><form id="f" novalidate>
    <div class="card flat fgroup">
      ${clients.length ? select({ label: 'Cliente', name: 'clientId', value: j.clientId, required: true, options: [{ value: '', label: 'Escolha…' }, ...clients.map(c => ({ value: c.id, label: c.name }))] }) : `<p class="muted">Cadastre um cliente antes de criar a obra.</p>`}
      <a class="small goldtxt" href="#/clientes/novo?voltar=${encodeURIComponent('#/obras/nova?cliente={id}')}">+ Cadastrar novo cliente</a>
      ${field({ label: 'Endereço da obra', name: 'address', value: j.address })}
      ${textarea({ label: 'Serviços contratados', name: 'services', value: j.services, rows: 2, placeholder: 'Ex.: Pintura interna, selador' })}
      <div class="fgrid">
        ${field({ label: 'Metragem', name: 'area', value: toInput(j.area), inputmode: 'decimal', suffix: 'm²' })}
        ${field({ label: 'Valor total', name: 'value', value: toInput(j.value), inputmode: 'decimal', prefix: 'R$', required: true })}
      </div>
      <div class="fgrid">
        ${field({ label: 'Data de início', name: 'startDate', value: j.startDate, type: 'date' })}
        ${field({ label: 'Previsão de conclusão', name: 'endDate', value: j.endDate, type: 'date' })}
      </div>
      ${select({ label: 'Status', name: 'status', value: j.status, options: JOB_STATUS.map(s => ({ value: s.key, label: s.label })) })}
      ${textarea({ label: 'Observações', name: 'notes', value: j.notes, rows: 3 })}
    </div>
    <div class="formbar">
      ${isEdit ? `<button type="button" class="btn danger" id="del" aria-label="Excluir obra">${icon('trash')}</button>` : ''}
      <button class="btn primary" type="submit">${icon('check')} Salvar obra</button>
    </div>
  </form></div>`;

  return {
    title: isEdit ? 'Editar obra' : 'Nova obra', html, back: true, tab: 'obras',
    mount(root) {
      const f = root.querySelector('#f');
      f.addEventListener('input', () => setDirty(true));
      f.clientId?.addEventListener('change', () => {
        const c = clients.find(x => x.id === f.clientId.value);
        if (c && !f.address.value) f.address.value = [c.address, c.district, c.city].filter(Boolean).join(', ');
      });
      onSubmit(f, async () => {
        clearErrors(f);
        const d = formData(f);
        if (!d.clientId) return setError(f, 'clientId', 'Escolha o cliente.');
        const value = parseNum(d.value);
        if (!Number.isFinite(value) || value < 0) return setError(f, 'value', 'Informe o valor total da obra.');
        const ar = d.area === '' ? '' : parseNum(d.area);
        if (d.area !== '' && !Number.isFinite(ar)) return setError(f, 'area', 'Metragem inválida.');
        if (d.startDate && d.endDate && d.endDate < d.startDate) return setError(f, 'endDate', 'A conclusão não pode ser antes do início.');
        const cname = clients.find(c => c.id === d.clientId)?.name || '';
        const statusChanged = isEdit && j.status !== d.status;
        const rec = await save('jobs', { ...j, ...d, value, area: ar, checklist: j.checklist?.length ? j.checklist : DEFAULT_CHECKLIST.map(label => ({ label, done: false, doneAt: null })) },
          isEdit ? (statusChanged ? `Obra de ${cname}: ${jobStatus(d.status).label.toLowerCase()}` : `Obra atualizada: ${cname}`) : `Nova obra: ${cname}`);
        setDirty(false);
        toast('Obra salva');
        go(`#/obras/${rec.id}`, { replace: true });
      });
      root.querySelector('#del')?.addEventListener('click', () => deleteJob(j, go, setDirty));
    },
  };
}

async function deleteJob(j, go, setDirty) {
  const [movements, photos] = await Promise.all([list('movements'), photosOf(j.id)]);
  const linked = movements.filter(m => m.jobId === j.id);
  const ok = await confirmDialog({
    title: 'Excluir obra?',
    message: `Serão excluídas também ${photos.length} foto(s) desta obra.${linked.length ? `\nOs ${linked.length} lançamento(s) financeiros continuam no Financeiro, sem vínculo com a obra.` : ''}\nEssa ação não pode ser desfeita.`,
    confirmText: 'Excluir obra', danger: true,
  });
  if (!ok) return;
  for (const p of photos) await db.del('photos', p.id);
  for (const m of linked) await db.put('movements', { ...m, jobId: '' });
  await remove('jobs', j.id, 'Obra excluída');
  setDirty?.(false);
  toast('Obra excluída');
  go('#/obras', { replace: true });
}

export async function detailView({ params, go }) {
  const j = await get('jobs', params.id);
  if (!j) return { title: 'Obra', html: `<div class="page">${empty('roller', 'Obra não encontrada', 'Ela pode ter sido excluída.')}</div>`, back: '#/obras' };
  const [client, movements, photos, quote] = await Promise.all([get('clients', j.clientId), list('movements'), photosOf(j.id), j.quoteId ? get('quotes', j.quoteId) : null]);
  const bal = jobBalance(j, movements);
  const pays = movements.filter(m => m.jobId === j.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const wa = waNumber(client?.whatsapp || client?.phone);

  const html = `<div class="page">
    <div class="card">
      <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start">
        <div><div class="muted small">${esc(j.address || 'Endereço não informado')}</div><h2 style="font-size:24px;margin-top:2px">${esc(client?.name || 'Cliente excluído')}</h2></div>
        <span id="stPill">${pill(jobStatus(j.status).label, jobStatus(j.status).tone)}</span>
      </div>
      <div class="row"><span>Serviços</span><span>${esc(j.services || '—')}</span></div>
      <div class="row"><span>Metragem</span><span>${j.area ? area(j.area) : '—'}</span></div>
      <div class="row"><span>Início</span><span>${dateBR(j.startDate) || '—'}</span></div>
      <div class="row"><span>Previsão de conclusão</span><span>${dateBR(j.endDate) || '—'}</span></div>
      ${quote ? `<div class="row"><span>Orçamento</span><span><a class="goldtxt" href="#/orcamentos/${quote.id}">Nº ${String(quote.number).padStart(4, '0')}</a></span></div>` : ''}
      ${j.notes ? `<div class="row"><span>Observações</span><span style="white-space:pre-line">${esc(j.notes)}</span></div>` : ''}
      <button class="btn secondary block" id="chgStatus" style="margin-top:10px">Mudar status</button>
    </div>

    <div class="card card-gold">
      <div class="money3">
        <div><span class="muted">Valor da obra</span><b>${money(bal.value)}</b></div>
        <div><span class="muted">Recebido</span><b>${money(bal.received)}</b></div>
        <div><span class="muted">Falta receber</span><b>${money(bal.balance)}</b></div>
      </div>
      <div class="progress" style="margin-top:10px;background:#0b1b3326"><i style="width:${bal.value ? Math.min(100, bal.received / bal.value * 100) : 0}%;background:var(--navy)"></i></div>
    </div>
    <div class="btns">
      <a class="btn primary" href="#/financeiro/novo?tipo=in&obra=${j.id}">${icon('cash')} Registrar pagamento</a>
      <a class="btn secondary" href="#/financeiro/novo?tipo=out&obra=${j.id}">${icon('wallet')} Lançar despesa</a>
    </div>
    ${pays.length ? `<div class="card">${pays.map(m => `<div class="row"><span>${dateBR(m.date)} · ${esc(m.description || m.category)}</span><a href="#/financeiro/${m.id}" class="num ${m.type === 'in' ? 'pos' : 'neg'}" style="text-decoration:none">${m.type === 'in' ? '+' : '−'} ${money(m.amount)}</a></div>`).join('')}</div>` : ''}

    <div class="sec-title"><h2>Checklist de execução</h2><span class="muted small" id="ckCount"></span></div>
    <div class="card"><div class="progress" style="margin-bottom:6px"><i id="ckBar"></i></div><div id="checklist"></div></div>

    <div class="sec-title"><h2>Fotos</h2></div>
    ${STAGES.map(s => `<div class="card flat fgroup"><h3 style="margin:0">${s.label} <small class="muted">(${photos.filter(p => p.stage === s.key).length})</small></h3>
      <div class="photos">
        ${photos.filter(p => p.stage === s.key).map(p => `<button class="photo" data-photo="${p.id}" aria-label="Abrir foto"><img src="${p.thumb}" alt="Foto ${s.label.toLowerCase()}" loading="lazy">${p.selected ? `<span class="star">${icon('star')}</span>` : ''}</button>`).join('')}
        <label class="addphoto">${icon('plus')}<span>Adicionar</span><input type="file" accept="image/*" multiple data-stage="${s.key}"></label>
      </div></div>`).join('')}

    <div class="btns three">
      <a class="btn ghost sm" href="#/obras/${j.id}/editar">${icon('edit')} Editar</a>
      <a class="btn ghost sm" href="#/mensagens?cliente=${j.clientId}&obra=${j.id}">${icon('chat')} Mensagem</a>
      <button class="btn danger sm" id="del">${icon('trash')} Excluir</button>
    </div>
  </div>`;

  return {
    title: 'Obra', html, back: '#/obras', tab: 'obras',
    action: `<a class="iconbtn" href="#/obras/${j.id}/editar" aria-label="Editar obra">${icon('edit')}</a>`,
    mount(root) {
      const drawChecklist = () => {
        const done = j.checklist.filter(c => c.done).length;
        root.querySelector('#ckCount').textContent = `${done} de ${j.checklist.length}`;
        root.querySelector('#ckBar').style.width = `${Math.round(done / (j.checklist.length || 1) * 100)}%`;
        root.querySelector('#checklist').innerHTML = j.checklist.map((c, i) => `<button class="checkitem ${c.done ? 'done' : ''}" data-ck="${i}" aria-pressed="${c.done}"><span class="box">${icon('check')}</span><span>${esc(c.label)}${c.done && c.doneAt ? `<small>Concluído em ${new Date(c.doneAt).toLocaleDateString('pt-BR')}</small>` : ''}</span></button>`).join('');
      };
      if (!j.checklist?.length) j.checklist = DEFAULT_CHECKLIST.map(label => ({ label, done: false, doneAt: null }));
      drawChecklist();
      root.querySelector('#checklist').addEventListener('click', async e => {
        const b = e.target.closest('[data-ck]'); if (!b) return;
        const c = j.checklist[+b.dataset.ck];
        c.done = !c.done; c.doneAt = c.done ? Date.now() : null;
        drawChecklist();
        await save('jobs', j, c.done ? `${client?.name || 'Obra'}: ${c.label.toLowerCase()} concluído` : null);
      });

      root.querySelector('#chgStatus').addEventListener('click', async () => {
        const k = await actionSheet('Status da obra', JOB_STATUS.map(s => ({ key: s.key, label: s.label, active: s.key === j.status })));
        if (!k || k === j.status) return;
        j.status = k;
        await save('jobs', j, `Obra de ${client?.name || ''}: ${jobStatus(k).label.toLowerCase()}`);
        toast(`Status: ${jobStatus(k).label}`);
        go(location.hash, { replace: true });
      });

      root.querySelectorAll('input[type=file][data-stage]').forEach(inp => inp.addEventListener('change', async () => {
        const files = [...inp.files]; if (!files.length) return;
        toast(`Salvando ${files.length} foto(s)…`);
        try {
          await addPhotos(files, { jobId: j.id, clientId: j.clientId, stage: inp.dataset.stage, serviceType: (j.services || '').split(',')[0].trim() });
          toast('Fotos salvas');
          go(location.hash, { replace: true });
        } catch (err) { toast(err.message, 'error'); }
      }));

      root.addEventListener('click', async e => {
        const b = e.target.closest('[data-photo]'); if (!b) return;
        const p = photos.find(x => x.id === b.dataset.photo); if (!p) return;
        openPhoto(p, () => go(location.hash, { replace: true }));
      });

      root.querySelector('#del').addEventListener('click', () => deleteJob(j, go));
    },
  };
}

export function openPhoto(p, onChange) {
  const url = p.blob ? URL.createObjectURL(p.blob) : p.thumb;
  viewer(`<div class="vbody"><div class="vslide"><img src="${url}" alt=""><p>${esc(STAGES.find(s => s.key === p.stage)?.label || '')}${p.serviceType ? ' · ' + esc(p.serviceType) : ''}</p></div></div>
    <div class="vbar">
      <button class="btn ${p.selected ? 'primary' : 'secondary'} sm" data-v="sel">${icon('star')} ${p.selected ? 'Selecionada' : 'Selecionar para mostrar'}</button>
      <button class="btn secondary sm" data-v="share">${icon('share')} Compartilhar</button>
      <button class="btn danger sm" data-v="del">${icon('trash')} Excluir</button>
    </div>`, (wrap, close) => {
    wrap.addEventListener('click', async e => {
      const b = e.target.closest('[data-v]'); if (!b) return;
      if (b.dataset.v === 'sel') {
        p.selected = !p.selected; await db.put('photos', p);
        toast(p.selected ? 'Foto selecionada para apresentação' : 'Foto removida da apresentação');
        close(); URL.revokeObjectURL(url); onChange?.();
      } else if (b.dataset.v === 'share') {
        if (p.blob) await shareNow(new File([p.blob], `foto-${p.stage}.jpg`, { type: 'image/jpeg' }), { title: 'Foto do serviço' });
      } else if (b.dataset.v === 'del') {
        if (await confirmDialog({ title: 'Excluir foto?', message: 'Essa ação não pode ser desfeita.', confirmText: 'Excluir', danger: true })) {
          await db.del('photos', p.id); toast('Foto excluída'); close(); URL.revokeObjectURL(url); onChange?.();
        }
      }
    });
  });
}
