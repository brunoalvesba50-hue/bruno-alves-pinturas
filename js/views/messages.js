import { list, get, getSettings, log } from '../store.js';
import { quoteTotals, jobBalance } from '../calc.js';
import { esc, money, dateBR, addDays, waNumber } from '../format.js';
import { icon, toast, copyText, openExternal, shareNow, canShareFiles, downloadBlob } from '../ui.js';
import { TEMPLATES, CATEGORIES, fillTemplate, messageData } from '../messages.js';
import { quotePdf, pdfFilename } from '../pdf.js';

export async function view({ query }) {
  const [s, clients, quotes, jobs, movements] = await Promise.all([getSettings(), list('clients'), list('quotes'), list('jobs'), list('movements')]);
  clients.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  let clientId = query.cliente || '';
  if (!query.modelo) return listMode({ s, clients, quotes, jobs, movements, clientId, query });
  let key = query.modelo;
  const html = `<div class="page">
    <label class="field" for="cli"><span class="flabel">Cliente</span><span class="finput select"><select id="cli">
      <option value="">Sem cliente (mensagem geral)</option>${clients.map(c => `<option value="${c.id}" ${c.id === clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></span></label>
    <div class="fgroup"><span class="flabel">Modelo</span><div class="chips wrap" id="tpl">${TEMPLATES.map(t => `<button class="chip ${t.key === key ? 'on' : ''}" data-k="${t.key}">${esc(t.label)}</button>`).join('')}</div></div>
    <div class="msgbox"><label class="flabel" for="txt">Mensagem (pode editar antes de enviar)</label><textarea id="txt" rows="12"></textarea></div>
    <div id="warn" class="note" hidden></div>
    <button class="btn wa block big" id="wapdf" hidden>${icon('pdf')} <span>Enviar com o PDF</span></button>
    <div class="btns">
      <button class="btn secondary" id="copy">${icon('copy')} Copiar texto</button>
      <button class="btn wa" id="wa">${icon('wa')} Abrir WhatsApp</button>
    </div>
    <p class="muted small" style="text-align:center;margin:0">O app não envia mensagens sozinho. O WhatsApp abre com o texto pronto e você confere e envia.</p>
  </div>`;

  return {
    title: TEMPLATES.find(t => t.key === key)?.label || 'Mensagem', html, back: `#/mensagens${clientId ? `?cliente=${clientId}` : ''}`, tab: 'mais',
    mount(root) {
      const txt = root.querySelector('#txt');
      let pdfFile = null, pdfToken = 0, pdfQuoteId = '';
      const build = () => {
        const c = clients.find(x => x.id === clientId);
        const cq = quotes.filter(q => q.clientId === clientId).sort((a, b) => (b.number || 0) - (a.number || 0));
        const q = (query.orcamento && cq.find(x => x.id === query.orcamento)) || cq[0];
        const cj = jobs.filter(j => j.clientId === clientId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        const j = (query.obra && cj.find(x => x.id === query.obra)) || cj[0];
        const data = messageData({ s, client: c, quote: q, job: j, movements, helpers: { quoteTotals, jobBalance, money, dateBR, addDays } });
        // PDF do orçamento preparado antes, para o botão abrir o WhatsApp na hora
        const pdfBtn = root.querySelector('#wapdf');
        pdfBtn.hidden = !q;
        if (!q) pdfQuoteId = '';
        if ((q?.id || '') !== pdfQuoteId) pdfFile = null;
        if (q && c && q.id !== pdfQuoteId) {
          pdfQuoteId = q.id;
          pdfBtn.disabled = true;
          pdfBtn.querySelector('span').textContent = 'Preparando PDF…';
          const token = ++pdfToken;
          quotePdf(q, c, s).then(blob => {
            if (token !== pdfToken) return;
            pdfFile = new File([blob], pdfFilename(q, c), { type: 'application/pdf' });
            pdfBtn.disabled = false;
            pdfBtn.querySelector('span').textContent = `Enviar com o PDF do orçamento nº ${String(q.number).padStart(4, '0')}`;
          }).catch(err => { console.error(err); pdfBtn.querySelector('span').textContent = 'Erro ao gerar o PDF'; });
        }
        const t = TEMPLATES.find(x => x.key === key) || TEMPLATES[0];
        txt.value = fillTemplate(t.text, data);
        const missing = (txt.value.match(/\[[^\]]+\]/g) || []);
        const warn = root.querySelector('#warn');
        warn.hidden = !missing.length;
        warn.innerHTML = missing.length ? `Complete os campos entre colchetes antes de enviar: <b>${esc([...new Set(missing)].join(', '))}</b>` : '';
        root.querySelector('#wa').disabled = false;
      };
      root.querySelector('#cli').addEventListener('change', e => { clientId = e.target.value; build(); });
      root.querySelector('#tpl').addEventListener('click', e => {
        const b = e.target.closest('[data-k]'); if (!b) return;
        key = b.dataset.k; root.querySelectorAll('#tpl .chip').forEach(x => x.classList.toggle('on', x === b)); build();
      });
      root.querySelector('#copy').addEventListener('click', async () => {
        const ok = await copyText(txt.value);
        toast(ok ? 'Texto copiado' : 'Não foi possível copiar. Selecione o texto e copie manualmente.', ok ? 'ok' : 'error');
      });
      root.querySelector('#wa').addEventListener('click', async () => {
        const c = clients.find(x => x.id === clientId);
        const n = waNumber(c?.whatsapp || c?.phone);
        if (c && !n) toast('Cliente sem WhatsApp cadastrado: escolha o contato no WhatsApp.', 'warn');
        const url = `https://wa.me/${n}?text=${encodeURIComponent(txt.value)}`;
        openExternal(url);
        const t = TEMPLATES.find(x => x.key === key);
        if (c) await log('clients', c.id, 'message', `Mensagem "${t?.label}" aberta no WhatsApp para ${c.name}`);
      });
      root.querySelector('#wapdf').addEventListener('click', async () => {
        if (!pdfFile) return;
        const c = clients.find(x => x.id === clientId);
        copyText(txt.value);
        if (canShareFiles()) {
          const r = await shareNow(pdfFile, { title: s.companyName, text: txt.value });
          if (r === 'blocked') toast('Toque de novo em Enviar.', 'warn');
          else if (r === 'shared') toast('Mensagem também copiada: se precisar, cole no WhatsApp.');
        } else {
          downloadBlob(pdfFile, pdfFile.name);
          openExternal(`https://wa.me/${waNumber(c?.whatsapp || c?.phone)}?text=${encodeURIComponent(txt.value)}`);
          toast('PDF baixado. No WhatsApp, anexe o arquivo e envie.');
        }
        if (c) await log('clients', c.id, 'message', `PDF + mensagem enviados para ${c.name}`);
      });
      build();
    },
  };
}

