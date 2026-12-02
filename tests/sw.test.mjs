// Confere o cache offline: todo arquivo que o app usa precisa estar na lista do sw.js, e todo item da lista precisa existir.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');
const assets = JSON.parse('[' + sw.match(/const ASSETS = \[([\s\S]*?)\];/)[1].replace(/'/g, '"').replace(/,\s*$/, '') + ']');

const walk = d => fs.readdirSync(path.join(root, d), { withFileTypes: true })
  .flatMap(e => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));

test('todo item do cache existe', () => {
  for (const a of assets) if (a !== './') assert.ok(fs.existsSync(path.join(root, a)), `Falta o arquivo ${a}`);
});

test('todo arquivo do app está no cache', () => {
  const used = ['index.html', 'manifest.webmanifest', ...walk('js'), ...walk('css'), ...walk('fonts'), ...walk('vendor')]
    .filter(f => !f.endsWith('.md') && !f.endsWith('LICENSE') && !f.endsWith('.txt'));
  for (const f of used) assert.ok(assets.includes('./' + f.split(path.sep).join('/')), `${f} não está na lista ASSETS do sw.js`);
});

test('versão do cache definida', () => {
  assert.match(sw, /const VERSION = 'bap-v\d+';/);
});
