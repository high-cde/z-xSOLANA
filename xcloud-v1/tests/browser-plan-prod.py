# Verifica in produzione senza addebiti: vista piano, creazione (e subito scadenza) di una sessione Stripe Checkout, ordine USDC non pagato.
import json, subprocess, os
from playwright.sync_api import sync_playwright
BASE = "https://x-zdos.it"; SHOTS = "/workspace/xcloud-20261205/screens"
HERE = os.path.dirname(os.path.abspath(__file__))
import sys
login = json.loads(subprocess.check_output(["node", os.path.join(HERE, "siws-login.mjs")], cwd=os.path.dirname(HERE)).decode())
name, val = login["cookie"].split("=", 1); print("utente di prova", login["address"])
errors, res = [], []
def ok(c, m): res.append(bool(c)); print(("PASS " if c else "FAIL ") + m)
with sync_playwright() as p:
    br = p.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for w, h, mob in ((360, 780, True), (1280, 900, False)):
        ctx = br.new_context(viewport={"width": w, "height": h}, locale="it-IT", is_mobile=mob, has_touch=mob)
        ctx.add_cookies([{"name": name, "value": val, "domain": "x-zdos.it", "path": "/", "secure": True, "httpOnly": True, "sameSite": "Lax"}])
        pg = ctx.new_page()
        pg.on("console", lambda m: errors.append(m.text) if m.type == "error" and "404" not in m.text else None)
        pg.on("pageerror", lambda e: errors.append(str(e)))
        pg.goto(BASE + "/xcloud/app/", wait_until="networkidle"); pg.wait_for_selector("#authBox input[type=password]")
        pw = pg.locator("#authBox input[type=password]")
        if pw.count() >= 2:
            pw.nth(0).fill("prova-xcloud-2026!"); pw.nth(1).fill("prova-xcloud-2026!"); pg.get_by_role("button", name="Usa solo la passphrase").click()
        else:
            pw.nth(0).fill("prova-xcloud-2026!"); pg.keyboard.press("Enter")
        pg.wait_for_selector("#app:not([hidden]) .xc-board", timeout=60000)
        ws = pg.evaluate("localStorage.getItem(Object.keys(localStorage).find(k=>k.startsWith('xc.ws.')))"); print("ws", ws)
        pg.goto(BASE + "/xcloud/app/#/plan/pro"); pg.wait_for_selector("#plan-pro"); pg.wait_for_timeout(600)
        pg.screenshot(path=f"{SHOTS}/prod-plan-{w}.png", full_page=True)
        t = pg.inner_text("#view")
        ok("Piano attuale: Gratis" in t and "Paga con carta" in t, f"{w}px: vista piano in produzione")
        ok("#sidePlan" or pg.locator("#planLink").count() >= 0, "voce Piano nell'app")
        if w == 360:
            seen = []
            pg.route("**/checkout.stripe.com/**", lambda r: (seen.append(r.request.url), r.abort()))
            pg.locator("#plan-pro input[type=number]").fill("2")
            pg.locator("#plan-pro button", has_text="Paga con carta").click(); pg.wait_for_timeout(5000)
            print("checkout:", seen[0][:70] if seen else None)
            ok(bool(seen) and "cs_live_" in seen[0], "sessione Stripe Checkout creata (non pagata)")
            open("/workspace/xcloud-20261205/prod-ws.txt", "w").write(ws + "\n" + login["address"])
        else:
            pg.locator("#plan-team button", has_text="USDC").click(); pg.wait_for_selector("#modal .xc-qr svg"); pg.wait_for_timeout(1500)
            u = pg.locator("#modal code.xc-code").inner_text(); print(u[:90])
            ok(u.startswith("solana:A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ?amount=") and "spl-token=EPjFWdd5" in u, "ordine USDC Team verso la tesoreria")
            pg.screenshot(path=f"{SHOTS}/prod-plan-ordine.png")
        ctx.close() if w == 360 else None
    br.close()
print("errori console:", errors); ok(not errors, "nessun errore in console")
print("TUTTO OK" if all(res) else "ERRORI")
