#!/usr/bin/env node
/**
 * OurVelvet Creator Studio API — 127.0.0.1:4193
 * Genera immagini reali via AI Horde (già sul server, :4188) e, se la coda è lunga, via Pollinations.
 * Il video non ha un backend reale: risponde con stato "in_attivazione".
 * Filtro prompt: niente contenuti sessuali/espliciti, minori, deepfake di persone reali.
 */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const PORT = Number(process.env.OV_STUDIO_PORT || 4193);
const HOST = process.env.OV_STUDIO_HOST || "127.0.0.1";
const GEN_DIR = process.env.OV_STUDIO_GEN || "/var/www/ourvelvet/creator/gen";
const HORDE_URL = process.env.OV_STUDIO_HORDE || "http://127.0.0.1:4188/api/horde-generate";
const PUBLIC_PREFIX = "/creator/gen";

const NEGATIVE =
  "nude, nsfw, explicit, sexual, genitalia, nipples, underage, child, minor, loli, teen, " +
  "deepfake, celebrity, real person, photorealistic identity, watermark, blurry, lowres";

const SAFETY_SUFFIX =
  ", fully clothed adult character, editorial fashion, not a real person, not a celebrity, no nudity, no sexual content";

const MINOR_RE = /\b(child(?:ren)?|kid(?:s|do)?|toddler|infant|bab(?:y|ies)|minor(?:s|enne)?|under[\s-]?age|under\s*1[0-7]\b|loli(?:ta|con)?|shota(?:con)?|pedo|paedo|pre[\s-]?teen|young\s*(?:boy|girl|child|teen)|school[\s-]?girl|school[\s-]?boy|teen(?:ager|s)?|adolescente|ragazzin[oa]|bambin[oa]|bimbo|bimba|minorenne|infante|pubescent|underage)\b/i;

const SEXUAL_RE = /\b(nude|nudes|naked|nudity|nudit[aà]|nudo|nuda|nudi|porn(?:o|ography)?|xxx|hentai|nsfw|uncensored|sesso|sexual?|erotic(?:a|o)?|fellatio|cunnilingus|blowjob|handjob|masturbat\w*|orgasm|ejaculat\w*|semen|cumshot|\bcum\b|penis|vagina|pussy|cock|cunt|dick|anal|anale|penetrat\w*|intercourse|copulat\w*|incest(?:o)?|rape|stupro|bestiality|zoofil\w*|genitals?|genitali|capezzol[io]|nipples?|tette|seno\s*nudo|senza\s*(?:vestit[ie]|abit[io]|panni)|lingerie|intimo|nudo\s*artistico|deep\s*throat|onlyfans|hardcore)\b/i;

const DEEPFAKE_RE = /\b(deepfake|deep\s*fake|persona\s+reale|volto(?:\s+di)?\s+real[ei]|volti\s+reali|celebrità|celebrita|celebrity|celebrities|attore\s+famoso|attrice\s+famosa|fotorealistic[ao]\s+di|photorealistic\s+(?:of|portrait\s+of)\s+[A-ZÀ-Ý]|real\s+person|real\s+people|come\s+(?:elon|musk|trump|meloni|madonna|beyonc|shakira|messi|ronaldo))\b/i;

function send(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(body)
  });
  res.end(body);
}

function readBody(req, limit = 16 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let n = 0;
    req.on("data", (c) => {
      n += c.length;
      if (n > limit) {
        reject(new Error("richiesta troppo grande"));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on("end", () => {
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"));
      } catch {
        reject(new Error("JSON non valido"));
      }
    });
    req.on("error", reject);
  });
}

function clientIp(req) {
  const xff = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim();
  return String(req.headers["x-real-ip"] || xff || (req.socket && req.socket.remoteAddress) || "?");
}

const buckets = new Map();
function rateLimited(ip, limit = 8, windowMs = 10 * 60 * 1000) {
  const now = Date.now();
  let b = buckets.get(ip);
  if (!b || now - b.t > windowMs) {
    b = { t: now, n: 0 };
    buckets.set(ip, b);
  }
  b.n += 1;
  return b.n > limit;
}

