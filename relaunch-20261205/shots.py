import sys, asyncio, json
from playwright.async_api import async_playwright
base=sys.argv[1]; out=sys.argv[2]; pages=sys.argv[3].split(",")
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        res=[]
        for w in (360,1280):
            for pg in pages:
                ctx=await b.new_context(viewport={"width":w,"height":800}, device_scale_factor=1)
                page=await ctx.new_page(); errs=[]
                page.on("pageerror", lambda e, errs=errs: errs.append(str(e)[:200]))
                page.on("console", lambda m, errs=errs: errs.append("console:"+m.text[:160]) if m.type=="error" else None)
                url=base+pg
                try: await page.goto(url, wait_until="networkidle", timeout=45000)
                except Exception as e: errs.append("goto:"+str(e)[:120])
                await page.wait_for_timeout(2500)
                sw=await page.evaluate("document.documentElement.scrollWidth")
                name=f"{out}/{w}-"+(pg.strip('/').replace('/','_').replace('?','_').replace('=','-') or 'home')+".png"
                await page.screenshot(path=name, full_page=False)
                res.append({"url":url,"w":w,"scrollWidth":sw,"errors":errs[:6],"shot":name})
                await ctx.close()
        await b.close(); print(json.dumps(res,indent=1))
asyncio.run(main())
