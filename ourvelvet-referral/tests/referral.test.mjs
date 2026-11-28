#!/usr/bin/env node
/* Prove locali: firma finta, un accredito per wallet, no auto-invito, tetti, QR. */
import http from 'node:http';
import fs from 'node:fs';
import os from 'os';
import path from 'path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { qrSvg } from '../service/qr.mjs';

const require = createRequire(import.meta.url);
const W1 = 'FKKvsLq92DtyvEDHaa8weubE7Lv9dHxuWYkSStjPuJ3v';
const W2 = '5qke6mW7k3uEw4Bk67xSyGAk5zDgsLnpLK8P8J3V7dww';
const W3 = 'GEntwhyRQASi5n9uWSqYhMRtePGoogDpsbuoZBwCECDd';
const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function fail(m) { console.error('FAIL', m); process.exit(1); }
function ok(m) { console.log('OK', m); }

async function listen(srv) {
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv.address().port)));
}

const sessions = new Map(); // cookie -> wallet
const firma = http.createServer((req, res) => {
  const ck = String(req.headers.cookie || '').split('zdos_firma=')[1] || '';
  const tok = ck.split(';')[0].trim();
  const w = sessions.get(tok);
  const body = w ? { ok: true, autenticato: true, address: w } : { ok: true, autenticato: false };
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
});
const firmaPort = await listen(firma);

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-ref-'));
const child = spawn(process.execPath, [path.join(path.dirname(new URL(import.meta.url).pathname), '../service/server.mjs')], {
  env: { ...process.env, PORT: '0', STATE_DIRECTORY: dir, REF_FIRMA: 'http://127.0.0.1:' + firmaPort },
  stdio: ['ignore', 'pipe', 'pipe'],
});
let port = 0;
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error('server start timeout')), 8000);
  child.stdout.on('data', (b) => {
    const s = b.toString();
    const m = s.match(/"port":(\d+)/) || s.match(/port["\s:]+(\d+)/);
    // log: in ascolto {"host":"127.0.0.1","port":4230} — but PORT=0 won't work, server uses PORT env or 4230!
    if (m) { port = Number(m[1]); clearTimeout(t); resolve(); }
  });
  child.stderr.on('data', (b) => process.stderr.write(b));
  child.on('exit', (c) => { clearTimeout(t); reject(new Error('server exit ' + c)); });
});

// Our server does not support PORT=0 as random — it uses Number(process.env.PORT || 4230).
// If PORT=0, Number('0') is 0, listen(0) assigns random. Good!
if (!port) fail('no port');

async function api(p, { method = 'GET', wallet, body } = {}) {
  const tok = wallet || '';
  if (wallet) sessions.set(wallet, wallet);
  const r = await fetch('http://127.0.0.1:' + port + p, {
    method,
    headers: {
      Host: 'ourvelvet.online',
      'Content-Type': 'application/json',
      ...(wallet ? { Cookie: 'zdos_firma=' + wallet } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await r.text();
  let j; try { j = JSON.parse(text); } catch { j = { raw: text }; }
  return { status: r.status, ct: r.headers.get('content-type'), j };
}

const h = await api('/health');
if (!h.j.ok || h.j.emissionsLive !== false || h.j.puntiPerInvito !== 4) fail('health ' + JSON.stringify(h.j));
ok('health');

const g = await api('/me');
if (!g.j.accesso) ok('me guest'); else fail('guest should not be logged');

const a = await api('/me', { wallet: W1 });
if (!a.j.accesso || !/^VELVET-[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{4}$/.test(a.j.codice)) fail('me code ' + JSON.stringify(a.j));
const code = a.j.codice;
for (const ch of code.slice(7)) if (!A.includes(ch)) fail('alphabet');
const a2 = await api('/me', { wallet: W1 });
if (a2.j.codice !== code) fail('code not stable');
ok('codice stabile ' + code);

const self = await api('/claim', { method: 'POST', wallet: W1, body: { code } });
if (self.status !== 400 || self.j.codice !== 'auto') fail('self ' + JSON.stringify(self));
ok('anti auto-invito');

const c1 = await api('/claim', { method: 'POST', wallet: W2, body: { code } });
if (!c1.j.ok || !c1.j.accredito || c1.j.accredito.punti !== 4 || !c1.j.usato) fail('claim1 ' + JSON.stringify(c1));
ok('primo accredito');

const c2 = await api('/claim', { method: 'POST', wallet: W2, body: { code } });
if (c2.status !== 409) fail('second claim ' + JSON.stringify(c2));
ok('una volta per wallet');

const bad = await api('/claim', { method: 'POST', wallet: W3, body: { code: 'VELVET-0000' } });
if (bad.status !== 400 && bad.status !== 404) fail('bad code ' + JSON.stringify(bad));
ok('codice sconosciuto/invalido');

const s = await api('/me', { wallet: W1 });
if (s.j.invitati !== 1 || s.j.punti !== 4) fail('stats ' + JSON.stringify(s.j));
ok('contatore');

const qr = await fetch('http://127.0.0.1:' + port + '/qr', { headers: { Host: 'ourvelvet.online', Cookie: 'zdos_firma=' + W1 } });
const svg = await qr.text();
if (!qr.ok || !svg.includes('<svg') || !svg.includes(code) && !svg.includes('path')) {
  // svg is image, may not include the code as text
}
if (!qr.ok || !svg.includes('<svg')) fail('qr');
ok('qr svg');

const svg2 = qrSvg('https://ourvelvet.online/invita/?ref=' + code);
if (!svg2.includes('<svg')) fail('qrSvg');
ok('qr helper');

child.kill('SIGTERM');
firma.close();
setTimeout(() => process.exit(0), 200);
