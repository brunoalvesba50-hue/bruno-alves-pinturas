import { getSettings, saveSettings, exportBackup, importBackup, DEFAULT_SETTINGS } from '../store.js';
import { db, storageInfo, requestPersistence } from '../db.js';
import { esc, toInput, parseNum, digits, dateTimeBR, relTime } from '../format.js';
import { icon, onSubmit, field, textarea, formData, setError, clearErrors, confirmDialog, toast, shareReady } from '../ui.js';
import { cardPreview } from './quotes.js';

function formatCnpj(s) {
  const d = digits(s);
  if (d.length !== 14) return s;
  return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
}

export async function view({ query, go, setDirty }) {
  const s = await getSettings();
  const [info, hist] = await Promise.all([storageInfo(), db.all('history')]);
  hist.sort((a, b) => b.at - a.at);
  const mb = v => v == null ? '—' : `${(v / 1048576).toFixed(1)} MB`;
  const rates = s.card?.rates || [];

  const html = `<div class="page">
  <form id="f" novalidate>
    <div class="card flat fgroup" id="sec-empresa">
      <h3>Empresa</h3>
      ${field({ label: 'Nome da empresa', name: 'companyName', value: s.companyName, required: true })}
      ${field({ label: 'Seu nome (usado na saudação e nas mensagens)', name: 'ownerName', value: s.ownerName })}
      ${field({ label: 'Slogan', name: 'slogan', value: s.slogan })}
      ${field({ label: 'CNPJ', name: 'cnpj', value: s.cnpj, inputmode: 'numeric', hint: 'Aparece no cabeçalho e no final do PDF.' })}
      <div class="fgrid">
        ${field({ label: 'Telefone', name: 'phone', value: s.phone, type: 'tel', inputmode: 'tel' })}
        ${field({ label: 'WhatsApp', name: 'whatsapp', value: s.whatsapp, type: 'tel', inputmode: 'tel' })}
      </div>
      ${field({ label: 'Região de atendimento', name: 'region', value: s.region })}
      ${field({ label: 'Chave Pix (opcional)', name: 'pixKey', value: s.pixKey, hint: 'Se preencher, aparece no PDF e na mensagem de pagamento.' })}
    </div>

    <div class="card flat fgroup" id="sec-logo">
      <h3>Logo</h3>
      <div style="display:flex;gap:14px;align-items:center">
        <img id="logoPrev" src="${esc(s.logo || 'assets/logo-512.png')}" alt="Logo atual" width="84" height="84" style="border-radius:16px;background:var(--navy);padding:6px">
        <div class="fgroup" style="flex:1;gap:8px">
          <label class="btn secondary sm" style="cursor:pointer">${icon('image')} Trocar logo<input type="file" accept="image/*" id="logoFile" hidden></label>
          <button type="button" class="btn ghost sm" id="logoReset" ${s.logo ? '' : 'disabled'}>Usar logo padrão</button>
        </div>
      </div>
      <small class="hint">Use PNG com fundo transparente para ficar bonito no cabeçalho azul do PDF.</small>
    </div>

    <div class="card flat fgroup" id="sec-orcamento">
      <h3>Padrões do orçamento</h3>
      ${field({ label: 'Validade padrão (dias)', name: 'validityDays', value: s.validityDays, inputmode: 'numeric' })}
      ${textarea({ label: 'Formas de pagamento (uma por linha)', name: 'paymentMethods', value: (s.paymentMethods || []).join('\n'), rows: 4 })}
      ${textarea({ label: 'Serviços incluídos (texto padrão)', name: 'includedDefault', value: s.includedDefault, rows: 2 })}
      ${textarea({ label: 'Preparação das superfícies (texto padrão)', name: 'preparationDefault', value: s.preparationDefault, rows: 2 })}
      ${textarea({ label: 'Condições comerciais (uma por linha)', name: 'termsDefault', value: s.termsDefault, rows: 4 })}
      <small class="hint">Esses textos entram em cada orçamento novo e podem ser mudados no próprio orçamento.</small>
    </div>

    <div class="card flat fgroup" id="sec-cartao">
      <h3>Simulador do cartão (só para você)</h3>
      ${field({ label: 'Parcelar em até', name: 'cardMax', value: s.card?.max || 12, inputmode: 'numeric', suffix: 'x' })}
      <div class="note">Uso interno para negociar: <b>não aparece no PDF</b>. Copie as taxas do seu app <b>InfinitePay</b>. O simulador repassa a taxa para você receber o valor cheio: <b>valor no cartão = valor ÷ (1 − taxa)</b>.</div>
      <div class="fgrid three">${Array.from({ length: 12 }, (_, i) => field({ label: i === 0 ? 'À vista (1x)' : `${i + 1}x`, name: `rate${i}`, value: toInput(rates[i]), inputmode: 'decimal', suffix: '%', placeholder: '0,00' })).join('')}</div>
      <div><span class="flabel">Exemplo com um orçamento de R$ 1.000,00</span><div id="cardEx" style="margin-top:6px"></div></div>
    </div>

    <div class="formbar"><button class="btn primary" type="submit">${icon('check')} Salvar configurações</button></div>
  </form>

  <div class="card fgroup" id="sec-backup">
    <h3>Seus dados e backup</h3>
    <div class="row"><span>Onde ficam os dados</span><span>Neste aparelho (funciona sem internet)</span></div>
    <div class="row"><span>Proteção contra limpeza</span><span>${info.persisted === true ? '<span class="pos">Ativada</span>' : info.persisted === false ? '<span class="goldtxt">Não garantida</span>' : 'Indisponível'}</span></div>
    <div class="row"><span>Espaço usado</span><span>${mb(info.usage)}</span></div>
    <div class="row"><span>Último backup</span><span>${s.lastBackupAt ? `${dateTimeBR(s.lastBackupAt)} (${relTime(s.lastBackupAt)})` : '<span class="goldtxt">Nunca</span>'}</span></div>
    <div class="note">Para não perder nada se o celular for trocado, perdido ou formatado, faça um backup toda semana e guarde o arquivo no iCloud Drive, Google Drive ou mande para você mesmo no WhatsApp. O backup inclui clientes, orçamentos, obras, financeiro, fotos e configurações.</div>
    ${info.persisted === false ? `<button class="btn ghost" id="persist">${icon('shield')} Pedir proteção contra limpeza</button>` : ''}
    <button class="btn primary" id="export">${icon('download')} Fazer backup agora</button>
    <label class="btn secondary" style="cursor:pointer">${icon('history')} Restaurar um backup<input type="file" accept="application/json,.json" id="importFile" hidden></label>
  </div>

  <div class="card" id="sec-historico">
    <h3>Histórico de alterações</h3>
    ${hist.length ? hist.slice(0, 200).map(e => `<div class="row"><span style="color:var(--white)">${esc(e.summary)}</span><span class="muted small nowrap">${dateTimeBR(e.at)}</span></div>`).join('') : '<span class="muted small">Nenhuma alteração registrada ainda.</span>'}
  </div>
  <p class="muted small" style="text-align:center">Bruno Alves Pinturas · versão 1.0</p>
  </div>`;

  return {
    title: 'Configurações', html, back: true, tab: 'mais',
    mount(root) {
      const f = root.querySelector('#f');
      let logo = s.logo;
      const ex = () => {
        const r = Array.from({ length: 12 }, (_, i) => { const v = parseNum(f[`rate${i}`].value); return Number.isFinite(v) ? v : null; });
        root.querySelector('#cardEx').innerHTML = cardPreview(1000, { card: { rates: r, max: Math.min(12, Math.max(1, parseInt(f.cardMax.value, 10) || 12)) } }).replace(/<div class="banner"[\s\S]*?<\/div>/, '');
      };
      ex();
      f.addEventListener('input', e => { setDirty(true); if (e.target.name?.startsWith('rate') || e.target.name === 'cardMax') ex(); });

      root.querySelector('#logoFile').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        if (!file.type.startsWith('image/')) { toast('Escolha uma imagem.', 'error'); return; }
        const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file); });
        const size = 512; const c = document.createElement('canvas'); c.width = size; c.height = size;
        const r = Math.min(size / img.width, size / img.height);
        c.getContext('2d').drawImage(img, (size - img.width * r) / 2, (size - img.height * r) / 2, img.width * r, img.height * r);
        logo = c.toDataURL('image/png');
        root.querySelector('#logoPrev').src = logo;
        root.querySelector('#logoReset').disabled = false;
        setDirty(true);
      });
      root.querySelector('#logoReset').addEventListener('click', () => {
        logo = null; root.querySelector('#logoPrev').src = 'assets/logo-512.png'; root.querySelector('#logoReset').disabled = true; setDirty(true);
      });

      onSubmit(f, async () => {
        clearErrors(f);
        const d = formData(f);
        if (!d.companyName) return setError(f, 'companyName', 'Informe o nome da empresa.');
        if (d.cnpj && digits(d.cnpj).length !== 14) return setError(f, 'cnpj', 'O CNPJ deve ter 14 números.');
        const validity = parseInt(d.validityDays, 10);
        if (!(validity > 0 && validity <= 365)) return setError(f, 'validityDays', 'Informe de 1 a 365 dias.');
        const max = parseInt(d.cardMax, 10);
        if (!(max >= 1 && max <= 12)) return setError(f, 'cardMax', 'De 1 a 12 parcelas.');
        const rates = [];
        for (let i = 0; i < 12; i++) {
          const raw = d[`rate${i}`];
          if (raw === '') { rates.push(null); continue; }
          const v = parseNum(raw);
          if (!Number.isFinite(v) || v < 0 || v >= 50) return setError(f, `rate${i}`, 'Taxa inválida.');
          rates.push(v);
        }
        await saveSettings({
          companyName: d.companyName, ownerName: d.ownerName, slogan: d.slogan, cnpj: formatCnpj(d.cnpj),
          phone: d.phone, whatsapp: d.whatsapp, region: d.region, pixKey: d.pixKey, logo,
          validityDays: validity,
          paymentMethods: d.paymentMethods.split('\n').map(x => x.trim()).filter(Boolean),
          includedDefault: d.includedDefault, preparationDefault: d.preparationDefault, termsDefault: d.termsDefault,
          card: { max, rates },
        });
        setDirty(false);
        toast('Configurações salvas');
        go('#/config', { replace: true });
      });

      root.querySelector('#persist')?.addEventListener('click', async () => {
        const ok = await requestPersistence();
        toast(ok ? 'Proteção ativada' : 'O navegador não liberou. Instale o app na tela de início e faça backups.', ok ? 'ok' : 'warn');
        if (ok) go('#/config?sec=backup', { replace: true });
      });

      root.querySelector('#export').addEventListener('click', async e => {
        const btn = e.currentTarget;
        if (btn.disabled) return;
        btn.disabled = true;
        try {
          const data = await exportBackup();
          const blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
          const name = `backup-bruno-alves-pinturas-${new Date().toISOString().slice(0, 10)}.json`;
          const file = new File([blob], name, { type: 'application/json' });
          const r = await shareReady(file, { heading: 'Backup pronto', message: 'Guarde no iCloud Drive, Google Drive ou mande para você mesmo no WhatsApp.', title: 'Backup Bruno Alves Pinturas' });
          if (r === 'cancelled' || r === 'blocked') return;
          await saveSettings({ lastBackupAt: Date.now() }, 'Backup feito');
          toast(r === 'downloaded' ? 'Backup baixado. Guarde o arquivo em local seguro.' : 'Backup salvo');
          go('#/config?sec=backup', { replace: true });
        } catch (err) { console.error(err); toast('Erro ao gerar backup: ' + err.message, 'error'); }
        finally { btn.disabled = false; }
      });

      root.querySelector('#importFile').addEventListener('change', async e => {
        const file = e.target.files[0]; if (!file) return;
        let data;
        try { data = JSON.parse(await file.text()); } catch { toast('Arquivo inválido: não é um backup.', 'error'); e.target.value = ''; return; }
        const n = k => (Array.isArray(data?.[k]) ? data[k].length : 0);
        const ok = await confirmDialog({
          title: 'Restaurar backup?',
          message: `Backup de ${data?.exportedAt ? new Date(data.exportedAt).toLocaleString('pt-BR') : 'data desconhecida'}: ${n('clients')} clientes, ${n('quotes')} orçamentos, ${n('jobs')} obras, ${n('photos')} fotos.\n\nOs dados atuais deste aparelho serão SUBSTITUÍDOS. Se tiver dúvida, faça um backup antes.`,
          confirmText: 'Substituir e restaurar', danger: true,
        });
        e.target.value = '';
        if (!ok) return;
        try {
          await importBackup(data);
          toast('Backup restaurado');
          go('#/', { replace: true });
        } catch (err) { toast(err.message, 'error'); }
      });

      if (query.sec) root.querySelector(`#sec-${query.sec}`)?.scrollIntoView({ block: 'start' });
    },
  };
}
