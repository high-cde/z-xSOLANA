# Test flusso Radar della Carne con profili usa-e-getta (DSN-X 2026-12-05).
# Uso: BASE=http://127.0.0.1:8793/api [ADMIN_KEY=...] python3 test_flow.py   (con ADMIN_KEY prova anche il palco)
import json, os, sys, urllib.request, urllib.error
B = os.environ.get("BASE", "http://127.0.0.1:8793/api"); AK = os.environ.get("ADMIN_KEY", "")
def call(m, p, body=None, tok=None, admin=False):
    h = {"Content-Type": "application/json", "User-Agent": "dsnx-test"}
    if tok: h["X-Radar-Token"] = tok
    if admin: h["X-Admin-Key"] = AK
    rq = urllib.request.Request(B + p, data=json.dumps(body).encode() if body is not None else None, headers=h, method=m)
    try:
        with urllib.request.urlopen(rq, timeout=15) as r: return r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
def ok(c, msg):
    print(("OK  " if c else "KO  ") + msg)
    if not c: sys.exit(1)
def reg(nick, role, kind=None, invite=None):
    b = {"nick": nick, "role": role, "handle_tg": "@" + nick.lower(), "age18": True, "consent": True, "safeword": True}
    if kind: b["slave_kind"] = kind
    if invite: b["invite"] = invite
    return call("POST", "/register", b)
created = []
c, r = call("POST", "/register", {"nick": "DxNoConsent", "role": "slave", "slave_kind": "curioso", "handle_tg": "@dxnoconsent", "age18": False, "consent": True, "safeword": True}); ok(c == 400, "registrazione senza 18+ rifiutata")
c, m = reg("DxTestMistress", "mistress"); ok(c == 200 and m["user"]["id"].startswith("OV-"), "registrazione Mistress -> ID " + m["user"]["id"]); created.append(m); M = m["user"]["id"]
c, l = call("POST", "/login", {"id": M, "recovery": m["recovery"]}); ok(c == 200, "login con ID + codice di recupero")
m["token"] = l["token"]
c, me = call("GET", "/me", tok=l["token"]); ok(c == 200 and me["user"]["id"] == M, "sessione /me")
c, i = call("GET", "/invite/" + M); ok(i.get("invite_limit") == 10, "Mistress: limite inviti 10")
c, f = reg("DxTestFedele", "slave", "fedele", invite=M); ok(c == 200, "Fedele invitato con codice " + M); created.append(f); F = f["user"]["id"]
c, i = call("GET", "/invite/" + F); ok(i.get("invite_limit") == 5, "Fedele: limite inviti 5")
c, cu = reg("DxTestCurioso", "slave", "curioso", invite=F); ok(c == 200, "Curioso invitato dal Fedele"); created.append(cu); C = cu["user"]["id"]
c, i = call("GET", "/invite/" + C); ok(i.get("invite_limit") == 3, "Curioso: limite inviti 3")
c, i = call("GET", "/invite/" + M); ok(i.get("invites_left") == 9, "inviti rimasti alla Mistress: 9")
c, x = reg("DxTestBadInv", "slave", "curioso", invite="OV-ZZZZ-VELVET"); ok(c == 400, "codice invito inesistente rifiutato")
c, s = call("GET", "/stage"); ok(c == 200 and "discord.gg" not in json.dumps(s), "palco leggibile, nessun link Discord (stato: %s)" % s.get("status"))
c, q = call("GET", "/mistresses"); ok(c == 200 and q.get("official"), "elenco Mistress ufficiali/verificate")
with urllib.request.urlopen(B + "/card/" + M + ".png", timeout=15) as r: print("INFO card:", r.status, r.headers.get("Content-Type"))
if AK:
    c, s = call("POST", "/admin/stage", {"action": "open", "title": "Palco di prova DSN-X", "note": "test"}, admin=True); ok(c == 200 and s["status"] == "open", "palco aperto dallo staff")
    c, s = call("POST", "/stage/rsvp", {}, tok=l["token"]); ok(c == 200 and s.get("joined"), "iscrizione al palco")
    ok("DxTestMistress" in s["attendees"], "iscritto visibile tra i presenti")
    c, s = call("POST", "/admin/stage", {"action": "close"}, admin=True); ok(c == 200 and s["status"] == "closed", "palco chiuso")
for u in reversed(created):
    t = u["token"]
    c, d = call("POST", "/account/delete", {"recovery": u["recovery"]}, tok=t); ok(c == 200, "cancellato " + u["user"]["id"])
print("TUTTO OK")
