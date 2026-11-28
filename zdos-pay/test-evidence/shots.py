import json, re
from playwright.sync_api import sync_playwright
LINKS = {k:"https://buy.stripe.com/TEST"+k.replace("_","")[:10].ljust(10,"x") for k in "zdesk_pass7 zdesk_mensile zdesk_annuale xcloud_starter xcloud_pro xcloud_business social_audit social_base social_plus social_pro social_grafiche".split()}
pages = [("servizi","https://x-zdos.it/servizi/"),("xcloud","https://x-zdos.it/xcloud/prezzi/"),("rimborsi","https://x-zdos.it/legale/rimborsi/"),("ritorno","https://x-zdos.it/verifica-metodo/?esito=annullato"),("zdesk-pro","https://zdesk.x-zdos.it/?tab=pro"),("merito","https://ourvelvet.online/merito/#verifica")]
out = {}
with sync_playwright() as p:
    b = p.chromium.launch()
    for mode in ("inattivo","attivo-simulato"):
        ctx = b.new_context(viewport={"width":412,"height":915}, device_scale_factor=1, locale="it-IT")
        pg = ctx.new_page()
        if mode != "inattivo":
            def h(route):
                route.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin":"*"}, body=json.dumps({"ok":True,"active":True,"contact_email":"","links":LINKS}))
            pg.route("**/api/pay/links", h)
        for name,url in pages:
            pg.goto(url, wait_until="networkidle"); pg.wait_for_timeout(800)
            if name=="merito": pg.evaluate("document.getElementById('verifica').scrollIntoView()"); pg.wait_for_timeout(300)
            sw = pg.evaluate("document.documentElement.scrollWidth")
            btns = pg.evaluate("""[...document.querySelectorAll('[data-pay],.pro-btn')].map(b=>[b.textContent.trim(), b.getAttribute('href')||null, b.getAttribute('aria-disabled')])""")
            ext = pg.evaluate("[...document.querySelectorAll('a[href]')].map(a=>a.href).filter(h=>/ourvelvet|velvethub|18\\+/i.test(h))")
            out[f"{mode}/{name}"] = {"scrollWidth":sw, "overflow": sw>412, "bottoni":btns, "link18":ext, "title":pg.title()}
            pg.screenshot(path=f"screens/{mode}-{name}.png", full_page=(name not in ("zdesk-pro","merito")))
        ctx.close()
    b.close()
json.dump(out, open("shots-result.json","w"), ensure_ascii=False, indent=1)
for k,v in out.items(): print(k, "w=",v["scrollWidth"], "overflow" if v["overflow"] else "ok", "| bottoni:", [x[0][:28] + ("→"+x[1][-6:] if x[1] else "") for x in v["bottoni"]][:4], "| 18+:", v["link18"])
