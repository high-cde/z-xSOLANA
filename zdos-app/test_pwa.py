import asyncio, json, sys
from playwright.async_api import async_playwright
OUT='/workspace/zdos-app/screens'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        res={}
        for mode,start in [('web','https://x-zdos.it/app/'),('play','https://x-zdos.it/app/?src=play')]:
            ctx=await b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True,user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')
            pg=await ctx.new_page(); errs=[]
            pg.on('console', lambda m: errs.append(m.type+': '+m.text) if m.type in ('error','warning') else None)
            pg.on('pageerror', lambda e: errs.append('pageerror: '+str(e)))
            await pg.goto(start,wait_until='networkidle'); await pg.wait_for_timeout(1500)
            views=['home','pay','gioco','bonk','swap','piani','info'] if mode=='web' else ['home','piani']
            for v in views:
                await pg.evaluate(f"location.hash='#{v}'"); await pg.wait_for_timeout(2500)
                await pg.screenshot(path=f'{OUT}/{mode}-{v}.png')
                if v=='piani': await pg.screenshot(path=f'{OUT}/{mode}-{v}-full.png',full_page=True)
            if mode=='web':
                await pg.evaluate("location.hash='#pay'"); await pg.wait_for_timeout(800)
                await pg.fill('#wAddr','A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ'); await pg.click('#wRead'); await pg.wait_for_timeout(3500)
                await pg.screenshot(path=f'{OUT}/web-pay-wallet.png')
                res['wallet']=await pg.inner_text('#walletBox')
                res['lsd']=await pg.inner_text('#lsdFacts')
                await pg.evaluate("location.hash='#bonk'"); await pg.wait_for_timeout(2500)
                res['bonk']=await pg.inner_text('#bonkFacts')
                # deep link URL test (no navigation)
                res['sw']=await pg.evaluate("navigator.serviceWorker.getRegistration('/app/').then(r=>!!r)")
                ov=await pg.evaluate("document.documentElement.scrollWidth")
                res['scrollWidth']=ov
            res[mode+'_errors']=errs
            await ctx.close()
        await b.close()
        print(json.dumps(res,indent=1,ensure_ascii=False))
asyncio.run(main())
