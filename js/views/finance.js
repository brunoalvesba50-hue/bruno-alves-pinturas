import { list, get, save, remove, loadAll } from '../store.js';
import { financeSummary, lastMonths, monthlySeries, jobBalance, CONTRACTED, quoteTotals, quoteReceived } from '../calc.js';
import { esc, money, dateBR, parseNum, toInput, today, monthLabel, monthKey } from '../format.js';
import { icon, onSubmit, field, textarea, select, empty, formData, setError, clearErrors, confirmDialog, toast } from '../ui.js';

export const IN_CATS = [['entrada', 'Entrada'], ['parcela', 'Parcela'], ['pagamento', 'Pagamento final'], ['outro_in', 'Outro recebimento']];
export const OUT_CATS = [['deslocamento', 'Deslocamento'], ['ferramentas', 'Ferramentas'], ['equipamentos', 'Equipamentos e EPIs'], ['alimentacao', 'Alimentação'], ['ajudante', 'Ajudante'], ['taxas', 'Taxas e impostos'], ['outras', 'Outras despesas']];
const METHODS = ['Pix', 'Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Transferência', 'Outro'];
const catLabel = k => [...IN_CATS, ...OUT_CATS].find(c => c[0] === k)?.[1] || k || '';

export async function view({ query }) {
  const { jobs, movements, clients, quotes } = await loadAll();
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  const jobById = Object.fromEntries(jobs.map(j => [j.id, j]));
  const quoteById = Object.fromEntries(quotes.map(q => [q.id, q]));
  const period = query.mes === 'todos' ? null : (query.mes || monthKey(today()));
  const mesQ = `mes=${period || 'todos'}`;
  const sum = financeSummary(jobs, movements, period, quotes);
  const ver = query.ver || '';
  const pLabel = period ? (period === monthKey(today()) ? 'Este mês' : monthLabel(period, true)) : 'Todo o período';
  const monthOpts = lastMonths(12).reverse();

  /** De onde veio o lançamento: cliente, obra e orçamento. */
  const origin = m => {
    const j = jobById[m.jobId];
    const q = quoteById[m.quoteId || j?.quoteId];
    const c = byId[m.clientId || j?.clientId];
    return { c, j, q };
  };
  const mvRow = m => {
    const { c, j, q } = origin(m);
    const src = [j ? `Obra: ${j.services || 'obra'}` : '', q ? `Orçamento nº ${String(q.number).padStart(4, '0')}` : ''].filter(Boolean).join(' · ');
    return `<a class="item" href="#/financeiro/${m.id}">
      <span class="main"><span class="t">${esc(c ? c.name : (m.description || catLabel(m.category)))}</span>
        <span class="s">${dateBR(m.date)} · ${esc(catLabel(m.category))}${m.method ? ' · ' + esc(m.method) : ''}${c && m.description ? ' · ' + esc(m.description) : ''}</span>
        ${src ? `<span class="s origin">${icon(j ? 'roller' : 'doc')}${esc(src)}</span>` : (m.type === 'in' ? '<span class="s origin muted">Sem obra vinculada</span>' : '')}</span>
      <span class="r"><b class="num" style="color:${m.type === 'in' ? '#167a4e' : '#b03a28'}">${m.type === 'in' ? '+' : '−'} ${money(m.amount)}</b></span></a>`;
  };
  const inPeriod = m => !period || (m.date || '').startsWith(period);
  const sortMv = arr => arr.sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.createdAt || 0) - (a.createdAt || 0));

  // ---------- telas de detalhe ----------
  if (ver) {
    let title = '', body = '';
    if (ver === 'entradas' || ver === 'despesas') {
      const type = ver === 'entradas' ? 'in' : 'out';
      const allOfType = movements.filter(m => m.type === type);
      const mv = sortMv(allOfType.filter(inPeriod));
      const total = mv.reduce((t, m) => t + (Number(m.amount) || 0), 0);
      const thisMonth = monthKey(today());
      title = ver === 'entradas' ? 'Recebidos' : 'Despesas';
      const chip = (val, label) => `<a class="chip ${(period || 'todos') === val ? 'on' : ''}" href="#/financeiro?ver=${ver}&mes=${val}" style="text-decoration:none">${label}</a>`;
      body = `<div class="chips">${chip(thisMonth, 'Este mês')}${period && period !== thisMonth ? chip(period, monthLabel(period, true)) : ''}${chip('todos', 'Todo o período')}</div>
        <div class="card"><div class="row"><span>${pLabel} · ${mv.length} ${type === 'in' ? 'recebimento(s)' : 'despesa(s)'}</span><span class="${type === 'in' ? 'pos' : 'neg'}"><b>${money(total)}</b></span></div></div>
        ${!mv.length && allOfType.length && period ? `<div class="note">Nenhum lançamento em ${esc(pLabel.toLowerCase())}, mas há ${allOfType.length} em outros meses. <a class="goldtxt" href="#/financeiro?ver=${ver}&mes=todos">Ver todo o período</a></div>` : ''}
        <a class="btn ${type === 'in' ? 'primary' : 'secondary'} block" href="#/financeiro/novo?tipo=${type}">${icon('plus')} ${type === 'in' ? 'Registrar recebimento' : 'Lançar despesa'}</a>
        <div class="list">${mv.length ? mv.map(mvRow).join('') : empty('wallet', 'Nada neste período', type === 'in' ? 'Registre os pagamentos que você receber.' : 'Lance deslocamentos, ferramentas e outras despesas.')}</div>`;
    } else if (ver === 'receber') {
      const rec = jobs.filter(j => CONTRACTED.has(j.status)).map(j => ({ j, ...jobBalance(j, movements) })).filter(x => x.balance > 0).sort((a, b) => b.balance - a.balance);
      const withJob = new Set(jobs.map(j => j.quoteId).filter(Boolean));
      const recQ = quotes.filter(q => q.status === 'aprovado' && !withJob.has(q.id)).map(q => { const value = quoteTotals(q).final; return { q, value, balance: Math.max(0, value - quoteReceived(q, movements)) }; }).filter(x => x.balance > 0.009);
      title = 'Contas a receber';
      body = `<div class="card"><div class="row"><span>Total a receber (todas as obras)</span><span class="goldtxt"><b>${money(sum.receivable)}</b></span></div></div>
        <div class="list">${rec.length ? rec.map(x => {
          const q = quoteById[x.j.quoteId];
          return `<div class="item recv">
            <a class="main" href="#/obras/${x.j.id}" style="text-decoration:none;color:inherit"><span class="t">${esc(byId[x.j.clientId]?.name || 'Cliente')}</span>
              <span class="s">Valor da obra ${money(x.value)}</span>
              <span class="s origin">${icon('roller')}${esc(x.j.services || 'Obra')}${q ? ` · Orçamento nº ${String(q.number).padStart(4, '0')}` : ''}</span></a>
            <span class="r"><small class="muted">Falta receber</small><b class="num" style="color:#94600a">${money(x.balance)}</b>
              <a class="btn primary sm" href="#/financeiro/novo?tipo=in&obra=${x.j.id}">${icon('plus')} Pagamento</a></span>
          </div>`;
        }).join('') + recQ.map(x => `<div class="item recv">
            <a class="main" href="#/orcamentos/${x.q.id}" style="text-decoration:none;color:inherit"><span class="t">${esc(byId[x.q.clientId]?.name || 'Cliente')}</span>
              <span class="s">Valor do orçamento ${money(x.value)}</span>
              <span class="s origin">${icon('doc')}Orçamento nº ${String(x.q.number).padStart(4, '0')} (aprovado, sem obra)</span></a>
            <span class="r"><small class="muted">Falta receber</small><b class="num" style="color:#94600a">${money(x.balance)}</b>
              <a class="btn primary sm" href="#/orcamentos/${x.q.id}">${icon('doc')} Abrir</a></span>
          </div>`).join('') : (recQ.length ? recQ.map(x => `<div class="item recv">
            <a class="main" href="#/orcamentos/${x.q.id}" style="text-decoration:none;color:inherit"><span class="t">${esc(byId[x.q.clientId]?.name || 'Cliente')}</span>
              <span class="s">Valor do orçamento ${money(x.value)}</span>
              <span class="s origin">${icon('doc')}Orçamento nº ${String(x.q.number).padStart(4, '0')} (aprovado, sem obra)</span></a>
            <span class="r"><small class="muted">Falta receber</small><b class="num" style="color:#94600a">${money(x.balance)}</b>
              <a class="btn primary sm" href="#/orcamentos/${x.q.id}">${icon('doc')} Abrir</a></span>
          </div>`).join('') : empty('checkc', 'Nada a receber', 'Todas as obras e orçamentos aprovados estão pagos.'))}</div>
        <p class="muted small" style="margin:0">Aqui aparece só o que falta receber. Quando o cliente paga, mesmo que só uma parte, o valor sai daqui e vai para Recebidos, com a obra e o orçamento de origem.</p>
        <a class="btn secondary block" href="#/financeiro?ver=entradas&mes=todos">${icon('cash')} Ver Recebidos</a>`;
    } else {
      const series = monthlySeries(jobs, movements, lastMonths(12), quotes);
      const maxV = Math.max(1, ...series.flatMap(m => [m.contracted, m.received, m.expenses]));
      title = 'Relatório mensal';
      body = `<div class="card">
        <div class="small muted" style="display:flex;gap:14px;flex-wrap:wrap;margin-bottom:8px"><span><i class="dot" style="background:var(--gold)"></i>Contratado</span><span><i class="dot" style="background:var(--ok)"></i>Recebido</span><span><i class="dot" style="background:var(--bad)"></i>Despesas</span></div>
        <div class="tablewrap"><table class="t"><thead><tr><th>Mês</th><th class="n">Contratado</th><th class="n">Recebido</th><th class="n">Despesas</th><th class="n">Resultado</th></tr></thead><tbody>
        ${series.slice().reverse().map(m => `<tr><td>${monthLabel(m.key)}/${m.key.slice(2, 4)}</td><td class="n">${money(m.contracted)}<div class="hbar"><i style="width:${m.contracted / maxV * 100}%"></i></div></td><td class="n pos">${money(m.received)}<div class="hbar"><i style="width:${m.received / maxV * 100}%;background:var(--ok)"></i></div></td><td class="n neg">${money(m.expenses)}<div class="hbar"><i style="width:${m.expenses / maxV * 100}%;background:var(--bad)"></i></div></td><td class="n ${m.result < 0 ? 'neg' : ''}">${money(m.result)}</td></tr>`).join('')}
        </tbody></table></div></div>
        <p class="muted small" style="margin:0">Resultado = recebido − despesas. O valor contratado ainda não recebido não entra no resultado.</p>
        <a class="btn secondary block" href="#/relatorios">${icon('pdf')} Relatórios em PDF</a>`;
    }
    return { title, html: `<div class="page">${body}</div>`, back: `#/financeiro?${mesQ}`, tab: 'mais' };
  }

  // ---------- painel ----------
  const latest = sortMv(movements.filter(inPeriod)).slice(0, 5);
  const html = `<div class="page">
    <label class="field" for="mes"><span class="flabel">Período</span><span class="finput select"><select id="mes">
      ${monthOpts.map(k => `<option value="${k}" ${period === k ? 'selected' : ''}>${k === monthKey(today()) ? 'Este mês' : monthLabel(k, true)}</option>`).join('')}
      <option value="todos" ${!period ? 'selected' : ''}>Todo o período</option></select></span></label>

    <div class="fin-hero">${icon('chart')}<span><small>Faturamento (contratado) · ${pLabel}</small><b>${money(sum.contracted)}</b></span></div>
    <div class="fgrid4">
      <a class="ftile" href="#/financeiro?ver=entradas&${mesQ}"><span class="fi g">${icon('cash')}</span><span><small>Recebido</small><b>${money(sum.received)}</b></span></a>
      <a class="ftile" href="#/financeiro?ver=receber&${mesQ}"><span class="fi y">${icon('coins')}</span><span><small>A receber</small><b>${money(sum.receivable)}</b></span></a>
      <a class="ftile" href="#/financeiro?ver=despesas&${mesQ}"><span class="fi r">${icon('wallet')}</span><span><small>Despesas</small><b>${money(sum.expenses)}</b></span></a>
      <a class="ftile" href="#/financeiro?ver=mensal&${mesQ}"><span class="fi b">${icon('chart')}</span><span><small>Resultado</small><b>${money(sum.result)}</b></span></a>
    </div>
    <p class="muted small" style="margin:0">Resultado = recebido − despesas. "A receber" soma o que falta de todas as obras contratadas.</p>
    <div class="btns">
      <a class="btn primary" href="#/financeiro/novo?tipo=in">${icon('plus')} Recebimento</a>
      <a class="btn secondary" href="#/financeiro/novo?tipo=out">${icon('plus')} Despesa</a>
    </div>
    <div class="navlist">
      <a href="#/financeiro?ver=entradas&${mesQ}">${icon('trend')}<span>Recebidos</span>${icon('chev', 'chev')}</a>
      <a href="#/financeiro?ver=despesas&${mesQ}">${icon('wallet')}<span>Despesas</span>${icon('chev', 'chev')}</a>
      <a href="#/financeiro?ver=receber&${mesQ}">${icon('doc')}<span>Contas a receber</span>${icon('chev', 'chev')}</a>
      <a href="#/financeiro?ver=mensal&${mesQ}">${icon('chart')}<span>Relatório mensal</span>${icon('chev', 'chev')}</a>
    </div>
    <div class="sec-title"><h2>Últimas movimentações</h2></div>
    <div class="list">${latest.length ? latest.map(mvRow).join('') : empty('wallet', 'Sem movimentações', 'Registre recebimentos e despesas para ver seu resultado.')}</div>
  </div>`;

  return {
    title: 'Financeiro', html, tab: 'mais', back: true,
    mount(root) {
      root.querySelector('#mes').addEventListener('change', e => { location.hash = `#/financeiro?mes=${e.target.value}`; });
    },
  };
}

