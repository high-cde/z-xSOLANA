// E2E del flusso ZLang Launcher. USO: node e2e.mjs <rpc> <keyfile> [spl|t22] [--lock]
// SOLO devnet / validator locale. Rifiuta qualsiasi RPC che sembri mainnet.
import fs from 'fs';
import { createHash } from 'crypto';
const [rpc, keyfile, std = 'spl', ...flags] = process.argv.slice(2);
if (!rpc || /mainnet/i.test(rpc)) { console.error('RPC mancante o mainnet: rifiutato'); process.exit(2); }
const core = await import('./out/core.js');
const L = await import('./out/launch.js');
const { Connection, Keypair, PublicKey, spl } = core;
const kp = Keypair.fromSecretKey(Uint8Array.from(JSON.parse(fs.readFileSync(keyfile))));
const conn = new Connection(rpc, 'confirmed');
const cfg = JSON.parse(fs.readFileSync('./config.json'));
const wallet = { publicKey: kp.publicKey, signTransaction: async (tx) => { tx.partialSign(kp); return tx; } };
const lock = flags.includes('--lock');
const bal0 = await conn.getBalance(kp.publicKey);
console.log('creator', kp.publicKey.toBase58(), 'balance SOL', bal0 / 1e9);
const mintKp = Keypair.generate();
const spec = `launch ZLangLaunch { network "devnet"; mint "${mintKp.publicKey.toBase58()}"; std "${std}"; lock ${lock} }`;
const specHash = createHash('sha256').update(spec).digest('hex');
const p = {
  name: 'ZLang E2E', symbol: 'ZLE', decimals: 6, supply: 1_000_000_000n * 10n ** 6n, uri: '', std,
  transferFeeBps: std === 't22' && flags.includes('--tfee') ? 100 : 0, transferFeeMax: 1_000_000n * 10n ** 6n,
  revokeMint: !flags.includes('--keepmint'), revokeFreeze: !flags.includes('--keepfreeze'), lock, immutableMeta: false,
  seedLamports: 100_000_000, poolPct: 80, feeBps: 100,
  zdosLamports: 10_000_000, partyLamports: 5_000_000, partyPool: new PublicKey(cfg.partyPool), service: new PublicKey(cfg.service), specHash,
};
const steps = L.planLaunch(conn, kp.publicKey, mintKp, p, { cuLimit: 0, cuPrice: 0 });
const out = { cluster: rpc, mint: mintKp.publicKey.toBase58(), std, lock, specHash, txs: [] };
for (const st of steps) {
  try {
    const r = await L.runStep(conn, wallet, st, { onSimulated: u => console.log('  sim ok, CU', u) });
    console.log('OK', st.id, r.sig, r.meta ? JSON.stringify(r.meta) : '');
    out.txs.push({ id: st.id, sig: r.sig, ...(r.meta || {}) });
  } catch (e) { console.log('FAIL', st.id, e.message); out.fail = { id: st.id, msg: e.message }; break; }
}
const m = await conn.getParsedAccountInfo(mintKp.publicKey);
out.mintInfo = m.value && m.value.data.parsed && m.value.data.parsed.info;
console.log(JSON.stringify(out, (k, v) => typeof v === 'bigint' ? v.toString() : v, 2));
fs.writeFileSync(`e2e-result-${std}${lock ? '-lock' : ''}-${rpc.includes('devnet') ? 'devnet' : 'local'}.json`, JSON.stringify(out, null, 1));
console.log('balance dopo SOL', (await conn.getBalance(kp.publicKey)) / 1e9);
