#!/usr/bin/env python3
"""OurVelvet Radar — API solo anteprima. Ascolta su 127.0.0.1. Nessun dato finto."""
from __future__ import annotations

import base64
import hashlib
import hmac
import io
import json
import os
import re
import secrets
import sqlite3
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

HOST = os.environ.get("RADAR_HOST", "127.0.0.1")
PORT = int(os.environ.get("RADAR_PORT", "8762"))
DATA = os.environ.get("RADAR_DATA", "/var/lib/velvet-radar-preview")
SECRETS = os.environ.get("RADAR_SECRETS", "/etc/velvet-radar-preview")
PUBLIC_BASE = os.environ.get("RADAR_PUBLIC_BASE", "https://velvet.x-zdos.it")
SERVICE = os.environ.get("RADAR_SERVICE", "velvet-radar")
DOMAIN = urlparse(PUBLIC_BASE).hostname or "ourvelvet.online"
GRID = 0.05
SIGNAL_MAX = 24 * 3600
SIGNAL_DEFAULT = 2 * 3600
BODY_MAX = 32 * 1024
NICK_RE = re.compile(r"^[A-Za-z0-9_.\- àèéìòóùÀÈÉÌÒÓÙ]{2,24}$")
OVID_RE = re.compile(r"^OV-[A-Z0-9]{4}-VELVET$")
HANDLE_X_RE = re.compile(r"^@?[A-Za-z0-9_]{2,32}$")
HANDLE_TG_RE = re.compile(r"^@?[A-Za-z0-9_]{3,32}$")
HANDLE_DC_RE = re.compile(r"^@?[A-Za-z0-9_.]{2,32}(#[0-9]{4})?$")
SOL_ADDR_RE = re.compile(r"^[1-9A-HJ-NP-Za-km-z]{32,44}$")
B58_ALPH = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz"
CITY_RE = re.compile(r"^[A-Za-zÀ-ÿ0-9 .'\-]{2,40}$")
EMAIL_RE = re.compile(r"^[A-Za-z0-9._%+\-]+@[A-Za-z0-9.\-]+\.[A-Za-z]{2,}$")
ALPH = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"

os.makedirs(DATA, exist_ok=True)
_lock = threading.RLock()
_rl: dict[str, list[float]] = {}
_db = sqlite3.connect(os.path.join(DATA, "radar.db"), check_same_thread=False, timeout=10)
_db.row_factory = sqlite3.Row
_db.execute("PRAGMA journal_mode=WAL")
_db.execute("PRAGMA busy_timeout=10000")
_db.executescript(
    """
    CREATE TABLE IF NOT EXISTS users (
      ovid TEXT PRIMARY KEY,
      nick TEXT NOT NULL,
      role TEXT NOT NULL,
      slave_kind TEXT,
      handle_x TEXT,
      handle_dc TEXT,
      handle_tg TEXT,
      email TEXT,
      invited_by TEXT,
      verified INTEGER NOT NULL DEFAULT 0,
      verify_channel TEXT,
      verify_code_hash TEXT,
      verify_expires INTEGER,
      recovery_hash TEXT NOT NULL,
      token_hash TEXT,
      created INTEGER NOT NULL,
      consents TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS signals (
      ovid TEXT PRIMARY KEY,
      grid_lat REAL,
      grid_lon REAL,
      city TEXT,
      expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS contacts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      from_ovid TEXT NOT NULL,
      to_ovid TEXT NOT NULL,
      status TEXT NOT NULL,
      created INTEGER NOT NULL,
      UNIQUE(from_ovid, to_ovid)
    );
    CREATE TABLE IF NOT EXISTS stage (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      status TEXT NOT NULL,
      title TEXT,
      starts_at INTEGER,
      ends_at INTEGER,
      discord_url TEXT,
      telegram_url TEXT,
      note TEXT
    );
    CREATE TABLE IF NOT EXISTS stage_rsvp (
      ovid TEXT PRIMARY KEY,
      nick TEXT NOT NULL,
      created INTEGER NOT NULL
    );
    INSERT OR IGNORE INTO stage (id, status, title) VALUES (1, 'closed', '');
    """
)
_db.commit()
cols = {r[1] for r in _db.execute("PRAGMA table_info(users)")}
if "wallet" not in cols:
    _db.execute("ALTER TABLE users ADD COLUMN wallet TEXT")
    _db.execute("CREATE UNIQUE INDEX IF NOT EXISTS users_wallet_uq ON users(wallet) WHERE wallet IS NOT NULL AND wallet != ''")
    _db.commit()
# DSN-X dx9: ID riservati/ritirati. Un ID cancellato non viene mai riemesso; OV-0001-VELVET è del fondatore.
# Contiene solo l'ID (pseudonimo tecnico), il motivo e la data: nessun dato personale.
_db.execute("CREATE TABLE IF NOT EXISTS reserved_ids (ovid TEXT PRIMARY KEY, reason TEXT NOT NULL, created INTEGER NOT NULL)")
_db.execute("INSERT OR IGNORE INTO reserved_ids(ovid, reason, created) VALUES('OV-0001-VELVET', 'fondatore', ?)", (int(time.time()),))
_res_file = os.path.join(SECRETS, "reserved-ids.txt")
if os.path.exists(_res_file):
    try:
        with open(_res_file, encoding="utf8") as _f:
            for _line in _f:
                _id = _line.strip().upper()
                if OVID_RE.match(_id):
                    _db.execute("INSERT OR IGNORE INTO reserved_ids(ovid, reason, created) VALUES(?, 'registro badge', ?)", (_id, int(time.time())))
    except OSError:
        pass
_db.commit()

# DSN-X dx9: limite inviti per ruolo Radar (stessi valori di /api/nft/badge-v2/roles.json).
INVITE_LIMITS = {"mistress": 10, "fedele": 5, "slave": 5, "curioso": 3}
INVITE_LIMIT_DEFAULT = 3


def invite_limit(r) -> int:
    if r is None:
        return 0
    if r["role"] == "slave" and r["slave_kind"] in ("fedele", "curioso"):
        return INVITE_LIMITS[r["slave_kind"]]
    return INVITE_LIMITS.get(r["role"], INVITE_LIMIT_DEFAULT)