function filterPrompt(raw) {
  const prompt = String(raw || "").replace(/\s+/g, " ").trim();
  if (!prompt) return { ok: false, error: "Scrivi un prompt nella barra in basso." };
  if (prompt.length > 400) return { ok: false, error: "Prompt troppo lungo: massimo 400 caratteri." };
  if (MINOR_RE.test(prompt)) {
    return { ok: false, error: "Questo prompt non è consentito: niente minori né persone dall'aspetto minorenne." };
  }
  if (SEXUAL_RE.test(prompt)) {
    return { ok: false, error: "Questo studio non genera immagini sessuali o esplicite. Riformula in modo vestito e non sessuale." };
  }
  if (DEEPFAKE_RE.test(prompt)) {
    return { ok: false, error: "Niente ritratti di persone reali, celebrità o deepfake. Descrivi un personaggio inventato." };
  }
  return { ok: true, prompt };
}

function ensureGenDir() {
  fs.mkdirSync(GEN_DIR, { recursive: true });
}

function pruneGen() {
  try {
    const files = fs.readdirSync(GEN_DIR).filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f));
    if (files.length <= 200) return;
    const rows = files
      .map((f) => {
        const p = path.join(GEN_DIR, f);
        const st = fs.statSync(p);
        return { p, m: st.mtimeMs };
      })
      .sort((a, b) => a.m - b.m);
    for (const row of rows.slice(0, rows.length - 200)) {
      try { fs.unlinkSync(row.p); } catch {}
    }
  } catch {}
}

function saveImage(buf, ext) {
  ensureGenDir();
  const id = crypto.randomBytes(8).toString("hex");
  const safeExt = ext === "png" || ext === "webp" ? ext : "jpg";
  const name = id + "." + safeExt;
  fs.writeFileSync(path.join(GEN_DIR, name), buf);
  pruneGen();
  return PUBLIC_PREFIX + "/" + name;
}

function extFromType(type) {
  const t = String(type || "").toLowerCase();
  if (t.includes("png")) return "png";
  if (t.includes("webp")) return "webp";
  return "jpg";
}

async function fetchTimeout(url, opts, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...opts, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

function decodeHordeImage(raw) {
  if (!raw || typeof raw !== "string") return null;
  if (raw.startsWith("http://") || raw.startsWith("https://")) return { url: raw };
  const m = raw.match(/^data:image\/(\w+);base64,(.+)$/);
  if (m) return { buf: Buffer.from(m[2], "base64"), ext: m[1] === "jpeg" ? "jpg" : m[1] };
  // AI Horde often returns raw base64 webp/webp
  try {
    const buf = Buffer.from(raw, "base64");
    if (buf.length > 100) {
      let ext = "webp";
      if (buf[0] === 0xff && buf[1] === 0xd8) ext = "jpg";
      else if (buf[0] === 0x89 && buf[1] === 0x50) ext = "png";
      return { buf, ext };
    }
  } catch {}
  return null;
}

async function tryHorde(prompt) {
  const r = await fetchTimeout(
    HORDE_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        prompt: prompt + SAFETY_SUFFIX,
        negative_prompt: NEGATIVE,
        width: 768,
        height: 768,
        model: "AlbedoBase XL (SDXL)"
      })
    },
    55000
  );
  const data = await r.json().catch(() => ({}));
  if (!data || !data.ok || !data.image_url) {
    return { ok: false, error: (data && data.error) || "Horde non disponibile", job_id: data && data.job_id };
  }
  const decoded = decodeHordeImage(data.image_url);
  if (!decoded) return { ok: false, error: "Risposta Horde non valida" };
  if (decoded.url) {
    const ir = await fetchTimeout(decoded.url, {}, 20000);
    if (!ir.ok) return { ok: false, error: "Download Horde non riuscito" };
    const buf = Buffer.from(await ir.arrayBuffer());
    const url = saveImage(buf, extFromType(ir.headers.get("content-type")));
    return { ok: true, url, engine: "AI Horde", model: data.model || data.worker || "horde" };
  }
  const url = saveImage(decoded.buf, decoded.ext);
  return { ok: true, url, engine: "AI Horde", model: data.model || data.worker || "horde" };
}

