// Simulador do cartão: uso interno do Bruno para negociar. Não aparece em PDF nem em mensagens.
import { getSettings } from '../store.js';
import { cardOptions, ratesConfigured } from '../calc.js';
import { money, parseNum, toInput, num } from '../format.js';
import { icon } from '../ui.js';

export async function view({ query }) {
  const s = await getSettings();
  const c = s.card || {};
  const configured = ratesConfigured(c.rates, c.max || 12);
  const start = Number(query.valor) > 0 ? Number(query.valor) : '';

  const html = `<div class="page">
    <div class="note"><b>Só para você.</b> Use na conversa com o cliente. Estes valores não aparecem no PDF nem nas mensagens.</div>
    ${configured ? '' : `<div class="banner">${icon('cash')}<span>Taxas da maquininha não cadastradas: os valores estão sem taxa.</span><a href="#/config?sec=cartao">Cadastrar</a></div>`}
    <label class="field" for="v"><span class="flabel">Valor do serviço (o que você quer receber)</span>
      <span class="finput has-prefix"><i class="fx">R$</i><input id="v" inputmode="decimal" placeholder="0,00" value="${toInput(start)}" autocomplete="off"></span></label>
    <div class="card" id="out"></div>
    <p class="muted small" style="margin:0">Cálculo: valor no cartão = valor ÷ (1 − taxa). Assim, depois da taxa da maquininha, você recebe o valor cheio.</p>
  </div>`;

  return {
    title: 'Simulador do cartão', html, back: true, tab: 'mais',
    mount(root) {
      const input = root.querySelector('#v');
      const draw = () => {
        const v = parseNum(input.value);
        const opts = cardOptions(v, c.rates, c.max || 12);
        root.querySelector('#out').innerHTML = opts.length ? `<div class="tablewrap"><table class="t">
          <thead><tr><th>Parcelas</th><th class="n hide-sm">Taxa</th><th class="n">Parcela</th><th class="n">Total no cartão</th></tr></thead>
          <tbody>${opts.map(o => `<tr><td>${o.n === 1 ? 'À vista' : `${o.n}x`}</td><td class="n muted hide-sm">${num(o.rate)}%</td><td class="n"><b>${money(o.installment)}</b></td><td class="n">${money(o.total)}</td></tr>`).join('')}</tbody>
        </table></div>` : '<span class="muted small">Digite um valor para ver as parcelas.</span>';
      };
      input.addEventListener('input', draw);
      draw();
      if (!start) input.focus();
    },
  };
}
