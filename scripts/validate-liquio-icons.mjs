import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '../public');
const read = name => readFile(path.join(root, name));
for (const [name, size] of [
  ['assets/apple-touch-icon.png', 180],
  ['assets/icon-192.png', 192],
  ['assets/icon-512.png', 512],
  ['assets/favicon-32.png', 32],
]) {
  const png = await read(name);
  assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', name);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [size, size], name);
}

const ico = await read('favicon.ico');
assert.equal(ico.readUInt16LE(0), 0);
assert.equal(ico.readUInt16LE(2), 1);
const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16]);
for (const size of [16, 32, 48, 64]) assert.ok(sizes.includes(size), 'ICO ' + size);

const manifest = JSON.parse(await read('manifest.webmanifest'));
assert.equal(manifest.short_name, 'GDSantos');
assert.equal(manifest.start_url, '/pt/');
assert.equal(manifest.display, 'standalone');
for (const size of ['192x192', '512x512']) assert.ok(manifest.icons.some(icon => icon.sizes === size));

for (const locale of ['pt', 'en', 'es']) {
  for (const page of ['index.html', 'projetos.html', 'orliqme.html', 'cuthub.html', 'dashliq.html', 'projeto/index.html']) {
    const html = (await read(locale + '/' + page)).toString();
    for (const asset of ['/assets/apple-touch-icon.png', '/assets/favicon-32.png', '/assets/favicon.svg', '/favicon.ico', '/manifest.webmanifest']) {
      assert.ok(html.includes('href="' + asset), locale + '/' + page + ': ' + asset);
    }
  }
}

const svg = (await read('assets/favicon.svg')).toString();
assert.match(svg, /<path\b[^>]*fill="#e63950"/);
assert.doesNotMatch(svg, /<(?:rect|image|text)\b|background\s*:/i);
console.log('Órbita transparente, quatro tamanhos ICO e ícones PWA: 18 páginas OK.');
