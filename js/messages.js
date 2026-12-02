// Modelos de mensagens. O app só gera o texto: quem envia é o Bruno, pelo WhatsApp.

export const CATEGORIES = [['', 'Todas'], ['atendimento', 'Atendimento'], ['orcamento', 'Orçamento'], ['obra', 'Obra'], ['posvenda', 'Pós-venda'], ['divulgacao', 'Divulgação']];

export const TEMPLATES = [
  { key: 'primeiro', cat: 'atendimento', label: 'Primeiro atendimento', text:
`Olá, {cliente}! Tudo bem?

Aqui é o {dono}, da {empresa}. Obrigado pelo contato!

Trabalho com pintura residencial e comercial: pintura interna e externa, fachadas, muros, tetos, grafiato, texturas e acabamentos, em {regiao}.

Me conta um pouco sobre o serviço que você precisa?

{empresa}
{slogan}` },
  { key: 'interessado', cat: 'atendimento', label: 'Cliente interessado', text:
`Olá, {cliente}! Que bom que você se interessou.

Para preparar um orçamento certinho, eu faço uma visita para medir os ambientes e ver o estado das superfícies. Meu trabalho é cobrado por metro quadrado, e os materiais ficam por conta do cliente.

Qual o melhor dia e horário para eu passar aí?

{empresa}
{slogan}` },
  { key: 'visita', cat: 'atendimento', label: 'Agendar visita para medição', text:
`Olá, {cliente}! Tudo bem?

Gostaria de agendar a visita para medição da obra no endereço {endereco}.

Tenho disponibilidade em [dia e horário]. Fica bom para você?

{empresa}
{slogan}` },
  { key: 'envio', cat: 'orcamento', label: 'Envio de orçamento', text:
`Olá, {cliente}! Tudo bem?

Estou passando para encaminhar seu orçamento de pintura (nº {numero}).

Preparei a proposta com a descrição dos serviços, metragem e valores da mão de obra. Valor total: {valor}.

Qualquer dúvida, estou à disposição.

{empresa}
{slogan}` },
  { key: 'acompanhamento', cat: 'orcamento', label: 'Acompanhamento do orçamento', text:
`Olá, {cliente}! Tudo bem?

Passando para saber se você conseguiu ver o orçamento que enviei. Se quiser ajustar algum serviço ou tirar alguma dúvida, é só me falar.

{empresa}
{slogan}` },
  { key: 'sem_resposta', cat: 'orcamento', label: 'Cliente que não respondeu', text:
`Olá, {cliente}! Espero que esteja tudo bem.

Ainda não tive retorno sobre o orçamento de pintura. Ele é válido até {validade}. Se tiver interesse, consigo reservar uma data na minha agenda.

Fico no aguardo!

{empresa}
{slogan}` },
  { key: 'aprovado', cat: 'obra', label: 'Confirmação de serviço aprovado', text:
`Ótimo, {cliente}! Seu serviço foi aprovado.

Muito obrigado pela confiança! Vamos combinar a data de início e a lista de materiais que serão necessários.

{empresa}
{slogan}` },
  { key: 'inicio', cat: 'obra', label: 'Confirmação da data de início', text:
`Olá, {cliente}! Tudo certo?

Confirmando o início do serviço de pintura para {inicio}, no endereço {endereco}.

Peço, por gentileza, que os materiais estejam no local até essa data.

{empresa}
{slogan}` },
  { key: 'conclusao', cat: 'obra', label: 'Aviso de conclusão da obra', text:
`Olá, {cliente}!

Tenho o prazer de avisar que o serviço de pintura foi concluído. Gostaria de combinar um horário para você conferir tudo comigo.

{empresa}
{slogan}` },
  { key: 'pagamento', cat: 'posvenda', label: 'Solicitação de pagamento', text:
`Olá, {cliente}! Tudo bem?

Conforme combinado, segue o valor referente ao serviço de pintura: {saldo}.
{pix}
Qualquer dúvida, estou à disposição.

{empresa}
{slogan}` },
  { key: 'agradecimento', cat: 'posvenda', label: 'Agradecimento pela contratação', text:
`Olá, {cliente}!

Muito obrigado por confiar no meu trabalho. Foi um prazer cuidar da pintura da sua obra.

Sempre que precisar, pode contar comigo.

{empresa}
{slogan}` },
  { key: 'avaliacao', cat: 'posvenda', label: 'Pedido de avaliação', text:
`Olá, {cliente}! Tudo bem?

Se você gostou do resultado da pintura, eu ficaria muito feliz com uma avaliação sua, contando como foi o serviço. Isso ajuda muito o meu trabalho.

Obrigado!

{empresa}
{slogan}` },
  { key: 'indicacao', cat: 'posvenda', label: 'Pedido de indicação', text:
`Olá, {cliente}!

Obrigado pela confiança no meu trabalho. Se você conhece alguém que precise de pintura, ficarei muito grato pela indicação.

É só passar o meu contato: {whatsapp}.

{empresa}
{slogan}` },
  { key: 'divulgacao', cat: 'divulgacao', label: 'Divulgação dos serviços', text:
`Olá, {cliente}! Tudo bem?

A {empresa} está com agenda aberta para serviços de pintura interna e externa, fachadas, muros, tetos, grafiato e texturas, em {regiao}.

Orçamento com visita para medição. Me chama aqui: {whatsapp}.

{empresa}
{slogan}` },
  { key: 'reativacao', cat: 'divulgacao', label: 'Reativação de cliente antigo', text:
`Olá, {cliente}! Quanto tempo!

Aqui é o {dono}, da {empresa}. Passando para lembrar que estou à disposição caso você precise de alguma pintura ou retoque.

Será um prazer atender você novamente.

{empresa}
{slogan}` },
];

/** Substitui os campos do modelo. Campos sem dado viram [entre colchetes] para você completar. */
export function fillTemplate(text, data) {
  return text.replace(/\{(\w+)\}/g, (_, k) => {
    const v = data[k];
    if (k === 'pix') return v ? `\nChave Pix: ${v}\n` : '';
    if (v === undefined || v === null || v === '') return `[${PLACEHOLDER[k] || k}]`;
    return String(v);
  });
}

const PLACEHOLDER = { cliente: 'nome do cliente', endereco: 'endereço', valor: 'valor', numero: 'número', inicio: 'data de início', validade: 'validade', saldo: 'valor', dono: 'seu nome', regiao: 'região' };

/** Dados do cliente/orçamento/obra usados para preencher os modelos. */
export function messageData({ s, client, quote, job, movements = [], helpers }) {
  const { quoteTotals, jobBalance, money, dateBR, addDays } = helpers;
  const qt = quote ? quoteTotals(quote) : null;
  const addr = list => list.filter(Boolean).join(', ');
  return {
    cliente: client ? client.name.trim().split(/\s+/)[0] : '',
    empresa: s.companyName, slogan: s.slogan, dono: s.ownerName, whatsapp: s.whatsapp, regiao: s.region, pix: s.pixKey,
    endereco: (quote && addr([quote.workAddress?.address, quote.workAddress?.district, quote.workAddress?.city])) || job?.address || (client && addr([client.address, client.district, client.city])) || '',
    numero: quote ? String(quote.number).padStart(4, '0') : '',
    valor: qt ? money(qt.final) : (job ? money(job.value) : ''),
    validade: quote ? dateBR(addDays(quote.date, quote.validityDays || 0)) : '',
    inicio: dateBR(job?.startDate || quote?.startDate) || '',
    saldo: job ? money(jobBalance(job, movements).balance) : (qt ? money(qt.final) : ''),
  };
}
