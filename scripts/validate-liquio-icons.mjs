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
  assert.equal(png[25], 6, name + ': RGBA');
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
const version = '?v=orbita3';
for (const size of [192, 512]) {
  assert.ok(manifest.icons.some(icon => icon.sizes === size + 'x' + size &&
    icon.src === '/assets/icon-' + size + '.png' + version));
}

const browserIcons = ['/assets/favicon-32.png', '/assets/favicon.svg', '/favicon.ico'];
const installIcons = ['/assets/apple-touch-icon.png', '/manifest.webmanifest'];
const pages = ['index.html'];
for (const locale of ['pt', 'en', 'es']) {
  for (const page of ['index.html', 'projetos.html', 'orliqme.html', 'cuthub.html', 'dashliq.html', 'projeto/index.html']) {
    pages.push(locale + '/' + page);
  }
}
for (const page of pages) {
  const html = (await read(page)).toString();
  for (const asset of [...browserIcons, ...installIcons]) {
    assert.ok(html.includes('href="' + asset + version + '"'), page + ': ' + asset);
  }
}
for (const demo of ['orliq-live', 'dashliq-live']) {
  const page = 'submerso/projects/' + demo + '/index.html';
  const html = (await read(page)).toString();
  for (const asset of browserIcons) {
    assert.ok(html.includes('href="' + asset + version + '"'), page + ': ' + asset);
  }
}

const svg = (await read('assets/favicon.svg')).toString();
assert.match(svg, /<path\b[^>]*fill="#e63950"/);
assert.doesNotMatch(svg, /<(?:rect|image|text)\b|background\s*:/i);
console.log('Orbita: 21 paginas, quatro tamanhos ICO e icones PWA validados.');
