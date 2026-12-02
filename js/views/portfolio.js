import { list } from '../store.js';
import { db } from '../db.js';
import { esc, normalize } from '../format.js';
import { icon, empty, viewer, toast } from '../ui.js';
import { STAGES } from '../photos.js';
import { openPhoto } from './jobs.js';

export async function view({ query, go }) {
  const [photos, clients] = await Promise.all([db.all('photos'), list('clients')]);
  const byId = Object.fromEntries(clients.map(c => [c.id, c]));
  photos.sort((a, b) => b.createdAt - a.createdAt);
  const types = [...new Set(photos.map(p => (p.serviceType || '').trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const selected = photos.filter(p => p.selected);

  const html = `<div class="page">
    <div class="note">Galeria interna das suas obras. Nada é publicado: você escolhe as fotos e mostra ao cliente pelo celular ou compartilha manualmente. Para adicionar fotos, abra uma obra.</div>
    ${selected.length ? `<button class="btn primary block" id="present">${icon('eye')} Apresentar ${selected.length} foto(s) selecionada(s)</button>` : ''}
    <div class="chips" id="fmode">${[['', 'Todos'], ['pares', 'Antes e Depois'], ['interna', 'Interna'], ['externa', 'Externa'], ['sel', '★ Selecionadas']].map(([k, l], i) => `<button class="chip ${i === 0 ? 'on' : ''}" data-v="${k}">${l}</button>`).join('')}</div>
    <div id="grid"></div>
  </div>`;

  return {
    title: 'Portfólio', html, back: '#/mais', tab: 'mais',
    mount(root) {
      let mode = '';
      const isExt = p => /extern|fachada|muro/.test(normalize(p.serviceType));
      const lab = p => STAGES.find(x => x.key === p.stage)?.label || '';
      const tile = p => `<button class="photo" data-photo="${p.id}" aria-label="Abrir foto ${esc(lab(p))}"><img src="${p.thumb}" alt="" loading="lazy"><span class="lab">${esc(lab(p))}</span>${p.selected ? `<span class="star">${icon('star')}</span>` : ''}</button>`;
      const draw = () => {
        const grid = root.querySelector('#grid');
        if (mode === 'pares') {
          const byJob = new Map();
          for (const p of photos) { if (!p.jobId) continue; const g = byJob.get(p.jobId) || []; g.push(p); byJob.set(p.jobId, g); }
          const pairs = [...byJob.values()].map(g => {
            const sorted = g.slice().sort((a, b) => a.createdAt - b.createdAt);
            return [sorted.find(p => p.stage === 'antes'), sorted.reverse().find(p => p.stage === 'depois')];
          }).filter(([a, d]) => a && d);
          grid.innerHTML = pairs.length ? `<div class="pairs">${pairs.map(([a, d]) => `<div class="pair">${tile(a)}<span class="arrow">${icon('arrowr')}</span>${tile(d)}</div><p class="muted small" style="margin:-6px 0 0">${esc(byId[a.clientId]?.name || '')}${a.serviceType ? ' · ' + esc(a.serviceType) : ''}</p>`).join('')}</div>`
            : empty('image', 'Nenhum antes e depois ainda', 'Quando uma obra tiver foto de "Antes" e de "Depois", ela aparece aqui lado a lado.');
          return;
        }
        const r = photos.filter(p => !mode || (mode === 'sel' ? p.selected : mode === 'externa' ? isExt(p) : !isExt(p)));
        grid.innerHTML = r.length ? `<div class="photos two">${r.map(tile).join('')}</div>`
          : empty('image', photos.length ? 'Nenhuma foto com esse filtro' : 'Nenhuma foto ainda', photos.length ? '' : 'Abra uma obra e adicione fotos de antes, durante e depois.', photos.length ? '' : '<a class="btn primary" href="#/obras">Ver obras</a>');
      };
      root.querySelector('#fmode').addEventListener('click', e => {
        const b = e.target.closest('[data-v]'); if (!b) return;
        mode = b.dataset.v; root.querySelectorAll('#fmode .chip').forEach(x => x.classList.toggle('on', x === b)); draw();
      });
      draw();
      root.addEventListener('click', e => {
        const b = e.target.closest('[data-photo]'); if (!b) return;
        const p = photos.find(x => x.id === b.dataset.photo);
        if (p) openPhoto(p, () => go(location.hash, { replace: true }));
      });
      root.querySelector('#present')?.addEventListener('click', () => {
        const urls = selected.map(p => p.blob ? URL.createObjectURL(p.blob) : p.thumb);
        viewer(`<div class="vbody" id="vb">${selected.map((p, i) => `<div class="vslide"><img src="${urls[i]}" alt=""><p>${esc(STAGES.find(s => s.key === p.stage)?.label || '')}${p.serviceType ? ' · ' + esc(p.serviceType) : ''} — ${i + 1} de ${selected.length}</p></div>`).join('')}</div>
          <div class="vbar"><button class="btn secondary sm" data-n="-1">‹ Anterior</button><button class="btn secondary sm" data-n="1">Próxima ›</button></div>`, (wrap) => {
          const vb = wrap.querySelector('#vb');
          const step = d => vb.scrollBy({ left: d * vb.clientWidth, behavior: 'smooth' });
          wrap.addEventListener('click', e => { const b = e.target.closest('[data-n]'); if (b) step(+b.dataset.n); });
          wrap.addEventListener('keydown', e => { if (e.key === 'ArrowRight') step(1); if (e.key === 'ArrowLeft') step(-1); });
          wrap.tabIndex = -1; wrap.focus();
        });
      });
    },
  };
}
