import json, sys, os, re, asyncio, time
from playwright.async_api import async_playwright
ROOT='/workspace/i18n-20261205'
SRC=ROOT+'/src'
def tag(cfg, v='dev', prefix='/assets/i18n/'):
    a='<script src="%szi18n.js?v=%s" data-dict="%s"' % (prefix, v, cfg['dict'])
    if cfg.get('menu'): a+=' data-menu="%s"' % cfg['menu']
    if cfg.get('pos'): a+=' data-menu-pos="%s"' % cfg['pos']
    if cfg.get('legal'): a+=' data-legal'
    return a+'></script>'
async def run(site, pages, lang, mode, viewport=(1280,900), shots=None, actions=None, inject=True, srcdir=SRC+'/assets/i18n', prefix='/assets/i18n/'):
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch(channel='chrome', args=['--no-sandbox'])
        for path,cfg in pages.items():
            ctx=await b.new_context(locale=lang, viewport={'width':viewport[0],'height':viewport[1]}, extra_http_headers={'Accept-Language':lang})
            await ctx.add_init_script("Object.defineProperty(navigator,'languages',{get:()=>['%s']});" % lang + ("window.__ZI18N_COLLECT=1;" if mode=='collect' else ''))
            pg=await ctx.new_page()
            errs=[]
            pg.on('console', lambda m, errs=errs: errs.append(m.type+': '+m.text) if m.type=='error' else None)
            pg.on('pageerror', lambda e, errs=errs: errs.append('pageerror: '+str(e)))
            async def asset(route, request):
                fn=srcdir+'/'+request.url.split(prefix,1)[1].split('?')[0]
                if os.path.exists(fn):
                    ct='text/css' if fn.endswith('.css') else 'application/javascript'
                    await route.fulfill(body=open(fn,'rb').read(), headers={'content-type':ct})
                else:
                    await route.fulfill(status=404, body='')
            if inject:
                await pg.route(re.compile('.*'+re.escape(prefix)+'.*'), asset)
                async def doc(route, request, cfg=cfg):
                    if request.resource_type!='document':
                        return await route.fallback()
                    r=await route.fetch()
                    body=await r.text()
                    if 'zi18n.js' not in body:
                        body=re.sub(r'(<head[^>]*>)', lambda m: m.group(1)+'\n'+tag(cfg,prefix=prefix), body, count=1)
                    h=dict(r.headers); h.pop('content-length',None); h.pop('content-encoding',None)
                    await route.fulfill(status=r.status, headers=h, body=body)
                await pg.route(re.compile('^'+re.escape(site)+'.*'), doc)
            url=site+path+(cfg.get('q',''))
            try:
                await pg.goto(url, wait_until='networkidle', timeout=30000)
            except Exception as e:
                errs.append('goto: '+str(e)[:200])
            await pg.wait_for_timeout(800)
            if actions and path in actions:
                for act in actions[path]:
                    try:
                        if act.startswith('click:'): await pg.click(act[6:], timeout=3000)
                        elif act.startswith('hash:'): await pg.evaluate("location.hash=%s" % json.dumps(act[5:]))
                        elif act.startswith('eval:'): await pg.evaluate(act[5:])
                        await pg.wait_for_timeout(500)
                    except Exception as e: errs.append('action %s: %s' % (act, str(e)[:120]))
            res={'errors':errs}
            res['misses']=await pg.evaluate("window.ZI18N && window.ZI18N.misses || null")
            res['lang']=await pg.evaluate("document.documentElement.lang")
            res['hscroll']=await pg.evaluate("document.documentElement.scrollWidth > window.innerWidth+1")
            res['switch']=await pg.evaluate("!!document.querySelector('.zi18n-sw')")
            if shots:
                os.makedirs(shots, exist_ok=True)
                fn=shots+'/'+(re.sub(r'[^a-z0-9]+','_',site.split('//')[1]+path).strip('_') or 'home')+'_%s_%d.png'%(lang,viewport[0])
                await pg.screenshot(path=fn, full_page=False)
                res['shot']=fn
            out[path]=res
            await ctx.close()
        await b.close()
    return out
if __name__=='__main__':
    cfgf, lang, mode = sys.argv[1], sys.argv[2], sys.argv[3]
    only = sys.argv[4].split(',') if len(sys.argv)>4 and sys.argv[4] else None
    C=json.load(open(cfgf))
    pages={k:v for k,v in C['pages'].items() if not only or k in only}
    acts=C.get('actions')
    r=asyncio.run(run(C['site'], pages, lang, mode, actions=acts, inject=C.get('inject',True), prefix=C.get('prefix','/assets/i18n/')))
    print(json.dumps(r, ensure_ascii=False, indent=1))