/** Lista de modelos em cartões, com copiar e abrir WhatsApp direto. */
function listMode({ s, clients, quotes, jobs, movements, clientId, query }) {
  const html = `<div class="page">
    <label class="field" for="cli"><span class="flabel">Cliente</span><span class="finput select"><select id="cli">
      <option value="">Sem cliente (mensagem geral)</option>${clients.map(c => `<option value="${c.id}" ${c.id === clientId ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></span></label>
    <div class="chips" id="cats">${CATEGORIES.map(([k, l]) => `<button class="chip ${(query.cat || '') === k ? 'on' : ''}" data-c="${k}">${l}</button>`).join('')}</div>
    <div class="list" id="cards"></div>
    <p class="muted small" style="text-align:center;margin:0">O app não envia nada sozinho: ele abre o WhatsApp com o texto pronto e você confere e envia.</p>
  </div>`;
  return {
    title: 'Mensagens Prontas', html, back: true, tab: 'mais',
    mount(root) {
      let cat = query.cat || '';
      const texts = {};
      const draw = () => {
        const c = clients.find(x => x.id === clientId);
        const q = quotes.filter(x => x.clientId === clientId).sort((a, b) => (b.number || 0) - (a.number || 0))[0];
        const j = jobs.filter(x => x.clientId === clientId).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))[0];
        const data = messageData({ s, client: c, quote: q, job: j, movements, helpers: { quoteTotals, jobBalance, money, dateBR, addDays } });
        if (!c) data.cliente = '[Nome]';
        root.querySelector('#cards').innerHTML = TEMPLATES.filter(t => !cat || t.cat === cat).map(t => {
          texts[t.key] = fillTemplate(t.text, data);
          const preview = texts[t.key].split('\n').filter(Boolean).slice(0, 3).join('\n');
          return `<div class="msgcard">
            <a class="mbody" href="#/mensagens?modelo=${t.key}${clientId ? `&cliente=${clientId}` : ''}"><b>${esc(t.label)}</b><span>${esc(preview)}</span></a>
            <div class="macts">
              <button class="copyb" data-copy="${t.key}" aria-label="Copiar ${esc(t.label)}">${icon('copy')}</button>
              <button class="wabtn" data-wa="${t.key}" aria-label="Abrir no WhatsApp">${icon('wa')}</button>
            </div></div>`;
        }).join('');
      };
      root.querySelector('#cli').addEventListener('change', e => { clientId = e.target.value; draw(); });
      root.querySelector('#cats').addEventListener('click', e => {
        const b = e.target.closest('[data-c]'); if (!b) return;
        cat = b.dataset.c; root.querySelectorAll('#cats .chip').forEach(x => x.classList.toggle('on', x === b)); draw();
      });
      root.querySelector('#cards').addEventListener('click', async e => {
        const cp = e.target.closest('[data-copy]');
        const wa = e.target.closest('[data-wa]');
        if (cp) { const ok = await copyText(texts[cp.dataset.copy]); toast(ok ? 'Texto copiado' : 'Não foi possível copiar.', ok ? 'ok' : 'error'); }
        if (wa) {
          const c = clients.find(x => x.id === clientId);
          const t = texts[wa.dataset.wa];
          if (t.includes('[')) toast('Complete os campos entre colchetes no WhatsApp antes de enviar.', 'warn');
          openExternal(`https://wa.me/${waNumber(c?.whatsapp || c?.phone)}?text=${encodeURIComponent(t)}`);
          if (c) await log('clients', c.id, 'message', `Mensagem "${TEMPLATES.find(x => x.key === wa.dataset.wa)?.label}" aberta no WhatsApp para ${c.name}`);
        }
      });
      draw();
    },
  };
}