export async function formView({ params, query, go, setDirty }) {
  const isEdit = !!params.id;
  const m = isEdit ? await get('movements', params.id) : { type: query.tipo === 'out' ? 'out' : 'in', category: '', amount: '', date: today(), jobId: query.obra || '', clientId: query.cliente || '', description: '', method: '' };
  if (isEdit && !m) return { title: 'Lançamento', html: `<div class="page">${empty('wallet', 'Lançamento não encontrado', '')}</div>`, back: '#/financeiro' };
  const [jobs, clients, movements, quotes] = await Promise.all([list('jobs'), list('clients'), list('movements'), list('quotes')]);
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  const jobOpts = jobs.filter(j => j.status !== 'cancelado' || j.id === m.jobId).sort((a, b) => (byId[a.clientId]?.name || '').localeCompare(byId[b.clientId]?.name || '', 'pt-BR'));
  const isIn = m.type === 'in';
  // tipo sugerido: entrada (nada recebido ainda), parcela (já recebeu parte) ou pagamento final
  const autoCat = !m.category;
  if (!m.category) {
    const pj = jobs.find(x => x.id === m.jobId);
    m.category = !isIn ? 'outras' : pj ? (jobBalance(pj, movements).received > 0 ? 'parcela' : 'entrada') : 'pagamento';
  }

  const html = `<div class="page"><form id="f" novalidate>
    <div class="seg" style="width:100%"><button type="button" data-type="in" class="${isIn ? 'on' : ''}">Recebimento</button><button type="button" data-type="out" class="${!isIn ? 'on' : ''}">Despesa</button></div>
    <div class="card flat fgroup">
      ${field({ label: 'Valor', name: 'amount', value: toInput(m.amount), inputmode: 'decimal', prefix: 'R$', required: true, placeholder: '0,00' })}
      <div class="fgrid">
        ${field({ label: 'Data', name: 'date', value: m.date, type: 'date', required: true })}
        <div id="catWrap"></div>
      </div>
      <div id="jobWrap">${select({ label: isIn ? 'Obra' : 'Obra (opcional)', name: 'jobId', value: m.jobId, options: [{ value: '', label: isIn ? 'Sem obra vinculada' : 'Despesa geral' }, ...jobOpts.map(j => ({ value: j.id, label: `${byId[j.clientId]?.name || 'Cliente'} — ${money(j.value)}` }))] })}</div>
      <div id="balInfo" class="note" hidden></div>
      ${select({ label: 'Forma', name: 'method', value: m.method, options: [{ value: '', label: '—' }, ...METHODS.map(x => ({ value: x, label: x }))] })}
      ${field({ label: 'Descrição', name: 'description', value: m.description, placeholder: isIn ? 'Ex.: Entrada da pintura' : 'Ex.: Gasolina até a obra' })}
    </div>
    <div class="formbar">
      ${isEdit ? `<button type="button" class="btn danger" id="del" aria-label="Excluir lançamento">${icon('trash')}</button>` : ''}
      <button class="btn primary" type="submit">${icon('check')} Salvar</button>
    </div>
  </form></div>`;

  return {
    title: isEdit ? 'Editar lançamento' : (isIn ? 'Registrar recebimento' : 'Lançar despesa'), html, back: true, tab: 'mais',
    mount(root) {
      const f = root.querySelector('#f');
      let type = m.type;
      const drawCat = () => {
        const cats = type === 'in' ? IN_CATS : OUT_CATS;
        const cur = cats.some(c => c[0] === m.category) ? m.category : cats[type === 'in' ? 2 : cats.length - 1][0];
        root.querySelector('#catWrap').innerHTML = select({ label: 'Tipo', name: 'category', value: cur, options: cats.map(([v, l]) => ({ value: v, label: l })) });
      };
      const drawBal = () => {
        const info = root.querySelector('#balInfo');
        const j = jobs.find(x => x.id === f.jobId.value);
        if (!j || type !== 'in') { info.hidden = true; return; }
        const b = jobBalance(j, movements.filter(x => x.id !== m.id));
        info.hidden = false;
        const q = quotes.find(x => x.id === j.quoteId);
        info.innerHTML = `<b>${esc(byId[j.clientId]?.name || 'Cliente')}</b> · ${esc(j.services || 'Obra')}${q ? ` · Orçamento nº ${String(q.number).padStart(4, '0')}` : ''}<br>Obra de <b>${money(b.value)}</b> · já recebido ${money(b.received)} · falta <b>${money(b.balance)}</b><br><a class="goldtxt" href="#/obras/${j.id}">Abrir a obra</a>`;
      };
      drawCat(); drawBal();
      let catTouched = false;
      f.addEventListener('input', e => { setDirty(true); if (e.target.name === 'category') catTouched = true; });
      f.jobId.addEventListener('change', drawBal);
      root.querySelectorAll('[data-type]').forEach(b => b.addEventListener('click', () => {
        type = b.dataset.type;
        root.querySelectorAll('[data-type]').forEach(x => x.classList.toggle('on', x === b));
        document.getElementById('topTitle').textContent = isEdit ? 'Editar lançamento' : (type === 'in' ? 'Registrar recebimento' : 'Lançar despesa');
        drawCat(); drawBal(); setDirty(true);
      }));
      onSubmit(f, async () => {
        clearErrors(f);
        const d = formData(f);
        const amount = parseNum(d.amount);
        if (autoCat && type === 'in' && d.jobId && !catTouched) {
          const jj = jobs.find(x => x.id === d.jobId);
          if (jj) {
            const bb = jobBalance(jj, movements.filter(x => x.id !== m.id));
            d.category = amount >= bb.balance - 0.009 ? 'pagamento' : (bb.received > 0 ? 'parcela' : 'entrada');
          }
        }
        if (!(amount > 0)) return setError(f, 'amount', 'Informe um valor maior que zero.');
        if (!d.date) return setError(f, 'date', 'Informe a data.');
        const j = jobs.find(x => x.id === d.jobId);
        if (type === 'in' && j) {
          const b = jobBalance(j, movements.filter(x => x.id !== m.id));
          if (amount > b.balance + 0.009 && !(await confirmDialog({ title: 'Valor acima do saldo', message: `Falta receber ${money(b.balance)} desta obra e você lançou ${money(amount)}. Salvar mesmo assim?`, confirmText: 'Salvar' }))) return;
        }
        const clientId = j?.clientId || (d.jobId ? '' : m.clientId) || '';
        const desc = d.description || catLabel(d.category);
        const quoteId = type === 'in' ? (j?.quoteId || '') : (m.quoteId || '');
        await save('movements', { ...m, ...d, type, amount, clientId, quoteId },
          `${type === 'in' ? 'Recebido' : 'Despesa'} ${money(amount)}${clientId && byId[clientId] ? ' · ' + byId[clientId].name : ''} (${desc})`);
        setDirty(false);
        toast(type === 'in' ? 'Recebimento registrado: já está em Recebidos no Financeiro' : 'Despesa lançada');
        if (type === 'in' && j) {
          const b = jobBalance(j, [...movements.filter(x => x.id !== m.id), { type: 'in', jobId: j.id, amount }]);
          if (b.balance <= 0 && j.status !== 'recebido' && await confirmDialog({ title: 'Obra quitada', message: 'Esta obra foi totalmente paga. Mudar o status para "Recebido"?', confirmText: 'Mudar status', cancelText: 'Não' })) {
            await save('jobs', { ...j, status: 'recebido' }, `Obra de ${byId[j.clientId]?.name || ''}: recebido`);
          }
        }
        go(query.obra && j ? `#/obras/${j.id}` : '#/financeiro', { replace: true });
      });
      root.querySelector('#del')?.addEventListener('click', async () => {
        if (!(await confirmDialog({ title: 'Excluir lançamento?', message: `${money(m.amount)} em ${dateBR(m.date)}. Essa ação não pode ser desfeita.`, confirmText: 'Excluir', danger: true }))) return;
        await remove('movements', m.id, `Lançamento excluído: ${money(m.amount)}`);
        if (m.quoteId) {
          const q = await get('quotes', m.quoteId);
          let hit = false;
          for (const it of [...(q?.items || []), ...(q?.extras || [])]) if (it.paidMovementId === m.id) { it.paidAt = null; it.paidMovementId = null; hit = true; }
          if (hit) await save('quotes', q);
        }
        setDirty(false);
        toast('Lançamento excluído');
        go('#/financeiro', { replace: true });
      });
    },
  };
}
