// Stack locale per il test nel browser: xCLOUD (modalità test) + servizi finti + piccolo proxy statico su :18080.
// Identità: cookie "tu" → header x-test-user. Controllo: POST /ctl/pay {reference, asset, amount} registra un pagamento finto.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import os from "node:os";
import { spawn } from "node:child_process";
import { state, payFake, pricesFake, rpcFake, listen, usdcTx, solTx } from "./fakes.mjs";
const ROOT = path.resolve(import.meta.dirname, ".."); const P = { xc: 18940, pay: 18921, prices: 18935, rpc: 18899, web: 18080 };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "xc-local-"));
await Promise.all([listen(payFake, P.pay), listen(pricesFake, P.prices), listen(rpcFake, P.rpc)]);
const child = spawn(process.execPath, ["--disable-warning=ExperimentalWarning", "server/server.mjs"], { cwd: ROOT, env: { ...process.env, XCLOUD_PORT: String(P.xc), XCLOUD_DATA: tmp, XCLOUD_TEST_AUTH: "1", XCLOUD_PAY_URL: `http://127.0.0.1:${P.pay}`, XCLOUD_PRICES_URL: `http://127.0.0.1:${P.prices}`, XCLOUD_RPC: `http://127.0.0.1:${P.rpc}`, XCLOUD_AI_SECRET: "/nonexistent" }, stdio: ["ignore", "inherit", "inherit"] });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2" };
const web = http.createServer((req, res) => {
  const u = new URL(req.url, "http://x");
  if (u.pathname.startsWith("/xcloud/api/")) {
    const ck = Object.fromEntries(String(req.headers.cookie || "").split(/;\s*/).map((p) => p.split("=")));
    const headers = { ...req.headers, host: "127.0.0.1" }; delete headers["x-test-user"]; if (ck.tu) headers["x-test-user"] = decodeURIComponent(ck.tu);
    const pr = http.request({ host: "127.0.0.1", port: P.xc, path: u.pathname + u.search, method: req.method, headers }, (r) => { res.writeHead(r.statusCode, r.headers); r.pipe(res); });
    pr.on("error", () => { res.writeHead(502); res.end(); }); return req.pipe(pr);
  }
  if (u.pathname === "/ctl/pay" && req.method === "POST") {
    let b = ""; req.on("data", (c) => (b += c)); return req.on("end", () => {
      const { reference, asset, amount } = JSON.parse(b); const sig = "SIG" + Math.random().toString(36).slice(2) + Date.now();
      state.sigs[reference] = [sig]; state.txs[sig] = asset === "usdc" ? usdcTx(reference, amount) : solTx(reference, amount);
      res.writeHead(200); res.end("{}");
    });
  }
  if (u.pathname === "/firma/firma.js" || u.pathname.startsWith("/assets/")) { res.writeHead(404); return res.end(); }
  let rel = u.pathname.replace(/^\/xcloud\/app\//, ""); if (rel === "" || rel.endsWith("/")) rel += "index.html";
  const f = path.join(ROOT, "web/app", rel);
  if (!f.startsWith(path.join(ROOT, "web/app")) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end("no"); }
  res.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" }); fs.createReadStream(f).pipe(res);
});
await listen(web, P.web);
console.log("READY");
process.on("SIGTERM", () => { child.kill(); fs.rmSync(tmp, { recursive: true, force: true }); process.exit(0); });
