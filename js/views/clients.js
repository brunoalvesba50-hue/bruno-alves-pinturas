import { list, get, save, remove, loadAll } from '../store.js';
import { quoteTotals, quoteProgress, quoteStatus, jobStatus } from '../calc.js';
import { esc, money, dateBR, digits, normalize, formatPhone, isPhone, waNumber, today } from '../format.js';
import { icon, onSubmit, field, textarea, empty, pill, formData, setError, clearErrors, confirmDialog, toast, openExternal } from '../ui.js';

const initials = n => String(n || '?').trim().split(/\s+/).slice(0, 2).map(p => p[0]).join('').toUpperCase();

export function pendingClientIds(quotes) {
  const approved = new Set(quotes.filter(q => q.status === 'aprovado').map(q => q.clientId));
  return new Set(quotes.filter(q => q.status === 'enviado' && !approved.has(q.clientId)).map(q => q.clientId));
}

export async function listView({ query }) {
  const { clients, quotes, jobs, movements } = await loadAll();
  const pending = pendingClientIds(quotes);
  // ativo = teve cadastro, orçamento, obra ou pagamento nos últimos 6 meses
  const limit = Date.now() - 182 * 86400000;
  const last = new Map();
  const touch = (id, ts) => { if (id && ts) last.set(id, Math.max(last.get(id) || 0, ts)); };
  clients.forEach(c => touch(c.id, c.createdAt));
  quotes.forEach(q => touch(q.clientId, q.updatedAt || q.createdAt));
  jobs.forEach(j => touch(j.clientId, j.updatedAt || j.createdAt));
  movements.forEach(m => touch(m.clientId, m.createdAt));
  const active = c => (last.get(c.id) || 0) >= limit;
  const sorted = clients.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const counts = { '': clients.length, ativos: clients.filter(active).length, inativos: clients.filter(c => !active(c)).length, pendentes: pending.size };
  const filters = [['', 'Todos'], ['ativos', 'Ativos'], ['inativos', 'Inativos'], ['pendentes', 'Sem aprovação']];
  const html = `<div class="page">
    <div class="searchbox">${icon('search')}<input id="q" type="search" placeholder="Buscar cliente por nome ou telefone" value="${esc(query.q || '')}" aria-label="Buscar cliente" autocomplete="off"></div>
    <div class="chips" role="tablist">${filters.map(([k, l]) => `<button class="chip ${(query.f || '') === k ? 'on' : ''}" data-f="${k}">${l} (${counts[k]})</button>`).join('')}</div>
    <div id="list" class="list"></div>
  </div>`;

  return {
    title: 'Clientes', html,
    action: `<a class="iconbtn" href="#/clientes/novo" aria-label="Novo cliente">${icon('plus')}</a>`,
    mount(root) {
      let filter = query.f || '';
      const input = root.querySelector('#q');
      const draw = () => {
        const term = normalize(input.value.trim());
        const dterm = digits(input.value);
        const rows = sorted.filter(c => {
          if (filter === 'pendentes' && !pending.has(c.id)) return false;
          if (filter === 'ativos' && !active(c)) return false;
          if (filter === 'inativos' && active(c)) return false;
          if (!term) return true;
          return normalize(c.name).includes(term) || (dterm.length >= 3 && (digits(c.phone).includes(dterm) || digits(c.whatsapp).includes(dterm)));
        });
        root.querySelector('#list').innerHTML = rows.length ? rows.map(c => {
          const phone = formatPhone(c.whatsapp || c.phone);
          const place = [c.district, c.city].filter(Boolean).join(' - ');
          return `<div class="item dark">
            <a class="avatar lg" href="#/clientes/${c.id}" aria-hidden="true" tabindex="-1">${esc(initials(c.name))}</a>
            <a class="main" href="#/clientes/${c.id}" style="text-decoration:none;color:inherit">
              <span class="t">${esc(c.name)}</span>
              <span class="meta">${icon('wa', 'wa')}${esc(phone || 'Sem telefone')}</span>
              ${place ? `<span class="meta">${icon('pin')}${esc(place)}</span>` : ''}
              ${pending.has(c.id) ? `<span>${pill('Orçamento aguardando', 'warn')}</span>` : ''}
            </a>
            ${waNumber(c.whatsapp || c.phone) ? `<button class="wabtn" data-wa="${waNumber(c.whatsapp || c.phone)}" aria-label="WhatsApp de ${esc(c.name)}">${icon('wa')}</button>` : ''}
            <a href="#/clientes/${c.id}" aria-label="Abrir ${esc(c.name)}" style="color:inherit">${icon('chev', 'chev')}</a>
          </div>`;
        }).join('')
          : (clients.length ? empty('search', 'Nenhum cliente encontrado', 'Tente outro nome, telefone ou filtro.')
            : empty('users', 'Nenhum cliente ainda', 'Cadastre seu primeiro cliente para montar orçamentos.', `<a class="btn primary" href="#/clientes/novo">${icon('plus')} Novo cliente</a>`));
      };
      input.addEventListener('input', draw);
      root.querySelectorAll('[data-f]').forEach(b => b.addEventListener('click', () => {
        filter = b.dataset.f;
        root.querySelectorAll('[data-f]').forEach(x => x.classList.toggle('on', x === b));
        draw();
      }));
      root.querySelector('#list').addEventListener('click', e => {
        const b = e.target.closest('[data-wa]');
        if (b) openExternal(`https://wa.me/${b.dataset.wa}`);
      });
      draw();
    },
  };
}

