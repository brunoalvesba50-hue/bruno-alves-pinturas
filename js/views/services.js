import { list, get, save, remove } from '../store.js';
import { serviceThumb } from '../brand.js';
import { UNITS } from '../calc.js';
import { esc, money, parseNum, toInput } from '../format.js';
import { icon, onSubmit, field, textarea, select, empty, formData, setError, clearErrors, confirmDialog, toast } from '../ui.js';

export async function listView() {
  const services = (await list('services')).sort((a, b) => (a.order ?? 999) - (b.order ?? 999) || a.name.localeCompare(b.name, 'pt-BR'));
  const noPrice = services.filter(s => !(Number(s.price) > 0)).length;
  const html = `<div class="page">
    <div class="note">Os preços são seus: toque em um serviço para definir ou mudar o valor. Eles aparecem como sugestão no orçamento e podem ser ajustados em cada orçamento.</div>
    ${noPrice ? `<div class="banner">${icon('ruler')}<span>${noPrice} sem preço definido.</span></div>` : ''}
    <div class="list">${services.length ? services.map(s => `
      <a class="item dark" href="#/servicos/${s.id}">
        <span class="thumb">${serviceThumb(s.name)}</span>
        <span class="main"><span class="t">${esc(s.name)}${s.active === false ? ' <small class="muted">(inativo)</small>' : ''}</span>
          <span class="s">${Number(s.price) > 0 ? `<b class="goldtxt">${money(s.price)}</b> / ${esc(UNITS[s.unit || 'm2'].short)}` : '<span class="pill warn">Sem preço</span>'}</span></span>
        ${icon('chev', 'chev')}
      </a>`).join('') : empty('ruler', 'Nenhum serviço', 'Cadastre os serviços que você oferece.')}</div>
    <a class="btn primary block" href="#/servicos/novo">${icon('plus')} Novo serviço</a>
  </div>`;
  return { title: 'Serviços', html, back: '#/mais', tab: 'mais', action: `<a class="iconbtn" href="#/servicos/novo" aria-label="Novo serviço">${icon('plus')}</a>` };
}

export async function formView({ params, go, setDirty }) {
  const isEdit = !!params.id;
  const s = isEdit ? await get('services', params.id) : { name: '', description: '', unit: 'm2', price: null, notes: '', active: true };
  if (isEdit && !s) return { title: 'Serviço', html: `<div class="page">${empty('ruler', 'Serviço não encontrado', '')}</div>`, back: '#/servicos' };

  const html = `<div class="page"><form id="f" novalidate>
    <div class="card flat fgroup">
      ${field({ label: 'Nome do serviço', name: 'name', value: s.name, required: true })}
      ${textarea({ label: 'Descrição', name: 'description', value: s.description, rows: 2, hint: 'Aparece no PDF do orçamento.' })}
      <div class="fgrid">
        ${select({ label: 'Unidade de cobrança', name: 'unit', value: s.unit || 'm2', options: Object.entries(UNITS).map(([k, u]) => ({ value: k, label: u.label })) })}
        ${field({ label: UNITS[s.unit || 'm2'].priceLabel, name: 'price', value: toInput(s.price), inputmode: 'decimal', prefix: 'R$', placeholder: '0,00' })}
      </div>
      ${textarea({ label: 'Observações', name: 'notes', value: s.notes, rows: 2 })}
      <label class="check"><input type="checkbox" name="active" ${s.active !== false ? 'checked' : ''}> Serviço ativo (aparece no orçamento)</label>
    </div>
    <div class="formbar">
      ${isEdit ? `<button type="button" class="btn danger" id="del" aria-label="Excluir serviço">${icon('trash')}</button>` : ''}
      <button class="btn primary" type="submit">${icon('check')} Salvar serviço</button>
    </div>
  </form></div>`;

  return {
    title: isEdit ? 'Editar serviço' : 'Novo serviço', html, back: '#/servicos', tab: 'mais',
    mount(root) {
      const f = root.querySelector('#f');
      f.addEventListener('input', () => setDirty(true));
      f.unit.addEventListener('change', () => {
        f.querySelector('label[for="f-price"] .flabel').textContent = UNITS[f.unit.value].priceLabel;
      });
      onSubmit(f, async () => {
        clearErrors(f);
        const d = formData(f);
        if (d.name.length < 2) return setError(f, 'name', 'Informe o nome do serviço.');
        const price = d.price === '' ? null : parseNum(d.price);
        if (d.price !== '' && (!Number.isFinite(price) || price < 0)) return setError(f, 'price', 'Valor inválido. Ex.: 18,50');
        await save('services', { ...s, ...d, price }, isEdit ? `Serviço atualizado: ${d.name}` : `Novo serviço: ${d.name}`);
        setDirty(false);
        toast('Serviço salvo');
        go('#/servicos', { replace: true });
      });
      root.querySelector('#del')?.addEventListener('click', async () => {
        const ok = await confirmDialog({ title: 'Excluir serviço?', message: `"${s.name}" sai da tabela. Orçamentos já feitos não mudam.`, confirmText: 'Excluir', danger: true });
        if (!ok) return;
        await remove('services', s.id, `Serviço excluído: ${s.name}`);
        setDirty(false);
        toast('Serviço excluído');
        go('#/servicos', { replace: true });
      });
    },
  };
}
