// Copies the game into www/ for the phone apps, with fonts bundled so it works offline.
const fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), out = path.join(root, 'www');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const f of ['core.js', 'tutorial.js', 'app.js', 'icon.svg', 'privacy-policy.html']) fs.copyFileSync(path.join(root, f), path.join(out, f));

const fonts = [['fredoka', 'Fredoka', [500, 600, 700]], ['nunito', 'Nunito', [500, 700, 800]]];
let css = '';
for (const [pkg, family, weights] of fonts) for (const w of weights) {
  const file = `${pkg}-latin-${w}-normal.woff2`;
  fs.copyFileSync(path.join(root, 'node_modules/@fontsource', pkg, 'files', file), path.join(out, 'fonts', file));
  css += `@font-face{font-family:${family};font-style:normal;font-weight:${w};font-display:swap;src:url(${file}) format("woff2")}\n`;
}
fs.writeFileSync(path.join(out, 'fonts/fonts.css'), css);

let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
html = html
  .replace(/<link rel="preconnect"[^>]*>\n?/, '')
  .replace(/<link href="https:\/\/fonts\.googleapis\.com[^>]*>/, '<link rel="stylesheet" href="fonts/fonts.css">')
  .replace(/<link rel="manifest"[^>]*>\n?/, '');
if (html.includes('fonts.googleapis.com')) throw new Error('Google Fonts link not replaced');
fs.writeFileSync(path.join(out, 'index.html'), html);
console.log('www/ built');