export async function formView({ params, query, go, setDirty }) {
  const isEdit = !!params.id;
  const c = isEdit ? await get('clients', params.id) : { name: '', phone: '', whatsapp: '', address: '', city: '', district: '', notes: '', registeredAt: today() };
  if (isEdit && !c) return { title: 'Cliente', html: `<div class="page">${empty('user', 'Cliente não encontrado', '')}</div>`, back: '#/clientes' };
  const ret = query.voltar || '';

  const html = `<div class="page"><form id="f" novalidate>
    <div class="card flat fgroup">
      ${field({ label: 'Nome completo', name: 'name', value: c.name, required: true, extra: { autocomplete: 'name', autocapitalize: 'words' } })}
      <div class="fgrid">
        ${field({ label: 'Telefone', name: 'phone', value: c.phone, type: 'tel', inputmode: 'tel', placeholder: '(12) 90000-0000' })}
        ${field({ label: 'WhatsApp', name: 'whatsapp', value: c.whatsapp, type: 'tel', inputmode: 'tel', placeholder: '(12) 90000-0000' })}
      </div>
      <label class="check"><input type="checkbox" id="sameWa" ${!isEdit || (c.whatsapp && digits(c.whatsapp) === digits(c.phone)) ? 'checked' : ''}> WhatsApp é o mesmo número do telefone</label>
    </div>
    <div class="card flat fgroup">
      ${field({ label: 'Endereço', name: 'address', value: c.address, placeholder: 'Rua, número', extra: { autocomplete: 'street-address' } })}
      <div class="fgrid">
        ${field({ label: 'Bairro', name: 'district', value: c.district })}
        ${field({ label: 'Cidade', name: 'city', value: c.city, placeholder: 'Sapucaí-Mirim' })}
      </div>
      ${field({ label: 'Data do cadastro', name: 'registeredAt', value: c.registeredAt || today(), type: 'date' })}
      ${textarea({ label: 'Observações', name: 'notes', value: c.notes, placeholder: 'Preferências, melhor horário, referências…' })}
    </div>
    <div class="formbar">
      ${isEdit ? `<button type="button" class="btn danger" id="del" aria-label="Excluir cliente">${icon('trash')}</button>` : ''}
      <button class="btn primary" type="submit">${icon('check')} Salvar cliente</button>
    </div>
  </form></div>`;

  return {
    title: isEdit ? 'Editar cliente' : 'Novo cliente', html, back: true,
    mount(root) {
      const f = root.querySelector('#f');
      const same = root.querySelector('#sameWa');
      const syncWa = () => { if (same.checked) f.whatsapp.value = f.phone.value; f.whatsapp.readOnly = same.checked; };
      same.addEventListener('change', syncWa);
      f.phone.addEventListener('input', syncWa);
      syncWa();
      f.addEventListener('input', () => setDirty(true));
      onSubmit(f, async () => {
        clearErrors(f);
        const d = formData(f);
        if (d.name.length < 2) return setError(f, 'name', 'Informe o nome do cliente.');
        if (d.phone && !isPhone(d.phone)) return setError(f, 'phone', 'Telefone com DDD, ex.: (12) 99999-9999.');
        if (d.whatsapp && !isPhone(d.whatsapp)) return setError(f, 'whatsapp', 'WhatsApp com DDD, ex.: (12) 99999-9999.');
        const rec = await save('clients', { ...c, ...d, phone: formatPhone(d.phone), whatsapp: formatPhone(d.whatsapp) },
          isEdit ? `Cliente atualizado: ${d.name}` : `Novo cliente: ${d.name}`);
        setDirty(false);
        toast(isEdit ? 'Cliente atualizado' : 'Cliente cadastrado');
        if (ret) go(ret.replace('{id}', rec.id), { replace: true });
        else go(`#/clientes/${rec.id}`, { replace: true });
      });
      root.querySelector('#del')?.addEventListener('click', () => deleteClient(c, go));
    },
  };
}

