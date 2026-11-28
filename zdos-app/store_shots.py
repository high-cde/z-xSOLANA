import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={'width':412,'height':732},device_scale_factor=1080/412,is_mobile=True,has_touch=True)
        pg=await ctx.new_page()
        await pg.goto('https://x-zdos.it/app/?src=play',wait_until='networkidle'); await pg.wait_for_timeout(1500)
        for i,v in enumerate(['home','pay','gioco','bonk','swap','piani']):
            await pg.evaluate(f"location.hash='#{v}'"); await pg.wait_for_timeout(1200)
            if False:
                await pg.fill('#wAddr','A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ'); await pg.click('#wRead'); await pg.wait_for_timeout(3500)
            if v in ('gioco','bonk'): await pg.wait_for_timeout(2000)
            await pg.screenshot(path=f'/workspace/zdos-app/store/phone-{i+1}-{v}.png')
        await pg.evaluate("localStorage.removeItem('zdosWallet')")
        await b.close()
asyncio.run(main())
