// verifica che i webhook in uscita rifiutino destinazioni private (IP letterali, localhost, DNS verso IP privati)
process.env.XCLOUD_PORT ||= "18949"; process.env.XCLOUD_DATA ||= "/tmp/xc-ssrf";
const { postWebhook, server } = await import("../server/server.mjs");
let fail = 0;
for (const u of ["https://127.0.0.1/", "https://[::1]/", "https://10.0.0.5/x", "https://169.254.169.254/latest", "https://localhost:8080/", "https://[::ffff:127.0.0.1]/", "https://127.0.0.1.nip.io/", "http://example.com/"]) {
  const r = await postWebhook(u, { t: 1 });
  const ok = !r.ok && /privat|solo https/.test(r.info);
  console.log(ok ? "PASS" : "FAIL", u, "->", r.info); if (!ok) fail++;
}
const pub = await postWebhook("https://postman-echo.com/post", { t: 1 });
console.log(pub.ok ? "PASS" : "FAIL", "pubblico ammesso ->", pub.info); if (!pub.ok) fail++;
server.close(); process.exit(fail ? 1 : 0);
