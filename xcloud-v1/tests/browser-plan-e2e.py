# Test nel browser contro lo stack locale (tests/local-stack.mjs): piano, pagamento USDC finto, rotazione chiave, scrittura offline durante la rotazione.
import json, re, os, time, urllib.request
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright
BASE = "http://127.0.0.1:18080"; SHOTS = "/workspace/xcloud-20261205/screens"; os.makedirs(SHOTS, exist_ok=True)
A = "sol:TestAaaa11111111111111111111111111111111111"; B = "sol:TestBbbb22222222222222222222222222222222222"
PW = "prova-xcloud-2026!"
errors, results = [], []
def ok(c, m): results.append(bool(c)); print(("PASS " if c else "FAIL ") + m)
def ctl(path, body): urllib.request.urlopen(urllib.request.Request(BASE + path, data=json.dumps(body).encode(), method="POST"))
def api(who, method, p, body=None):
    r = urllib.request.Request(BASE + "/xcloud/api" + p, method=method, headers={"Cookie": "tu=" + who, "Origin": BASE, "Content-Type": "application/json"}, data=None if body is None else json.dumps(body).encode())
    try:
        with urllib.request.urlopen(r) as x: return x.status, json.loads(x.read() or b"{}")
    except urllib.error.HTTPError as e: return e.code, json.loads(e.read() or b"{}")
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def newctx(user, w=1280, h=900, mobile=False):
        c = br.new_context(viewport={"width": w, "height": h}, locale="it-IT", is_mobile=mobile, has_touch=mobile, accept_downloads=True)
        c.add_cookies([{"name": "tu", "value": user, "url": BASE}])
        pg = c.new_page()
        pg.on("console", lambda m: errors.append("console: " + m.text) if m.type == "error" else None)
        pg.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
        return c, pg
    def create_key(pg):
        pg.goto(BASE + "/xcloud/app/", wait_until="networkidle"); pg.wait_for_selector("#authBox h1")
        pw = pg.locator("#authBox input[type=password]"); pw.nth(0).fill(PW); pw.nth(1).fill(PW)
        pg.get_by_role("button", name="Usa solo la passphrase").click()
        pg.wait_for_selector("#app:not([hidden]) .xc-board", timeout=60000)
    def unlock(pg):
        pg.goto(BASE + "/xcloud/app/", wait_until="networkidle"); pg.wait_for_selector("#authBox input[type=password]")
        pg.locator("#authBox input[type=password]").fill(PW); pg.keyboard.press("Enter")
        pg.wait_for_selector("#app:not([hidden])", timeout=60000)
    def modal_ok(pg): pg.locator("#modal .xc-modal-foot .xc-btn.pri").click()
    def add_task(pg, title):
        pg.locator(".xc-head .xc-btn.pri").click(); pg.locator("#modal input[maxlength='200']").fill(title); modal_ok(pg); pg.wait_for_timeout(500)
    # ---- B crea la chiave (serve la chiave pubblica per essere invitato)
    cB, pB = newctx(B); create_key(pB)
    # ---- A: mobile 360 sul piano
    cA, pA = newctx(A, 360, 780, True); create_key(pA)
    ws_id = pA.evaluate("localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('xc.ws.')))"); print("ws", ws_id)
    add_task(pA, "Prima della rotazione")
    pA.locator(".xc-card", has_text="Prima della rotazione").locator(".xc-card-t").click(); pA.wait_for_selector(".xc-title")
    open("/tmp/xc-pre.txt", "w").write("allegato PRIMA della rotazione")
    pA.locator("input[type=file]").set_input_files("/tmp/xc-pre.txt"); pA.wait_for_timeout(2500)
    pA.goto(BASE + "/xcloud/app/#/plan"); pA.wait_for_selector("#plan-pro"); pA.wait_for_timeout(500)
    pA.screenshot(path=SHOTS + "/plan-360-gratis.png", full_page=True)
    txt = pA.inner_text("#view")
    ok("Piano attuale: Gratis" in txt and "25 membri" in txt, "vista piano: Gratis con i limiti attuali")
    ok("Paga con carta" in txt and "USDC" in txt and "Rotazione della chiave" in txt, "listino con carta, USDC/SOL e rotazione chiave")
    # ---- A paga Pro, 3 posti, USDC (pagamento finto sulla chain finta)
    pA.set_viewport_size({"width": 1280, "height": 900})
    pA.locator("#plan-pro input[type=number]").fill("3")
    pA.locator("#plan-pro button", has_text="USDC").click(); pA.wait_for_selector("#modal .xc-qr svg")
    url = pA.locator("#modal code.xc-code").inner_text(); pA.screenshot(path=SHOTS + "/plan-ordine-usdc.png")
    u = urlparse(url); q = parse_qs(u.query); ref = q["reference"][0]; amt = q["amount"][0]
    print("url", url[:80], "amount", amt)
    ok(u.scheme == "solana" and u.netloc.startswith("A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ") or u.path.startswith("A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ"), "Solana Pay verso la tesoreria")
    ctl("/ctl/pay", {"reference": ref, "asset": "usdc", "amount": int(round(float(amt) * 1e6))})
    pA.wait_for_selector("#modal .xc-note.ok", timeout=70000); ok(True, "pagamento rilevato on-chain (finto) e piano attivato")
    pA.wait_for_selector("#view h2:has-text('Piano attuale: Pro')", timeout=15000)
    pA.screenshot(path=SHOTS + "/plan-pro-attivo.png", full_page=True)
    ok("3 membri" in pA.inner_text("#view") or "Posti: 1 membri su 3" in pA.inner_text("#view"), "vista piano: Pro con 3 posti")
    # ---- invito B
    pA.goto(BASE + "/xcloud/app/#/settings"); pA.wait_for_selector("input[placeholder*='utente X']")
    pA.locator("input[placeholder*='utente X']").fill(B); pA.get_by_role("button", name="Invita", exact=True).click(); pA.wait_for_timeout(1200)
    ok(B in pA.inner_text("#view"), "B invitato nel workspace")
    # ---- A2: secondo dispositivo, scrive offline
    cA2, pA2 = newctx(A); unlock(pA2); pA2.wait_for_selector(".xc-board")
    pA2.wait_for_timeout(1500)
    cA2.set_offline(True); add_task(pA2, "Scritto offline da A2"); pA2.wait_for_timeout(500)
    # ---- A rimuove B con rotazione
    pA.reload(wait_until="networkidle"); pA.wait_for_selector("input[placeholder*='utente X']")
    pA.locator(".xc-li", has_text=B).locator("button[aria-label]").click()
    pA.wait_for_selector("#modal .xc-modal-foot"); pA.screenshot(path=SHOTS + "/plan-rimuovi-ruota.png")
    pA.get_by_role("button", name="Rimuovi e ruota la chiave").click(); pA.wait_for_timeout(2500)
    code, info = api(A, "GET", "/ws/" + ws_id + "/plan"); print("plan", code, info.get("epoch"), info.get("plan"))
    ok(info.get("epoch") == 1, "epoca della chiave = 1 dopo la rotazione")
    c2, _ = api(B, "GET", "/ws/" + ws_id + "/ops?since=0"); ok(c2 in (403, 404), f"B rimosso non legge più il workspace ({c2})")
    # ---- A scrive dopo la rotazione, con allegato
    pA.goto(BASE + "/xcloud/app/#/tasks"); pA.wait_for_selector(".xc-board")
    add_task(pA, "Dopo la rotazione")
    pA.locator(".xc-card", has_text="Dopo la rotazione").locator(".xc-card-t").click(); pA.wait_for_selector(".xc-title")
    open("/tmp/xc-post.txt", "w").write("allegato DOPO la rotazione")
    pA.locator("input[type=file]").set_input_files("/tmp/xc-post.txt"); pA.wait_for_timeout(2500)
    # ---- A2 torna online: l'operazione in coda viene ricifrata con la chiave nuova
    cA2.set_offline(False); pA2.reload(wait_until="networkidle"); pA2.wait_for_selector(".xc-board"); pA2.wait_for_timeout(4000)
    pA2.reload(wait_until="networkidle"); pA2.wait_for_selector(".xc-board"); pA2.wait_for_timeout(1500)
    t2 = pA2.inner_text("#view")
    ok("Prima della rotazione" in t2 and "Dopo la rotazione" in t2 and "Scritto offline da A2" in t2, "A2: vede dati pre-rotazione, post-rotazione e il proprio task scritto offline")
    pA.goto(BASE + "/xcloud/app/#/tasks"); pA.reload(wait_until="networkidle"); pA.wait_for_selector(".xc-board"); pA.wait_for_timeout(4000)
    t0=time.time()
    while "Scritto offline da A2" not in pA.text_content("#view") and time.time()-t0 < 40: pA.wait_for_timeout(1000)
    print("A: atteso", round(time.time()-t0,1), "s")
    ok("Scritto offline da A2" in pA.text_content("#view"), "A: riceve il task scritto offline da A2 (ricifrato)")
    cc, oo = api(A, "GET", "/ws/" + ws_id + "/ops?since=0"); print("ops sul server:", [(o["seq"], o["body"].get("k")) for o in oo["ops"]])
    # allegati: scarica il vecchio e il nuovo
    for title, body in (("Prima della rotazione", "allegato PRIMA della rotazione"), ("Dopo la rotazione", "allegato DOPO la rotazione")):
        pA.locator(".xc-card", has_text=title).locator(".xc-card-t").click(); pA.wait_for_selector(".xc-title")
        pA.wait_for_timeout(500)
        link = pA.locator("a, button", has_text=re.compile(r"xc-(pre|post)\.txt")).first
        with pA.expect_download() as dl: link.click()
        ok(open(dl.value.path()).read() == body, "allegato leggibile dopo la rotazione: " + title)
        pA.goto(BASE + "/xcloud/app/#/tasks"); pA.wait_for_selector(".xc-board")
    # ---- viste piano/impostazioni/audit, nessun errore, screenshot
    pA.goto(BASE + "/xcloud/app/#/plan"); pA.wait_for_selector("#plan-pro"); pA.screenshot(path=SHOTS + "/plan-1280.png", full_page=True)
    pA.goto(BASE + "/xcloud/app/#/audit"); pA.wait_for_timeout(1200)
    ok("catena" in pA.inner_text("#view").lower() or "hash" in pA.inner_text("#view").lower(), "registro audit raggiungibile")
    pA.get_by_role("button", name="Esporta registro").click(); pA.wait_for_timeout(1200)
    ok("Team" in pA.inner_text("body"), "esportazione registro su Pro: rimanda al piano Team")
    # esportazione Team dovrebbe dare errore (piano Pro)
    pA.wait_for_timeout(500)
    pA.goto(BASE + "/xcloud/app/#/settings"); pA.wait_for_timeout(1000); pA.screenshot(path=SHOTS + "/impostazioni-1280.png", full_page=True)
    br.close()
bad = [e for e in errors if "favicon" not in e and "404" not in e and "409" not in e and "402" not in e]
print("errori console:", bad); ok(not bad, "nessun errore in console")
print("TUTTO OK" if all(results) else "ERRORI: %d" % results.count(False))