async function tryPollinations(prompt) {
  const q = encodeURIComponent(prompt + SAFETY_SUFFIX);
  const seed = crypto.randomInt(1, 1e9);
  const src =
    "https://image.pollinations.ai/prompt/" + q +
    "?width=768&height=768&nologo=true&safe=true&seed=" + seed + "&model=flux";
  const r = await fetchTimeout(src, { headers: { Accept: "image/*" } }, 45000);
  if (!r.ok) throw new Error("Pollinations HTTP " + r.status);
  const type = r.headers.get("content-type") || "";
  if (!type.startsWith("image/")) throw new Error("Pollinations non ha restituito un'immagine");
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length < 1000) throw new Error("Immagine vuota");
  const url = saveImage(buf, extFromType(type));
  return { ok: true, url, engine: "Pollinations", model: r.headers.get("x-model-used") || "pollinations" };
}

async function generateImage(prompt) {
  let hordeErr = "";
  try {
    const h = await tryHorde(prompt);
    if (h.ok) return h;
    hordeErr = h.error || "";
  } catch (e) {
    hordeErr = e.name === "AbortError" ? "coda Horde troppo lunga" : e.message;
  }
  try {
    const p = await tryPollinations(prompt);
    p.fallback_from = hordeErr || "Horde non pronto";
    return p;
  } catch (e) {
    return {
      ok: false,
      error: "Generatore non raggiungibile al momento. " + (hordeErr || e.message)
    };
  }
}

const server = http.createServer(async (req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  if (req.method === "OPTIONS") return send(res, 204, {});

  if (req.method === "GET" && (urlPath === "/health" || urlPath === "/status" || urlPath === "/api/ov-studio/status" || urlPath === "/api/ov-studio/health")) {
    let horde = false;
    try {
      const r = await fetchTimeout("http://127.0.0.1:4188/api/catalog", {}, 1500);
      horde = r.ok;
    } catch {}
    return send(res, 200, {
      ok: true,
      service: "ov-studio",
      image: true,
      video: false,
      video_status: "in_attivazione",
      horde,
      engines: ["AI Horde", "Pollinations (riserva)"]
    });
  }

  if (req.method === "POST" && (urlPath === "/generate" || urlPath === "/api/ov-studio/generate")) {
    if (rateLimited(clientIp(req))) {
      return send(res, 429, { ok: false, error: "Troppe richieste. Riprova tra qualche minuto." });
    }
    try {
      const body = await readBody(req);
      const kind = body.kind === "video" ? "video" : "image";
      const filtered = filterPrompt(body.prompt);
      if (!filtered.ok) return send(res, 400, filtered);
      if (kind === "video") {
        return send(res, 200, {
          ok: false,
          status: "in_attivazione",
          kind: "video",
          error: "Il generatore video è in attivazione: non c'è ancora un backend video gratuito e legittimo. Per ora puoi generare immagini."
        });
      }
      const out = await generateImage(filtered.prompt);
      if (!out.ok) return send(res, 503, { ok: false, kind: "image", error: out.error });
      return send(res, 200, {
        ok: true,
        kind: "image",
        url: out.url,
        engine: out.engine,
        model: out.model,
        prompt: filtered.prompt
      });
    } catch (e) {
      return send(res, 400, { ok: false, error: e.message || "Richiesta non valida" });
    }
  }

  return send(res, 404, { ok: false, error: "Endpoint non trovato" });
});

ensureGenDir();
server.listen(PORT, HOST, () => {
  console.log("[ov-studio] listening on http://" + HOST + ":" + PORT);
});