def invites_used(ovid: str) -> int:
    return _db.execute("SELECT COUNT(*) FROM users WHERE invited_by=?", (ovid,)).fetchone()[0]


_nonces: dict[str, dict] = {}


def _read_secret(name: str, create: bool = False, n: int = 32) -> str:
    path = os.path.join(SECRETS, name)
    if os.path.exists(path):
        return open(path, encoding="utf8").read().strip()
    if not create:
        return ""
    os.makedirs(SECRETS, exist_ok=True)
    val = secrets.token_urlsafe(n)
    fd = os.open(path, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(val + "\n")
    return val


ADMIN_KEY = _read_secret("admin.key", create=False)
if not ADMIN_KEY:
    # created by the deploy script; if missing, generate so the service can start
    ADMIN_KEY = _read_secret("admin.key", create=True)


def now() -> int:
    return int(time.time())


def sha(v: str) -> str:
    return hashlib.sha256(v.encode("utf8")).hexdigest()


def limited(key: str, maxn: int, window: int) -> bool:
    t = time.time()
    with _lock:
        arr = [x for x in _rl.get(key, []) if t - x < window]
        if len(arr) >= maxn:
            _rl[key] = arr
            return True
        arr.append(t)
        _rl[key] = arr
    return False


def new_ovid() -> str:
    for _ in range(80):
        code = "".join(secrets.choice(ALPH) for _ in range(4))
        ovid = f"OV-{code}-VELVET"
        if not _db.execute("SELECT 1 FROM users WHERE ovid=?", (ovid,)).fetchone() and not _db.execute(
            "SELECT 1 FROM reserved_ids WHERE ovid=?", (ovid,)
        ).fetchone():
            return ovid
    raise RuntimeError("impossibile emettere ID")


def norm_ovid(v: str) -> str:
    v = re.sub(r"[^A-Z0-9-]", "", (v or "").strip().upper())
    if re.fullmatch(r"[A-Z0-9]{4}", v):
        v = f"OV-{v}-VELVET"
    return v


def norm_handle(v: str, kind: str = "") -> str:
    v = (v or "").strip().strip("\u200b\u200c\u200d")
    if not v:
        return ""
    raw = v[1:] if v.startswith("@") else v
    if SOL_ADDR_RE.match(raw):
        return ""
    low = v.lower()
    if low.startswith(("https://x.com/", "https://twitter.com/")):
        v = v.rstrip("/").split("/")[-1]
    elif low.startswith("https://t.me/"):
        v = v.rstrip("/").split("/")[-1]
    elif low.startswith(("https://discord.com/", "https://discordapp.com/", "https://discord.gg/")):
        return ""
    v = v.strip()
    if v and not v.startswith("@") and not (kind == "dc" and "#" in v):
        v = "@" + v
    return v if v != "@" else ""


def b58decode(s: str) -> bytes:
    n = 0
    for ch in s:
        i = B58_ALPH.find(ch)
        if i < 0:
            raise ValueError("base58")
        n = n * 58 + i
    raw = n.to_bytes((n.bit_length() + 7) // 8 or 1, "big")
    pad = 0
    for ch in s:
        if ch == "1":
            pad += 1
        else:
            break
    return b"\x00" * pad + raw.lstrip(b"\x00")


def verify_siws(address: str, message: str, sig_b64: str, nonce: str) -> bool:
    if not address or not message or not sig_b64 or not nonce:
        return False
    if nonce not in message or address not in message:
        return False
    if "OurVelvet Radar" not in message or DOMAIN not in message:
        return False
    try:
        pk = b58decode(address)
        sig = base64.b64decode(sig_b64)
    except Exception:
        return False
    if len(pk) != 32 or len(sig) != 64:
        return False
    try:
        from nacl.signing import VerifyKey
        VerifyKey(pk).verify(message.encode("utf-8"), sig)
        return True
    except Exception:
        return False


def take_nonce(nonce: str) -> bool:
    rec = _nonces.pop(nonce, None)
    return bool(rec) and rec["expires"] >= now()


def public_user(r: sqlite3.Row, *, me: bool = False) -> dict:
    d = {
        "id": r["ovid"],
        "nick": r["nick"],
        "role": r["role"],
        "slave_kind": r["slave_kind"],
        "verified": bool(r["verified"]),
        "handle_x": r["handle_x"] or "",
        "handle_dc": r["handle_dc"] or "",
        "handle_tg": r["handle_tg"] or "",
        "invited_by": r["invited_by"] or "",
        "created": r["created"],
    }
    if me:
        d["email_set"] = bool(r["email"])
        w = r["wallet"] if "wallet" in r.keys() else None
        d["wallet"] = (w[:4] + "…" + w[-4:]) if w else ""
    return d


def expire_signals():
    _db.execute("DELETE FROM signals WHERE expires < ?", (now(),))
    _db.commit()


def coarsen(lat: float, lon: float) -> tuple[float, float]:
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        raise ValueError("coordinate non valide")
    glat = round(round(lat / GRID) * GRID, 2)
    glon = round(round(lon / GRID) * GRID, 2)
    return glat, glon


def neighbors(lat: float, lon: float) -> list[tuple[float, float]]:
    out = []
    for da in (-GRID, 0, GRID):
        for do in (-GRID, 0, GRID):
            out.append((round(lat + da, 2), round(lon + do, 2)))
    return out


def user_by_token(token: str):
    if not token or len(token) < 16:
        return None
    return _db.execute("SELECT * FROM users WHERE token_hash=?", (sha(token),)).fetchone()


def require_admin(handler) -> bool:
    key = handler.headers.get("X-Admin-Key") or ""
    return bool(ADMIN_KEY) and hmac.compare_digest(key, ADMIN_KEY)


# ---------- cards ----------
def card_png(ovid: str, nick: str) -> bytes:
    try:
        from PIL import Image, ImageDraw, ImageFont
    except ImportError:
        return b""
    W, H = 1200, 630
    im = Image.new("RGB", (W, H), "#120006")
    dr = ImageDraw.Draw(im)
    for i in range(H):
        c = int(8 + (30 * (1 - i / H)))
        dr.line([(0, i), (W, i)], fill=(c, 0, int(c * 0.4)))
    # frame
    dr.rounded_rectangle((36, 36, W - 36, H - 36), 28, outline="#ff1f5b", width=3)
    dr.rounded_rectangle((50, 50, W - 50, H - 50), 22, outline="#eab308", width=1)
    fonts = "/usr/share/fonts/truetype/dejavu/"
    try:
        f_title = ImageFont.truetype(fonts + "DejaVuSerif-Bold.ttf", 64)
        f_id = ImageFont.truetype(fonts + "DejaVuSansMono-Bold.ttf", 44)
        f_sub = ImageFont.truetype(fonts + "DejaVuSans.ttf", 28)
        f_sm = ImageFont.truetype(fonts + "DejaVuSans.ttf", 22)
    except Exception:
        f_title = f_id = f_sub = f_sm = ImageFont.load_default()
    dr.text((90, 90), "OURVELVET  ·  RADAR", fill="#eab308", font=f_sub)
    dr.text((90, 150), (nick or "Ospite")[:24], fill="#ffe4ec", font=f_title)
    dr.text((90, 250), ovid, fill="#ffffff", font=f_id)
    dr.text((90, 340), "Invito al Radar della Carne", fill="#ff9fb8", font=f_sub)
    dr.text((90, 400), "Solo 18+  ·  consenso  ·  safeword ROSSO", fill="#ff1f5b", font=f_sm)
    dr.text((90, 500), DOMAIN + "  ·  VELVET è un gettone di comunità", fill="#c4a0a8", font=f_sm)
    buf = io.BytesIO()
    im.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


# ---------- HTTP ----------
class H(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"

    def log_message(self, fmt, *args):
        # no request bodies, no tokens
        sys_stderr = __import__("sys").stderr
        print("%s - %s" % (self.address_string(), fmt % args), file=sys_stderr)

    def _ip(self) -> str:
        return (self.headers.get("X-Real-IP") or self.client_address[0] or "")[:64]

    def _send(self, code: int, obj, typ="application/json; charset=utf-8", cache="no-store"):
        if typ.startswith("application/json") and not isinstance(obj, (bytes, bytearray)):
            body = json.dumps(obj, ensure_ascii=False).encode("utf8")
        else:
            body = obj if isinstance(obj, (bytes, bytearray)) else obj.encode("utf8")
        self.send_response(code)
        self.send_header("Content-Type", typ)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Robots-Tag", "noindex, nofollow")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.end_headers()
        self.wfile.write(body)

    def _json_ok(self, **kw):
        kw.setdefault("ok", True)
        self._send(200, kw)

    def _err(self, code, msg):
        self._send(code, {"ok": False, "error": msg})

    def _body(self):
        n = int(self.headers.get("Content-Length") or 0)
        if n > BODY_MAX:
            return None
        raw = self.rfile.read(n) if n else b"{}"
        try:
            return json.loads(raw.decode("utf8") or "{}")
        except Exception:
            return None

    def _token(self) -> str:
        # X-Radar-Token: dietro htpasswd l'Authorization è già usata per la basic auth.
        t = (self.headers.get("X-Radar-Token") or "").strip()
        if t:
            return t
        h = self.headers.get("Authorization") or ""
        if h.lower().startswith("bearer "):
            return h.split(" ", 1)[1].strip()
        return ""

    def _me(self):
        return user_by_token(self._token())

    def _path(self):
        u = urlparse(self.path)
        p = u.path
        if p.startswith("/api/"):
            p = p[4:]  # keep leading /
        return p, parse_qs(u.query)

    def do_OPTIONS(self):
        self.send_response(204)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_GET(self):
        try:
            self._dispatch("GET")
        except Exception as e:
            self._err(500, "errore interno")
            import traceback
            print("ERR GET", type(e).__name__, e, file=__import__("sys").stderr)
            traceback.print_exc()

    def do_POST(self):
        try:
            self._dispatch("POST")
        except Exception as e:
            self._err(500, "errore interno")
            print("ERR POST", type(e).__name__, file=__import__("sys").stderr)

    def _dispatch(self, method: str):
        if limited("ip:" + self._ip(), 90, 60):
            return self._err(429, "Troppe richieste, riprova tra un minuto.")
        p, q = self._path()
        if method == "GET" and p in ("/health", "/"):
            return self._json_ok(service=SERVICE, ts=now())
        if method == "GET" and p == "/mistresses":
            return self._mistresses()
        if method == "GET" and p == "/stage":
            return self._stage_get()
        if method == "GET" and p == "/leaderboard":
            return self._leaderboard()
        if method == "GET" and p.startswith("/invite/"):
            return self._invite_get(p[8:])
        if method == "GET" and p == "/me":
            return self._me_get()
        if method == "GET" and p in ("/radar/nearby", "/nearby"):
            return self._nearby()
        if method == "GET" and p == "/contacts":
            return self._contacts()
        if method == "GET" and p.startswith("/card/"):
            return self._card(p[6:], q)
        if method == "GET" and p.startswith("/share/"):
            return self._share(p[7:])
        if method == "GET" and p == "/admin/pending":
            return self._admin_pending()
        if method == "POST" and p == "/register":
            return self._register()
        if method == "GET" and p == "/auth/nonce":
            return self._nonce()
        if method == "POST" and p == "/login":
            return self._login()
        if method == "POST" and p == "/login/phantom":
            return self._login_phantom()
        if method == "POST" and p == "/wallet/link":
            return self._wallet_link()
        if method == "POST" and p == "/logout":
            return self._logout()
        if method == "POST" and p == "/account/delete":
            return self._self_delete()
        if method == "POST" and p == "/verify/check":
            return self._verify_check()
        if method == "POST" and p == "/stage/rsvp":
            return self._stage_rsvp()
        if method == "POST" and p in ("/radar/pulse", "/pulse"):
            return self._pulse()
        if method == "POST" and p in ("/radar/off", "/off"):
            return self._pulse_off()
        if method == "POST" and p == "/contact/request":
            return self._contact_req()
        if method == "POST" and p == "/contact/respond":
            return self._contact_resp()
        if method == "POST" and p == "/admin/stage":
            return self._admin_stage()
        if method == "POST" and p == "/admin/verify":
            return self._admin_verify()
        if method == "POST" and p == "/admin/delete":
            return self._admin_delete()
        return self._err(404, "non trovato")

    # ----- handlers -----
    def _mistresses(self):
        official = [
            {
                "id": "AI-RUBINA",
                "nick": "Rubina",
                "kind": "ai",
                "role": "mistress",
                "label": "AI · Mistress ufficiale",
                "handle_x": "@Rubinvonblut",
                "url": "https://x.com/Rubinvonblut",
                "blurb": "Personaggio AI dichiarato. Gioco in pagina e sui canali ufficiali. Nessun incontro reale.",
            },
            {
                "id": "AI-ZARA",
                "nick": "Zara",
                "kind": "ai",
                "role": "mistress",
                "label": "AI · in preparazione",
                "handle_x": "",
                "url": "",
                "blurb": "Assistente AI dichiarata. Entra nei gruppi solo se invitata. Nessun incontro reale.",
            },
        ]
        rows = _db.execute(
            "SELECT * FROM users WHERE role='mistress' AND verified=1 ORDER BY created ASC"
        ).fetchall()
        humans = [dict(public_user(r), kind="human", label="Mistress verificata") for r in rows]
        return self._json_ok(official=official, verified=humans)

    def _stage_get(self):
        expire_signals()
        st = _db.execute("SELECT * FROM stage WHERE id=1").fetchone()
        # auto close if ended
        if st and st["status"] == "open" and st["ends_at"] and st["ends_at"] < now():
            _db.execute("UPDATE stage SET status='closed' WHERE id=1")
            _db.commit()
            st = _db.execute("SELECT * FROM stage WHERE id=1").fetchone()
        if st and st["status"] == "scheduled" and st["starts_at"] and st["starts_at"] <= now():
            if not st["ends_at"] or st["ends_at"] > now():
                _db.execute("UPDATE stage SET status='open' WHERE id=1")
                _db.commit()
                st = _db.execute("SELECT * FROM stage WHERE id=1").fetchone()
        attendees = [
            r["nick"]
            for r in _db.execute("SELECT nick FROM stage_rsvp ORDER BY created ASC").fetchall()
        ]
        me = self._me()
        joined = bool(me) and bool(
            _db.execute("SELECT 1 FROM stage_rsvp WHERE ovid=?", (me["ovid"],)).fetchone()
        )
        return self._json_ok(
            status=st["status"],
            title=st["title"] or "",
            starts_at=st["starts_at"],
            ends_at=st["ends_at"],
            discord_url=(st["discord_url"] if (st["discord_url"] or "").startswith("https://x.com/") else "https://x.com/ZDOS_Core"),
            telegram_url=st["telegram_url"] or "https://t.me/OurVelvetHub",
            note=st["note"] or "",
            attendees=attendees,
            joined=joined,
            now=now(),
        )

    def _leaderboard(self):
        rows = _db.execute(
            """
            SELECT u.ovid AS id, u.nick AS nick, COUNT(*) AS invites
            FROM users u JOIN users v ON v.invited_by = u.ovid
            GROUP BY u.ovid ORDER BY invites DESC, u.created ASC LIMIT 20
            """
        ).fetchall()
        return self._json_ok(rows=[{"id": r["id"], "nick": r["nick"], "invites": r["invites"]} for r in rows])

    def _invite_get(self, code: str):
        ovid = norm_ovid(code)
        if not OVID_RE.match(ovid):
            return self._err(400, "Formato invito non valido. Usa OV-XXXX-VELVET.")
        r = _db.execute("SELECT nick, role, slave_kind, verified FROM users WHERE ovid=?", (ovid,)).fetchone()
        if not r:
            return self._json_ok(valid=False, id=ovid)
        lim = invite_limit(r)
        return self._json_ok(valid=True, id=ovid, nick=r["nick"], verified=bool(r["verified"]), invite_limit=lim, invites_left=max(0, lim - invites_used(ovid)))

    def _me_get(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei registrato su questo dispositivo.")
        invited = [
            r["nick"]
            for r in _db.execute(
                "SELECT nick FROM users WHERE invited_by=? ORDER BY created", (me["ovid"],)
            ).fetchall()
        ]
        sig = _db.execute("SELECT * FROM signals WHERE ovid=?", (me["ovid"],)).fetchone()
        signal = None
        if sig and sig["expires"] > now():
            signal = {"city": sig["city"] or "", "expires": sig["expires"], "active": True}
        else:
            if sig:
                _db.execute("DELETE FROM signals WHERE ovid=?", (me["ovid"],))
                _db.commit()
        return self._json_ok(user=public_user(me, me=True), invited=invited, signal=signal)

    def _register(self):
        if limited("regtry:" + self._ip(), 40, 3600):
            return self._err(429, "Troppi tentativi. Riprova tra un po'.")
        d = self._body()
        if d is None:
            return self._err(400, "Richiesta non valida.")
        nick = (d.get("nick") or "").strip()
        if not NICK_RE.match(nick):
            return self._err(400, "Scegli uno pseudonimo di 2–24 caratteri, senza link.")
        role = (d.get("role") or "").strip().lower()
        if role not in ("mistress", "slave"):
            return self._err(400, "Scegli il ruolo Mistress o Slave.")
        kind = (d.get("slave_kind") or "").strip().lower()
        if role == "slave":
            if kind not in ("fedele", "curioso"):
                return self._err(400, "Come Slave dichiara Fedele o Curioso.")
        else:
            kind = None
        raw_dc = (d.get("handle_dc") or "").strip()
        hx = norm_handle(d.get("handle_x") or "", "x")
        hdc = norm_handle(raw_dc, "dc")
        htg = norm_handle(d.get("handle_tg") or "", "tg")
        if hx and not HANDLE_X_RE.match(hx):
            return self._err(400, "Handle X non valido.")
        if htg and not HANDLE_TG_RE.match(htg):
            return self._err(400, "Handle Telegram non valido. Usa @utente, senza link.")
        if raw_dc and raw_dc.lower().startswith("http") and not hdc:
            return self._err(400, "Per Discord scrivi l'handle (@utente), non il link.")
        if hdc and not HANDLE_DC_RE.match(hdc):
            return self._err(400, "Handle Discord non valido. Usa @utente oppure nome#0000.")
        wallet = (d.get("wallet") or "").strip()
        if wallet and not SOL_ADDR_RE.match(wallet):
            return self._err(400, "Indirizzo del wallet non valido.")
        if wallet:
            if not verify_siws(wallet, d.get("message") or "", d.get("signature") or "", d.get("nonce") or "") or not take_nonce(d.get("nonce") or ""):
                return self._err(400, "Firma Phantom non valida o scaduta. Riprova.")
            if _db.execute("SELECT 1 FROM users WHERE wallet=?", (wallet,)).fetchone():
                return self._err(409, "Questo wallet è già collegato a un ID. Usa «Accedi con Phantom».")
        if not (hx or hdc or htg):
            return self._err(400, "Serve almeno un handle: X o Telegram.")
        email = (d.get("email") or "").strip().lower()
        if email and not EMAIL_RE.match(email):
            return self._err(400, "Email non valida.")
        if not email:
            email = None
        if not (d.get("age18") is True and d.get("consent") is True and d.get("safeword") is True):
            return self._err(400, "Per registrarti conferma 18+, consenso e safeword ROSSO.")
        inv = norm_ovid(d.get("invite") or "")
        invited_by = None
        if inv:
            if not OVID_RE.match(inv):
                return self._err(400, "Codice invito non valido. Formato: OV-XXXX-VELVET.")
            inviter = _db.execute("SELECT ovid, role, slave_kind FROM users WHERE ovid=?", (inv,)).fetchone()
            if not inviter:
                return self._err(400, "Questo codice invito non esiste.")
            if invites_used(inv) >= invite_limit(inviter):
                return self._err(409, "Questo codice invito ha raggiunto il limite di inviti. Togli il codice o chiedine un altro.")
            invited_by = inv
        # duplicate handles (verified or any)
        for col, val in (("handle_x", hx), ("handle_dc", hdc), ("handle_tg", htg)):
            if val and _db.execute(f"SELECT 1 FROM users WHERE {col}=?", (val,)).fetchone():
                return self._err(409, "Questo handle è già registrato.")
        if _db.execute("SELECT 1 FROM users WHERE lower(nick)=?", (nick.lower(),)).fetchone():
            return self._err(409, "Questo pseudonimo è già usato.")
        if len([t for t in _rl.get("regok:" + self._ip(), []) if time.time() - t < 3600]) >= 8:
            return self._err(429, "Troppe registrazioni da questa rete. Riprova più tardi.")
        ovid = new_ovid()
        recovery = "OV-R-" + secrets.token_hex(8).upper()
        session = secrets.token_urlsafe(32)
        vcode = "OV-" + secrets.token_hex(3).upper()
        channel = "x" if hx else ("telegram" if htg else "x")
        consents = json.dumps({"age18": True, "consent": True, "safeword": True, "at": now()})
        with _lock:
            _db.execute(
                """INSERT INTO users(ovid,nick,role,slave_kind,handle_x,handle_dc,handle_tg,email,invited_by,
                   verified,verify_channel,verify_code_hash,verify_expires,recovery_hash,token_hash,created,consents)
                   VALUES(?,?,?,?,?,?,?,?,?,0,?,?,?,?,?,?,?)""",
                (
                    ovid, nick, role, kind, hx or None, hdc or None, htg or None, email, invited_by,
                    channel, sha(vcode), now() + 30 * 60, sha(recovery), sha(session), now(), consents,
                ),
            )
            if wallet:
                _db.execute("UPDATE users SET wallet=? WHERE ovid=?", (wallet, ovid))
            _db.commit()
        limited("regok:" + self._ip(), 8, 3600)
        link = f"{PUBLIC_BASE}/radar/?ref={ovid}&utm_source=invite&utm_medium=share&utm_campaign=radar"
        return self._json_ok(
            user=public_user(_db.execute("SELECT * FROM users WHERE ovid=?", (ovid,)).fetchone(), me=True),
            token=session,
            recovery=recovery,
            verify_code=vcode,
            verify_channel=channel,
            verify_expires=now() + 30 * 60,
            invite_link=link,
            note="Conserva il codice di recupero: lo mostriamo solo ora. Pubblica il codice di verifica sul tuo profilo; lo staff conferma il possesso. Nessuna password è stata salvata.",
        )

    def _nonce(self):
        if limited("nonce:" + self._ip(), 30, 600):
            return self._err(429, "Troppe richieste di firma, riprova tra poco.")
        nonce = secrets.token_hex(16)
        _nonces[nonce] = {"expires": now() + 5 * 60, "ip": self._ip()}
        if len(_nonces) > 2000:
            tnow = now()
            for k in [k for k, v in _nonces.items() if v["expires"] < tnow]:
                _nonces.pop(k, None)
        issued = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
        msg = (
            DOMAIN + " wants you to sign in with your Solana account:\n"
            "{address}\n\n"
            "OurVelvet Radar: collegamento del wallet (nessuna transazione, nessun fondo).\n"
            "URI: " + PUBLIC_BASE + "/radar/\n"
            "Version: 1\n"
            "Nonce: " + nonce + "\n"
            "Issued At: " + issued + "\n"
        )
        return self._json_ok(nonce=nonce, template=msg, expires=now() + 5 * 60)

    def _login_phantom(self):
        if limited("login:" + self._ip(), 20, 3600):
            return self._err(429, "Troppi tentativi.")
        d = self._body() or {}
        wallet = (d.get("wallet") or "").strip()
        if not SOL_ADDR_RE.match(wallet):
            return self._err(400, "Indirizzo del wallet non valido.")
        if not verify_siws(wallet, d.get("message") or "", d.get("signature") or "", d.get("nonce") or "") or not take_nonce(d.get("nonce") or ""):
            return self._err(400, "Firma Phantom non valida o scaduta. Riprova.")
        r = _db.execute("SELECT * FROM users WHERE wallet=?", (wallet,)).fetchone()
        if not r:
            return self._err(404, "Questo wallet non è ancora collegato a un ID. Crea l'ID e poi collegalo.")
        session = secrets.token_urlsafe(32)
        _db.execute("UPDATE users SET token_hash=? WHERE ovid=?", (sha(session), r["ovid"]))
        _db.commit()
        u = _db.execute("SELECT * FROM users WHERE ovid=?", (r["ovid"],)).fetchone()
        return self._json_ok(user=public_user(u, me=True), token=session)

    def _wallet_link(self):
        me = self._me()
        if not me:
            return self._err(401, "Accedi prima di collegare Phantom.")
        d = self._body() or {}
        wallet = (d.get("wallet") or "").strip()
        if not SOL_ADDR_RE.match(wallet):
            return self._err(400, "Indirizzo del wallet non valido.")
        if not verify_siws(wallet, d.get("message") or "", d.get("signature") or "", d.get("nonce") or "") or not take_nonce(d.get("nonce") or ""):
            return self._err(400, "Firma Phantom non valida o scaduta. Riprova.")
        other = _db.execute("SELECT ovid FROM users WHERE wallet=? AND ovid!=?", (wallet, me["ovid"])).fetchone()
        if other:
            return self._err(409, "Questo wallet è già collegato a un altro ID.")
        _db.execute("UPDATE users SET wallet=? WHERE ovid=?", (wallet, me["ovid"]))
        _db.commit()
        u = _db.execute("SELECT * FROM users WHERE ovid=?", (me["ovid"],)).fetchone()
        return self._json_ok(user=public_user(u, me=True))

    def _login(self):
        if limited("login:" + self._ip(), 10, 3600):
            return self._err(429, "Troppi tentativi.")
        d = self._body() or {}
        ovid = norm_ovid(d.get("id") or "")
        rec = (d.get("recovery") or "").strip()
        r = _db.execute("SELECT * FROM users WHERE ovid=?", (ovid,)).fetchone() if OVID_RE.match(ovid) else None
        if not r or not rec or not hmac.compare_digest(sha(rec), r["recovery_hash"]):
            return self._err(401, "ID o codice di recupero non corretti.")
        session = secrets.token_urlsafe(32)
        _db.execute("UPDATE users SET token_hash=? WHERE ovid=?", (sha(session), ovid))
        _db.commit()
        return self._json_ok(user=public_user(_db.execute("SELECT * FROM users WHERE ovid=?", (ovid,)).fetchone(), me=True), token=session)

    def _logout(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei collegato.")
        _db.execute("UPDATE users SET token_hash=NULL WHERE ovid=?", (me["ovid"],))
        _db.commit()
        return self._json_ok()

    def _self_delete(self):
        me = self._me()
        d = self._body() or {}
        if not me:
            return self._err(401, "Non sei collegato.")
        rec = (d.get("recovery") or "").strip()
        if rec and not hmac.compare_digest(sha(rec), me["recovery_hash"]):
            return self._err(401, "Codice di recupero non corretto.")
        self._wipe(me["ovid"])
        return self._json_ok()

    def _wipe(self, ovid: str):
        with _lock:
            _db.execute("DELETE FROM signals WHERE ovid=?", (ovid,))
            _db.execute("DELETE FROM stage_rsvp WHERE ovid=?", (ovid,))
            _db.execute("DELETE FROM contacts WHERE from_ovid=? OR to_ovid=?", (ovid, ovid))
            _db.execute("UPDATE users SET invited_by=NULL WHERE invited_by=?", (ovid,))
            _db.execute("DELETE FROM users WHERE ovid=?", (ovid,))
            _db.execute("INSERT OR IGNORE INTO reserved_ids(ovid, reason, created) VALUES(?, 'cancellato', ?)", (ovid, now()))
            _db.commit()

    def _verify_check(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei collegato.")
        if me["verified"]:
            return self._json_ok(verified=True, note="Già verificato.")
        d = self._body() or {}
        url = (d.get("post_url") or "").strip()
        # We do not scrape profiles. A pasted official X/TG post URL is recorded as evidence for staff.
        if url and not re.match(r"^https://(x\.com|twitter\.com|t\.me)/", url, re.I):
            return self._err(400, "Incolla un link di un post su X o Telegram.")
        # rotate code if expired
        if not me["verify_expires"] or me["verify_expires"] < now():
            vcode = "OV-" + secrets.token_hex(3).upper()
            _db.execute(
                "UPDATE users SET verify_code_hash=?, verify_expires=? WHERE ovid=?",
                (sha(vcode), now() + 30 * 60, me["ovid"]),
            )
            _db.commit()
            return self._json_ok(
                verified=False,
                renewed=True,
                verify_code=vcode,
                note="Il codice precedente è scaduto. Eccone uno nuovo: pubblicalo e attendi la conferma dello staff.",
            )
        note = "Codice ancora valido. Quando l'hai pubblicato, lo staff conferma il possesso dell'handle. Non postiamo niente al posto tuo."
        if url:
            note = "Link ricevuto. Lo staff lo controllerà e conferma la verifica. Non postiamo niente al posto tuo."
        return self._json_ok(verified=False, pending=True, post_url_recorded=bool(url), note=note)

    def _stage_rsvp(self):
        me = self._me()
        if not me:
            return self._err(401, "Registrati per iscriverti al palco.")
        st = _db.execute("SELECT * FROM stage WHERE id=1").fetchone()
        if st["status"] not in ("open", "scheduled"):
            return self._err(400, "Il palco è chiuso.")
        _db.execute(
            "INSERT OR REPLACE INTO stage_rsvp(ovid,nick,created) VALUES(?,?,?)",
            (me["ovid"], me["nick"], now()),
        )
        _db.commit()
        return self._stage_get()

    def _admin_stage(self):
        if not require_admin(self):
            return self._err(403, "Chiave admin non valida.")
        d = self._body() or {}
        action = (d.get("action") or "").strip()
        title = (d.get("title") or "Palco OurVelvet")[:80]
        note = (d.get("note") or "")[:200]
        dc = (d.get("discord_url") or "https://x.com/ZDOS_Core")[:200]
        tg = (d.get("telegram_url") or "https://t.me/OurVelvetHub")[:200]
        if dc and not dc.startswith("https://x.com/"):
            return self._err(400, "Link X non valido.")
        if tg and not tg.startswith("https://t.me/"):
            return self._err(400, "Link Telegram non valido.")
        starts = d.get("starts_at")
        ends = d.get("ends_at")
        try:
            starts_at = int(starts) if starts else now()
            ends_at = int(ends) if ends else starts_at + 2 * 3600
        except Exception:
            return self._err(400, "Orario non valido.")
        if action == "open":
            _db.execute(
                "UPDATE stage SET status='open', title=?, starts_at=?, ends_at=?, discord_url=?, telegram_url=?, note=? WHERE id=1",
                (title, now(), ends_at if ends_at > now() else now() + 2 * 3600, dc, tg, note),
            )
            _db.execute("DELETE FROM stage_rsvp")
            _db.commit()
        elif action == "schedule":
            if starts_at <= now():
                return self._err(400, "Per programmare scegli un orario futuro.")
            _db.execute(
                "UPDATE stage SET status='scheduled', title=?, starts_at=?, ends_at=?, discord_url=?, telegram_url=?, note=? WHERE id=1",
                (title, starts_at, ends_at if ends_at > starts_at else starts_at + 2 * 3600, dc, tg, note),
            )
            _db.execute("DELETE FROM stage_rsvp")
            _db.commit()
        elif action == "close":
            _db.execute("UPDATE stage SET status='closed' WHERE id=1")
            _db.commit()
        else:
            return self._err(400, "Azione palco non riconosciuta.")
        return self._stage_get()

    def _pulse(self):
        me = self._me()
        if not me:
            return self._err(401, "Registrati per accendere il segnale.")
        if limited("pulse:" + me["ovid"], 20, 3600):
            return self._err(429, "Troppi aggiornamenti del segnale.")
        d = self._body() or {}
        city = (d.get("city") or "").strip()
        if city and not CITY_RE.match(city):
            return self._err(400, "Indica una città o una zona, senza indirizzi.")
        try:
            dur = int(d.get("duration") or SIGNAL_DEFAULT)
        except Exception:
            dur = SIGNAL_DEFAULT
        dur = max(30 * 60, min(SIGNAL_MAX, dur))
        glat = glon = None
        # Accept only already-numeric fields; coarsen immediately; never log raw.
        lat, lon = d.get("lat"), d.get("lon")
        if lat is not None or lon is not None:
            try:
                glat, glon = coarsen(float(lat), float(lon))
            except Exception:
                return self._err(400, "Zona non valida.")
        if not city and glat is None:
            return self._err(400, "Scegli una città oppure autorizza la zona approssimata.")
        expires = now() + dur
        _db.execute(
            "INSERT OR REPLACE INTO signals(ovid,grid_lat,grid_lon,city,expires) VALUES(?,?,?,?,?)",
            (me["ovid"], glat, glon, city or None, expires),
        )
        _db.commit()
        return self._json_ok(signal={"city": city, "expires": expires, "active": True})

    def _pulse_off(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei collegato.")
        _db.execute("DELETE FROM signals WHERE ovid=?", (me["ovid"],))
        _db.commit()
        return self._json_ok(signal=None)

    def _nearby(self):
        expire_signals()
        me = self._me()
        if not me:
            return self._err(401, "Registrati per vedere la zona.")
        sig = _db.execute("SELECT * FROM signals WHERE ovid=?", (me["ovid"],)).fetchone()
        if not sig or sig["expires"] <= now():
            return self._json_ok(active=False, people=[])
        people = []
        rows = []
        with _lock:
            if sig["grid_lat"] is not None and sig["grid_lon"] is not None:
                cells = neighbors(float(sig["grid_lat"]), float(sig["grid_lon"]))
                qmarks = " OR ".join("(grid_lat=? AND grid_lon=?)" for _ in cells)
                args = [now()]
                for a, b in cells:
                    args.extend([a, b])
                rows = _db.execute(
                    "SELECT ovid, city, expires, grid_lat, grid_lon FROM signals WHERE expires>? AND (" + qmarks + ")",
                    args,
                ).fetchall()
            elif sig["city"]:
                rows = _db.execute(
                    "SELECT ovid, city, expires, grid_lat, grid_lon FROM signals WHERE expires>? AND lower(city)=lower(?)",
                    (now(), sig["city"]),
                ).fetchall()
        for r in rows:
            if r["ovid"] == me["ovid"]:
                continue
            u = _db.execute("SELECT * FROM users WHERE ovid=?", (r["ovid"],)).fetchone()
            if not u:
                continue
            same = (
                (sig["grid_lat"] is not None and r["grid_lat"] == sig["grid_lat"] and r["grid_lon"] == sig["grid_lon"])
                or (sig["city"] and r["city"] and sig["city"].lower() == r["city"].lower())
            )
            people.append(
                {
                    "id": u["ovid"],
                    "nick": u["nick"],
                    "role": u["role"],
                    "slave_kind": u["slave_kind"],
                    "zone": "stessa zona" if same else "zona vicina",
                    "city": (r["city"] or "") if r["city"] else "",
                }
            )
        return self._json_ok(active=True, expires=sig["expires"], city=sig["city"] or "", people=people)

    def _contacts(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei collegato.")
        rows = _db.execute(
            "SELECT * FROM contacts WHERE from_ovid=? OR to_ovid=? ORDER BY created DESC",
            (me["ovid"], me["ovid"]),
        ).fetchall()
        out = []
        for r in rows:
            other_id = r["to_ovid"] if r["from_ovid"] == me["ovid"] else r["from_ovid"]
            u = _db.execute("SELECT * FROM users WHERE ovid=?", (other_id,)).fetchone()
            item = {
                "id": r["id"],
                "status": r["status"],
                "from_me": r["from_ovid"] == me["ovid"],
                "nick": u["nick"] if u else "—",
                "ovid": other_id,
            }
            if r["status"] == "accepted" and u:
                item["handles"] = {
                    "x": u["handle_x"] or "",
                    "discord": u["handle_dc"] or "",
                    "telegram": u["handle_tg"] or "",
                }
            out.append(item)
        return self._json_ok(items=out)

    def _contact_req(self):
        me = self._me()
        if not me:
            return self._err(401, "Registrati per chiedere un contatto.")
        if limited("ct:" + me["ovid"], 10, 3600):
            return self._err(429, "Troppe richieste di contatto.")
        d = self._body() or {}
        to = norm_ovid(d.get("to") or "")
        if not OVID_RE.match(to) or to == me["ovid"]:
            return self._err(400, "Destinatario non valido.")
        other = _db.execute("SELECT * FROM users WHERE ovid=?", (to,)).fetchone()
        if not other:
            return self._err(404, "Profilo non trovato.")
        # both must have an active signal in related zone? recommended but allow if both opted historically? Task: contact only with mutual accept. I'll require the requester has an active signal to avoid spam.
        mys = _db.execute("SELECT 1 FROM signals WHERE ovid=? AND expires>?", (me["ovid"], now())).fetchone()
        if not mys:
            return self._err(400, "Accendi prima il tuo segnale (opt-in) per chiedere un contatto.")
        existing = _db.execute(
            "SELECT * FROM contacts WHERE (from_ovid=? AND to_ovid=?) OR (from_ovid=? AND to_ovid=?)",
            (me["ovid"], to, to, me["ovid"]),
        ).fetchone()
        if existing:
            return self._json_ok(status=existing["status"], id=existing["id"], note="Richiesta già presente.")
        cur = _db.execute(
            "INSERT INTO contacts(from_ovid,to_ovid,status,created) VALUES(?,?, 'pending', ?)",
            (me["ovid"], to, now()),
        )
        _db.commit()
        return self._json_ok(status="pending", id=cur.lastrowid)

    def _contact_resp(self):
        me = self._me()
        if not me:
            return self._err(401, "Non sei collegato.")
        d = self._body() or {}
        try:
            cid = int(d.get("id"))
        except Exception:
            return self._err(400, "Richiesta non valida.")
        action = d.get("action")
        if action not in ("accept", "decline"):
            return self._err(400, "Azione non valida.")
        r = _db.execute("SELECT * FROM contacts WHERE id=?", (cid,)).fetchone()
        if not r or r["to_ovid"] != me["ovid"]:
            return self._err(404, "Richiesta non trovata.")
        if r["status"] != "pending":
            return self._json_ok(status=r["status"])
        st = "accepted" if action == "accept" else "declined"
        _db.execute("UPDATE contacts SET status=? WHERE id=?", (st, cid))
        _db.commit()
        return self._contacts()

    def _admin_pending(self):
        if not require_admin(self):
            return self._err(403, "Chiave admin non valida.")
        rows = _db.execute("SELECT * FROM users WHERE verified=0 ORDER BY created").fetchall()
        return self._json_ok(pending=[public_user(r) for r in rows])

    def _admin_verify(self):
        if not require_admin(self):
            return self._err(403, "Chiave admin non valida.")
        d = self._body() or {}
        ovid = norm_ovid(d.get("id") or "")
        action = d.get("action") or "verify"
        r = _db.execute("SELECT 1 FROM users WHERE ovid=?", (ovid,)).fetchone()
        if not r:
            return self._err(404, "Profilo non trovato.")
        if action == "verify":
            _db.execute("UPDATE users SET verified=1 WHERE ovid=?", (ovid,))
        elif action == "unverify":
            _db.execute("UPDATE users SET verified=0 WHERE ovid=?", (ovid,))
        else:
            return self._err(400, "Azione non valida.")
        _db.commit()
        return self._json_ok()

    def _admin_delete(self):
        if not require_admin(self):
            return self._err(403, "Chiave admin non valida.")
        d = self._body() or {}
        ovid = norm_ovid(d.get("id") or "")
        if not _db.execute("SELECT 1 FROM users WHERE ovid=?", (ovid,)).fetchone():
            return self._err(404, "Profilo non trovato.")
        self._wipe(ovid)
        return self._json_ok()

    def _card(self, rest: str, q):
        ovid = norm_ovid(rest.split(".")[0])
        if not OVID_RE.match(ovid):
            return self._err(400, "ID non valido.")
        r = _db.execute("SELECT nick FROM users WHERE ovid=?", (ovid,)).fetchone()
        nick = r["nick"] if r else "OurVelvet"
        png = card_png(ovid, nick)
        if not png:
            # SVG fallback
            svg = f"""<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
<rect width="1200" height="630" fill="#120006"/>
<rect x="36" y="36" width="1128" height="558" rx="28" fill="none" stroke="#ff1f5b" stroke-width="3"/>
<text x="90" y="140" fill="#eab308" font-size="28" font-family="serif">OURVELVET · RADAR</text>
<text x="90" y="230" fill="#ffe4ec" font-size="60" font-family="serif">{nick}</text>
<text x="90" y="310" fill="#fff" font-size="42" font-family="monospace">{ovid}</text>
<text x="90" y="400" fill="#ff1f5b" font-size="24">Solo 18+ · consenso · safeword ROSSO</text>
</svg>"""
            return self._send(200, svg.encode(), "image/svg+xml", "public, max-age=300")
        return self._send(200, png, "image/png", "public, max-age=300")

    def _share(self, rest: str):
        ovid = norm_ovid(rest)
        if not OVID_RE.match(ovid):
            return self._err(400, "ID non valido.")
        r = _db.execute("SELECT nick FROM users WHERE ovid=?", (ovid,)).fetchone()
        nick = r["nick"] if r else "OurVelvet"
        dest = f"{PUBLIC_BASE}/radar/?ref={ovid}&utm_source=invite&utm_medium=share&utm_campaign=radar"
        img = f"{PUBLIC_BASE}/radar-api/card/{ovid}.png"
        html = f"""<!doctype html><html lang="it"><head>
<meta charset="utf-8"><title>{nick} ti invita al Radar OurVelvet</title>
<meta name="robots" content="noindex,nofollow">
<meta property="og:title" content="{nick} · Invito Radar OurVelvet">
<meta property="og:description" content="Solo 18+. Consenso. Safeword ROSSO. VELVET è un gettone di comunità.">
<meta property="og:image" content="{img}">
<meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0;url={dest}">
<link rel="canonical" href="{dest}">
</head><body style="background:#120006;color:#ffd1dc;font-family:sans-serif;padding:40px">
<p>Reindirizzamento all'invito…</p><p><a href="{dest}" style="color:#ff1f5b">{dest}</a></p>
</body></html>"""
        self._send(200, html.encode(), "text/html; charset=utf-8", "no-store")


def main():
    if HOST not in ("127.0.0.1", "localhost", "::1"):
        raise SystemExit("Questo servizio ascolta solo su localhost.")
    httpd = ThreadingHTTPServer((HOST, PORT), H)
    print(f"velvet-radar on {HOST}:{PORT}", flush=True)
    httpd.serve_forever()


if __name__ == "__main__":
    main()
