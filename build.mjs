// Arma la app completa en _site/
import { execSync } from 'node:child_process';
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import sharp from 'sharp';
rmSync('_site', { recursive: true, force: true });
mkdirSync('_site/fonts', { recursive: true });
mkdirSync('_site/icons');
for (const f of ['index.html', 'app.js', 'calc.js', 'mezclas.js', 'guardados.js', 'sw.js', 'manifest.webmanifest']) cpSync(f, '_site/' + f);
const fuente = (paquete, f) => cpSync('node_modules/@fontsource/' + paquete + '/files/' + f, '_site/fonts/' + f);
for (const w of [500, 600, 700]) fuente('barlow', 'barlow-latin-' + w + '-normal.woff2');
fuente('barlow-semi-condensed', 'barlow-semi-condensed-latin-700-normal.woff2');
cpSync('node_modules/jspdf/dist/jspdf.umd.min.js', '_site/jspdf.umd.min.js');
for (const n of [180, 192, 512]) await sharp('icon.svg').resize(n, n).png().toFile('_site/icons/icon-' + n + '.png');
execSync('npx tailwindcss -i input.css -o _site/app.css', { stdio: 'inherit' });
