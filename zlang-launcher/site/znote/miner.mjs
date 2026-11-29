// Miner di riferimento ZNOTE (TESTNET) · ZLang by ZDOS · ZDOS1.3
// Si usa SOLO su hardware di chi lo lancia (flag obbligatorio). Mai sul VPS ZDOS, mai in browser o su telefoni altrui.
// Uso: node miner.mjs --server http://127.0.0.1:4241 --wallet <indirizzo Solana> --device pc --shares 5 --own-hardware
import crypto from 'node:crypto';
import os from 'node:os';
const a = Object.fromEntries(process.argv.slice(2).reduce((acc, v, i, arr) => v.startsWith('--') ? [...acc, [v.slice(2), arr[i + 1]?.startsWith('--') || arr[i + 1] === undefined ? true : arr[i + 1]]] : acc, []));
if (!a['own-hardware']) { console.error('Rifiuto di partire: aggiungi --own-hardware per confermare che e\' hardware tuo.'); process.exit(2); }
if (!a.server || !a.wallet) { console.error('Servono --server e --wallet'); process.exit(2); }
const host = os.hostname().toLowerCase();
if (/contabo|vmi\d|zdos-vps/.test(host)) { console.error('Questo sembra il VPS: il mining qui e\' vietato.'); process.exit(3); }
const device = a.device || 'pc', max = Number(a.shares || 5);
let ok = 0;
for (let i = 0; i < max; i++) {
  const r = await fetch(`${a.server}/job?wallet=${a.wallet}&device=${device}`); const j = await r.json();
  if (!r.ok) { console.log('job:', r.status, j.error); break; }
  const t0 = Date.now(); let n = 0;
  for (; n <= j.range[1]; n++) if (crypto.createHash('sha256').update(j.seed + n).digest('hex') === j.expectedHash) break;
  const ms = Date.now() - t0;
  const s = await fetch(`${a.server}/submit`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wallet: a.wallet, device, jobId: j.jobId, nonce: n }) });
  const sj = await s.json();
  console.log(`share ${i + 1}: diff=${j.difficulty} nonce=${n} ${ms}ms (${Math.round(n / Math.max(ms, 1) * 1000)} H/s) ->`, s.status, sj.accepted ? `ACCETTATA +${sj.reward} saldo ${sj.balance}` : sj.error);
  if (sj.accepted) ok++; if (sj.capReached) { console.log('tetto giornaliero raggiunto'); break; }
}
console.log(`fatto: ${ok}/${max} share accettate (TESTNET, nessun valore)`);
