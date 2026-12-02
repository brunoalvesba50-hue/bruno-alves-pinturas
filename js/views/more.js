import { icon } from '../ui.js';

const ITEMS = [
  ['#/financeiro', 'coins', 'Financeiro', 'Recebido, a receber, despesas e resultado'],
  ['#/servicos', 'ruler', 'Serviços e preços', 'Tabela de serviços com valor por m²'],
  ['#/mensagens', 'chat', 'Mensagens prontas', '15 modelos com copiar e abrir WhatsApp'],
  ['#/portfolio', 'image', 'Portfólio', 'Fotos de antes, durante e depois'],
  ['#/cartao', 'cash', 'Simulador do cartão', 'Só para você: à vista e até 12x com a taxa'],
  ['#/relatorios', 'chart', 'Relatórios', 'Conversão, faturamento e PDF'],
  ['#/config', 'gear', 'Configurações', 'Empresa, logo, CNPJ e PDF'],
  ['#/config?sec=backup', 'shield', 'Backup dos dados', 'Salvar e restaurar uma cópia'],
];

export async function view() {
  const html = `<div class="page"><div class="list menu">${ITEMS.map(([href, ic, t, s]) => `
    <a class="item" href="${href}"><span class="lead-wrap">${icon(ic, 'lead')}</span><span class="main"><span class="t">${t}</span><span class="s">${s}</span></span>${icon('chev', 'chev')}</a>`).join('')}</div></div>`;
  return { title: 'Mais opções', html, tab: 'mais' };
}