async function deleteClient(c, go) {
  const { quotes, jobs } = await loadAll();
  const nq = quotes.filter(q => q.clientId === c.id).length;
  const nj = jobs.filter(j => j.clientId === c.id).length;
  if (nq || nj) {
    await confirmDialog({ title: 'Não é possível excluir', message: `${c.name} tem ${nq} orçamento(s) e ${nj} obra(s). Exclua esses registros antes, para não perder o histórico sem querer.`, confirmText: 'Entendi', cancelText: 'Fechar' });
    return;
  }
  const ok = await confirmDialog({ title: 'Excluir cliente?', message: `${c.name} será removido. Essa ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true });
  if (!ok) return;
  await remove('clients', c.id, `Cliente excluído: ${c.name}`);
  toast('Cliente excluído');
  go('#/clientes', { replace: true });
}

export async function detailView({ params, go }) {
  const c = await get('clients', params.id);
  if (!c) return { title: 'Cliente', html: `<div class="page">${empty('user', 'Cliente não encontrado', 'Ele pode ter sido excluído.')}</div>`, back: '#/clientes' };
  const { quotes, jobs, movements } = await loadAll();
  const cq = quotes.filter(q => q.clientId === c.id).sort((a, b) => (b.number || 0) - (a.number || 0));
  const cj = jobs.filter(j => j.clientId === c.id).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  const cm = movements.filter(m => m.type === 'in' && m.clientId === c.id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const totalPaid = cm.reduce((t, m) => t + (Number(m.amount) || 0), 0);
  const pending = pendingClientIds(quotes).has(c.id);
  const wa = waNumber(c.whatsapp || c.phone);
  const addr = [c.address, c.district, c.city].filter(Boolean).join(', ');

  const html = `<div class="page">
    <div class="detail-head"><span class="avatar">${esc(initials(c.name))}</span>
      <div><h2>${esc(c.name)}</h2><div class="muted small">Cliente desde ${dateBR(c.registeredAt) || dateBR(new Date(c.createdAt).toISOString())}</div>
      ${pending ? `<div style="margin-top:4px">${pill('Orçamento aguardando aprovação', 'warn')}</div>` : ''}</div></div>
    <div class="actions-row">
      <button data-a="wa" ${wa ? '' : 'disabled'}>${icon('wa')}WhatsApp</button>
      ${c.phone ? `<a href="tel:${digits(c.phone)}">${icon('phone')}Ligar</a>` : `<button disabled>${icon('phone')}Ligar</button>`}
      <a href="#/orcamentos/novo?cliente=${c.id}">${icon('doc')}Orçamento</a>
      <a href="#/mensagens?cliente=${c.id}">${icon('chat')}Mensagem</a>
    </div>
    <div class="card">
      <div class="row"><span>Telefone</span><span>${esc(formatPhone(c.phone) || '—')}</span></div>
      <div class="row"><span>WhatsApp</span><span>${esc(formatPhone(c.whatsapp) || '—')}</span></div>
      <div class="row"><span>Endereço</span><span>${esc(addr || '—')}</span></div>
      ${c.notes ? `<div class="row"><span>Observações</span><span style="white-space:pre-line">${esc(c.notes)}</span></div>` : ''}
    </div>

    <div class="sec-title"><h2>Orçamentos (${cq.length})</h2><a href="#/orcamentos/novo?cliente=${c.id}">+ Novo</a></div>
    <div class="list">${cq.length ? cq.map(q => { const st = quoteStatus(q.status); return `<a class="item" href="#/orcamentos/${q.id}"><span class="main"><span class="t">Orçamento nº ${String(q.number).padStart(4, '0')}</span><span class="s">${dateBR(q.date)}${(() => { const p = quoteProgress(q); return p.done || p.paidCount ? ` · ${p.done}/${p.total} etapas · falta ${money(p.remaining)}` : ''; })()}</span></span><span class="r"><b class="num">${money(quoteTotals(q).final)}</b>${pill(st.label, st.tone)}</span></a>`; }).join('') : `<div class="card flat muted small">Nenhum orçamento para este cliente.</div>`}</div>

    <div class="sec-title"><h2>Obras (${cj.length})</h2><a href="#/obras/nova?cliente=${c.id}">+ Nova</a></div>
    <div class="list">${cj.length ? cj.map(j => { const st = jobStatus(j.status); return `<a class="item" href="#/obras/${j.id}"><span class="main"><span class="t">${esc(j.services || 'Obra')}</span><span class="s">${esc(j.address || '')}${j.startDate ? ' · início ' + dateBR(j.startDate) : ''}</span></span><span class="r"><b class="num">${money(j.value)}</b>${pill(st.label, st.tone)}</span></a>`; }).join('') : `<div class="card flat muted small">Nenhuma obra para este cliente.</div>`}</div>

    <div class="sec-title"><h2>Pagamentos</h2><a href="#/financeiro/novo?tipo=in&cliente=${c.id}">+ Registrar</a></div>
    <div class="card">${cm.length ? cm.map(m => `<div class="row"><span>${dateBR(m.date)} · ${esc(m.description || m.category || 'Recebimento')}</span><span class="pos num">${money(m.amount)}</span></div>`).join('') + `<div class="row"><span><b>Total recebido</b></span><span class="pos"><b>${money(totalPaid)}</b></span></div>` : '<span class="muted small">Nenhum pagamento registrado.</span>'}</div>
  </div>`;

  return {
    title: 'Cliente', html, back: '#/clientes',
    action: `<a class="iconbtn" href="#/clientes/${c.id}/editar" aria-label="Editar cliente">${icon('edit')}</a>`,
    mount(root) {
      root.querySelector('[data-a="wa"]')?.addEventListener('click', () => openExternal(`https://wa.me/${wa}`));
    },
  };
}
