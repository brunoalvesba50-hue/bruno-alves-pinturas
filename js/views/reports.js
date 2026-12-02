import { loadAll, getSettings } from '../store.js';
import { reportStats, lastMonths, monthlySeries, financeSummary, quoteTotals } from '../calc.js';
import { esc, money, num, monthLabel, dateBR } from '../format.js';
import { icon, toast, shareReady } from '../ui.js';
import { reportPdf } from '../pdf.js';

export async function view() {
  const [data, s] = await Promise.all([loadAll(), getSettings()]);
  const st = reportStats(data);
  const months = lastMonths(12);
  const series = monthlySeries(data.jobs, data.movements, months, data.quotes);
  const total = financeSummary(data.jobs, data.movements, null, data.quotes);
  const maxM = Math.max(1, ...series.map(m => m.contracted));
  const maxS = Math.max(1, ...st.topServices.map(x => x.count));
  const maxC = Math.max(1, ...st.topClients.map(x => x.value));

  const html = `<div class="page">
    <div class="kpis k3">
      <div class="kpi"><div><b>${st.clients}</b><span>Clientes cadastrados</span></div></div>
      <div class="kpi"><div><b>${st.sent}</b><span>Orçamentos enviados</span></div></div>
      <div class="kpi"><div><b>${st.approved}</b><span>Aprovados</span></div></div>
      <div class="kpi"><div><b>${st.refused}</b><span>Recusados</span></div></div>
      <div class="kpi"><div><b>${num(st.conversion, 0)}%</b><span>Taxa de conversão</span></div></div>
      <div class="kpi"><div><b>${st.pending}</b><span>Aguardando resposta</span></div></div>
      <div class="kpi"><div><b>${st.inProgress}</b><span>Obras em andamento</span></div></div>
      <div class="kpi"><div><b>${st.finished}</b><span>Obras concluídas</span></div></div>
      <div class="kpi"><div><b>${money(total.received)}</b><span>Total recebido</span></div></div>
    </div>
    <p class="muted small" style="margin:0">Conversão = orçamentos aprovados ÷ orçamentos enviados.</p>

    <div class="sec-title"><h2>Faturamento por mês</h2></div>
    <div class="card"><div class="tablewrap"><table class="t"><thead><tr><th>Mês</th><th class="n">Contratado</th><th class="n">Recebido</th><th class="n">Resultado</th></tr></thead><tbody>
      ${series.slice().reverse().map(m => `<tr><td>${monthLabel(m.key)}/${m.key.slice(2, 4)}</td><td class="n">${money(m.contracted)}<div class="hbar"><i style="width:${m.contracted / maxM * 100}%"></i></div></td><td class="n pos">${money(m.received)}</td><td class="n ${m.result < 0 ? 'neg' : ''}">${money(m.result)}</td></tr>`).join('')}
    </tbody></table></div></div>

    <div class="sec-title"><h2>Serviços mais realizados</h2></div>
    <div class="card">${st.topServices.length ? st.topServices.slice(0, 10).map(x => `<div style="padding:6px 0"><div style="display:flex;justify-content:space-between;gap:10px"><span>${esc(x.name)}</span><span class="muted small nowrap">${x.count}× · ${num(x.qty)} m² · ${money(x.value)}</span></div><div class="hbar"><i style="width:${x.count / maxS * 100}%"></i></div></div>`).join('') : '<span class="muted small">Aparece quando houver orçamentos aprovados.</span>'}</div>

    <div class="sec-title"><h2>Clientes que mais contrataram</h2></div>
    <div class="card">${st.topClients.length ? st.topClients.slice(0, 10).map(x => `<div style="padding:6px 0"><div style="display:flex;justify-content:space-between;gap:10px"><span>${esc(x.name)}</span><span class="muted small nowrap">${x.jobs} obra(s) · ${money(x.value)}</span></div><div class="hbar"><i style="width:${x.value / maxC * 100}%"></i></div></div>`).join('') : '<span class="muted small">Aparece quando houver obras contratadas.</span>'}</div>

    <button class="btn primary block" id="pdf">${icon('pdf')} Exportar relatório em PDF</button>
  </div>`;

  return {
    title: 'Relatórios', html, back: '#/mais', tab: 'mais',
    mount(root) {
      root.querySelector('#pdf').addEventListener('click', async e => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          const sections = [
            { title: 'Resumo geral', rows: [
              ['Clientes cadastrados', st.clients], ['Orçamentos enviados', st.sent], ['Orçamentos aprovados', st.approved],
              ['Orçamentos recusados', st.refused], ['Taxa de conversão', `${num(st.conversion, 0)}%`], ['Obras em andamento', st.inProgress],
              ['Obras concluídas', st.finished], ['Total recebido', money(total.received)], ['Total a receber', money(total.receivable)],
              ['Total de despesas', money(total.expenses)], ['Resultado (recebido - despesas)', money(total.result)],
            ] },
            { title: 'Faturamento por mês (últimos 12 meses)', table: { head: ['Mês', 'Contratado', 'Recebido', 'Despesas', 'Resultado'], align: ['left', 'right', 'right', 'right', 'right'],
              body: series.slice().reverse().map(m => [monthLabel(m.key, true), money(m.contracted), money(m.received), money(m.expenses), money(m.result)]) } },
            { title: 'Serviços mais realizados', table: { head: ['Serviço', 'Vezes', 'Metragem', 'Valor'], align: ['left', 'right', 'right', 'right'],
              body: st.topServices.map(x => [x.name, String(x.count), `${num(x.qty)} m²`, money(x.value)]) } },
            { title: 'Clientes que mais contrataram', table: { head: ['Cliente', 'Obras', 'Valor contratado'], align: ['left', 'right', 'right'],
              body: st.topClients.map(x => [x.name, String(x.jobs), money(x.value)]) } },
            { title: 'Orçamentos', table: { head: ['Nº', 'Cliente', 'Data', 'Status', 'Valor'], align: ['left', 'left', 'left', 'left', 'right'],
              body: data.quotes.slice().sort((a, b) => (b.number || 0) - (a.number || 0)).map(q => [String(q.number).padStart(4, '0'), data.clients.find(c => c.id === q.clientId)?.name || '-', dateBR(q.date), q.status, money(quoteTotals(q).final)]) } },
          ];
          const blob = await reportPdf('Geral', 'Resumo do negócio', sections, s);
          const file = new File([blob], `Relatorio-${new Date().toISOString().slice(0, 10)}.pdf`, { type: 'application/pdf' });
          await shareReady(file, { heading: 'Relatório pronto', message: 'Salve no aparelho ou compartilhe.', title: 'Relatório' });
        } catch (err) { console.error(err); toast('Não foi possível gerar o relatório: ' + err.message, 'error'); }
        finally { btn.disabled = false; }
      });
    },
  };
}
