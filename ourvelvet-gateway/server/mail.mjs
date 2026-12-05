// Avviso «nuova richiesta Viaggi». Invia solo codice, tipo e data: nessun dato personale.
// Si attiva solo se esiste /etc/zdos-gateway/smtp.json (credenziali SMTP, non create da questo servizio).
// © 2026 ZDOS1.3
import fs from "node:fs";
import net from "node:net";
import tls from "node:tls";

const FILE = process.env.GATEWAY_SMTP_FILE || "/etc/zdos-gateway/smtp.json";
const EMAIL_RE = /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[A-Za-z]{2,24}$/;

export function smtpConfig() {
  try {
    const j = JSON.parse(fs.readFileSync(FILE, "utf8"));
    const host = String(j.host || "").trim(), user = String(j.user || "").trim(), pass = String(j.pass || ""), to = String(j.to || "").trim();
    const from = String(j.from || user).trim();
    if (!host || host.length > 200 || !EMAIL_RE.test(user) || !EMAIL_RE.test(from) || !EMAIL_RE.test(to) || pass.length < 8 || pass.length > 200) return null;
    const port = +(j.port || 587); if (!(port >= 1 && port <= 65535)) return null;
    return { host, port, user, pass, from, to, starttls: j.starttls !== false };
  } catch { return null; }
}

function readReply(sock, ms = 15000) {
  return new Promise((ok, ko) => {
    let d = "";
    const t = setTimeout(() => { sock.off("data", on); ko(new Error("smtp timeout")); }, ms);
    const on = (c) => {
      d += c.toString("utf8");
      if (!d.endsWith("\r\n")) return;
      const lines = d.trim().split("\r\n");
      if (!lines.length || !/^\d{3} /.test(lines[lines.length - 1])) return;
      clearTimeout(t); sock.off("data", on); ok({ code: +lines[lines.length - 1].slice(0, 3), raw: d });
    };
    sock.on("data", on); sock.once("error", (e) => { clearTimeout(t); ko(e); });
  });
}
async function cmd(sock, line) { if (line != null) sock.write(line + "\r\n"); return readReply(sock); }

async function sendSmtp(cfg, { subject, text }) {
  let sock = net.connect({ host: cfg.host, port: cfg.port });
  await new Promise((r, e) => { sock.setTimeout(15000, () => e(new Error("smtp connect timeout"))); sock.once("connect", r); sock.once("error", e); });
  const greet = await readReply(sock); if (greet.code !== 220) throw new Error("smtp " + greet.code);
  let r = await cmd(sock, "EHLO viaggi.x-zdos.it"); if (r.code !== 250) throw new Error("smtp ehlo " + r.code);
  if (cfg.starttls) {
    r = await cmd(sock, "STARTTLS"); if (r.code !== 220) throw new Error("smtp starttls " + r.code);
    sock = tls.connect({ socket: sock, servername: cfg.host, minVersion: "TLSv1.2" });
    await new Promise((ok, ko) => { sock.once("secureConnect", ok); sock.once("error", ko); });
    r = await cmd(sock, "EHLO viaggi.x-zdos.it"); if (r.code !== 250) throw new Error("smtp ehlo2 " + r.code);
  }
  r = await cmd(sock, "AUTH LOGIN"); if (r.code !== 334) throw new Error("smtp auth " + r.code);
  r = await cmd(sock, Buffer.from(cfg.user, "utf8").toString("base64")); if (r.code !== 334) throw new Error("smtp user " + r.code);
  r = await cmd(sock, Buffer.from(cfg.pass, "utf8").toString("base64")); if (r.code !== 235) throw new Error("smtp login rifiutato");
  r = await cmd(sock, "MAIL FROM:<" + cfg.from + ">"); if (r.code !== 250) throw new Error("smtp from " + r.code);
  r = await cmd(sock, "RCPT TO:<" + cfg.to + ">"); if (r.code !== 250 && r.code !== 251) throw new Error("smtp rcpt " + r.code);
  r = await cmd(sock, "DATA"); if (r.code !== 354) throw new Error("smtp data " + r.code);
  const body = "From: ZDOS1.3 Viaggi <" + cfg.from + ">\r\nTo: " + cfg.to + "\r\nSubject: " + subject + "\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: 8bit\r\n\r\n" + text.replace(/\r?\n/g, "\r\n") + "\r\n.";
  r = await cmd(sock, body); if (r.code !== 250) throw new Error("smtp invio " + r.code);
  try { await cmd(sock, "QUIT"); } catch {}
  sock.end();
}

const fmt = new Intl.DateTimeFormat("it-IT", { timeZone: "Europe/Rome", dateStyle: "short", timeStyle: "short" });

export async function notifyNewRequest(id, kind) {
  if (!/^BZ-[0-9A-F]{8}$/.test(id)) return { sent: false, motivo: "id non valido" };
  const cfg = smtpConfig();
  if (!cfg) return { sent: false, motivo: "smtp non configurato" };
  const tipo = kind === "business" ? "trasferta aziendale" : "viaggio personale";
  const text = "Nuova richiesta di preventivo sul sito Viaggi.\r\nCodice: " + id + "\r\nTipo: " + tipo + "\r\nData (ora di Roma): " + fmt.format(new Date()) + "\r\n\r\nNessun dato personale in questo messaggio. Per leggerla, sul server: zdos-viaggi-richieste " + id + "\r\n";
  await sendSmtp(cfg, { subject: "Viaggi: nuova richiesta " + id, text });
  return { sent: true };
}
