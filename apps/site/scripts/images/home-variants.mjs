import { mkdir, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

const images = 'public/imagens';
const icons = 'public/icones';
const compactIcons = join(icons, 'compactos');
await mkdir(compactIcons, { recursive: true });

const categories = join(images, 'categorias');
await Promise.all([
  sharp(join(images, 'fachada.webp'))
    .resize(480, 720, { fit: 'cover', position: 'centre' })
    .webp({ quality: 70 })
    .toFile(join(images, 'fachada-mobile.webp')),
  sharp(join(images, 'fachada.webp'))
    .resize({ width: 1440, withoutEnlargement: true })
    .webp({ quality: 65 })
    .toFile(join(images, 'fachada-desktop.webp')),
  sharp('public/logo-mega-equipamentos-branca-96px.png')
    .webp({ quality: 85 })
    .toFile('public/logo-mega-equipamentos-branca-96px.webp'),
  ...(await readdir(categories, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map(({ name }) =>
      sharp(join(categories, name, 'card.webp'))
        .resize(480, 320, { fit: 'cover' })
        .webp({ quality: 70 })
        .toFile(join(categories, name, 'card-small.webp')),
    ),
  ...(await readdir(icons))
    .filter((name) => name.endsWith('.png'))
    .map((name) =>
      sharp(join(icons, name))
        .resize(192, 192, { fit: 'contain', background: '#00000000' })
        .webp({ quality: 82 })
        .toFile(join(compactIcons, name.replace(/\.png$/, '.webp'))),
    ),
]);
