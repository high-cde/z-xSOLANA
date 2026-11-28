/* Wrapper SVG sul nucleo MIT di node-qrcode (Kazuhiko Arase / Ryan Day). Vedi vendor/qrcode-LICENSE. */
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const QR = require('./vendor/qrcode-core/qrcode.js');

export function qrSvg(text, opts = {}) {
  const qr = QR.create(String(text), { errorCorrectionLevel: 'M' });
  const size = qr.modules.size;
  const pad = 2;
  const fg = opts.fg || '#2a0c1a';
  const bg = opts.bg || '#fffaf4';
  const dim = size + pad * 2;
  let d = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (qr.modules.get(r, c)) d += `M${c + pad},${r + pad}h1v1h-1z`;
    }
  }
  const w = opts.width || 180;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${dim} ${dim}" width="${w}" height="${w}" shape-rendering="crispEdges" role="img" aria-label="Codice QR"><rect width="${dim}" height="${dim}" fill="${bg}"/><path fill="${fg}" d="${d}"/></svg>`;
}
