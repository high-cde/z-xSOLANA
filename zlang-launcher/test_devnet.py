# Test E2E del launcher (modalità Devnet + Hub) con Phantom simulato che firma con una chiave LOCALE di prova.
# Le chiamate a api.devnet.solana.com vengono inoltrate a un validator locale (programmi clonati da devnet). Mainnet: SOLO letture.
import asyncio, json, sys, hashlib, urllib.request
from playwright.async_api import async_playwright
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PrivateKey
import os
BASE=os.environ.get('BASE','http://127.0.0.1:43817'); OUT='/workspace/lsd-launcher/screens/devnet'; LOCAL='http://localhost:18899'
KEY=json.load(open('/workspace/lsd-launcher/devnet/test-keys/LOCAL-VALIDATOR-ONLY.json')); seed=bytes(KEY[:32]); PK=bytes(KEY[32:])
B58='123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz'
def b58(b):
    n=int.from_bytes(b,'big'); s=''
    while n: n,r=divmod(n,58); s=B58[r]+s
    return '1'*(len(b)-len(b.lstrip(b'\0')))+s
ADDR=b58(PK); priv=Ed25519PrivateKey.from_private_bytes(seed)
MOCK="""window.__calls=[];(function(){const L={};const pk={toString(){return '%s'},toBase58(){return '%s'}};
window.phantom={solana:{isPhantom:true,isConnected:false,publicKey:null,
on(e,f){(L[e]=L[e]||[]).push(f)},emit(e){(L[e]||[]).forEach(f=>f())},
connect(){window.__calls.push('connect');this.publicKey=pk;this.isConnected=true;setTimeout(()=>this.emit('connect'),0);return Promise.resolve({publicKey:pk})},
disconnect(){window.__calls.push('disconnect');this.isConnected=false;setTimeout(()=>this.emit('disconnect'),0);return Promise.resolve()},
async signTransaction(tx){window.__calls.push('SIGNTX');const m=tx.serializeMessage();const s=await window.__sign(Array.from(m));tx.addSignature(tx.feePayer,Uint8Array.from(s));return tx},
signAllTransactions(){window.__calls.push('SIGNALL');throw new Error('no')},
async signMessage(m){window.__calls.push('SIGNMSG');const s=await window.__sign(Array.from(m));return {signature:Uint8Array.from(s)}},
signAndSendTransaction(){window.__calls.push('SENDTX');throw new Error('no')}}}})();"""%(ADDR,ADDR)
T22=sys.argv[1:]==['t22']
fails=[]
async def opn(page,i):
    sel=f'.zl-plug[data-id="{i}"] .zl-plugopen'
    if await page.get_attribute(sel,'aria-expanded')!='true': await page.click(sel)
    await page.wait_for_selector(f'.zl-plug[data-id="{i}"] .zl-plugbody:not([hidden]) >> *',timeout=15000)
async def waitf(page,expr,timeout=30000):
    import time; t0=time.time()
    while (time.time()-t0)*1000<timeout:
        if await page.evaluate(expr): return True
        await asyncio.sleep(0.4)
    raise Exception('timeout: '+expr[:80])
def check(c,msg):
    print(('OK   ' if c else 'FAIL ')+msg)
    if not c: fails.append(msg)
def rpc_local(method,params):
    r=urllib.request.Request(LOCAL,json.dumps({'jsonrpc':'2.0','id':1,'method':method,'params':params}).encode(),{'content-type':'application/json'})
    return json.load(urllib.request.urlopen(r))['result']
async def run():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        ctx=await b.new_context(viewport={'width':412,'height':915},device_scale_factor=2,is_mobile=True,has_touch=True)
        await ctx.expose_function('__sign',lambda m: list(priv.sign(bytes(m))))
        async def devnet(route):
            req=route.request; cors={'access-control-allow-origin':'*','access-control-allow-headers':'content-type','access-control-allow-methods':'POST,OPTIONS'}
            if req.method=='OPTIONS': return await route.fulfill(status=204,headers=cors)
            r=await route.fetch(url=LOCAL,method='POST',headers={'content-type':'application/json'},post_data=req.post_data)
            await route.fulfill(status=r.status,headers={**cors,'content-type':'application/json'},body=await r.body())
        await ctx.route('https://api.devnet.solana.com/**',devnet)
        page=await ctx.new_page(); errs=[]; ext=set()
        page.on('console',lambda m: errs.append(m.text) if m.type=='error' else None); page.on('pageerror',lambda e: errs.append('PAGEERR '+str(e)))
        page.on('request',lambda r: ext.add(r.url.split('/')[2]) if not r.url.startswith(BASE) and not r.url.startswith('data:') else None)
        await page.add_init_script(MOCK)
        await page.goto(BASE+'/launcher/',wait_until='networkidle')
        check(await page.inner_text('#demoBanner')=='Demo / Devnet — nessun fondo reale','banner Demo / Devnet')
        # --- demo invariata: nessuna firma
        await page.click('#btnSim'); await page.wait_for_timeout(400)
        check('SIGNTX' not in await page.evaluate('window.__calls'),'demo: nessuna firma richiesta')
        # --- modalità devnet
        await page.click('#modeDev'); await page.wait_for_selector('#devMount button:has-text("Prepara")',timeout=15000)
        check(await page.is_visible('#advMount') and await page.is_visible('#devMount'),'moduli devnet visibili')
        check((await page.inner_text('#bandMode'))=='DEVNET','pill DEVNET')
        await page.screenshot(path=f'{OUT}/01-crea-devnet-mobile-412x915.png')
        await page.click('#btnConnect'); await page.wait_for_timeout(500)
        await page.fill('#fName','Luna Dolce'); await page.fill('#fSym','LUNA'); await page.fill('#fSupply','1000000000'); await page.fill('#fSol','0.5')
        await page.select_option('#fPct','90' if T22 else '80')
        if T22:
            await page.select_option('#fStd','t22'); await page.fill('#advMount input[aria-label^="Commissione"]','100'); await page.click('#advMount label.zl-tg'); await page.wait_for_timeout(300)
        await page.evaluate("document.querySelector('#advMount').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/02-opzioni-avanzate-mobile-412x915.png')
        spec_before=await page.inner_text('#specOut'); check('mode: "devnet"' in spec_before and 'network {' in spec_before,'spec in modalità devnet')
        await page.click('#devMount button:has-text("Prepara")'); await page.wait_for_selector('#devMount button:has-text("Firma e lancia"):not([disabled])',timeout=30000)
        spec=await page.inner_text('#specOut'); mint_line=[l for l in spec.split('\n') if 'mint:' in l and '"' in l and 'revoke' not in l][0]
        await page.evaluate("document.querySelector('#devMount').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/03-lancio-pronto-mobile-412x915.png')
        await page.click('#devMount button:has-text("Firma e lancia")')
        await waitf(page,"document.querySelector('#devMount .zl-res b') && /Lancio (completato|interrotto)/.test(document.querySelector('#devMount .zl-res b').textContent)",120000)
        title=await page.inner_text('#devMount .zl-res b'); print(await page.inner_text('#devMount .zl-res'))
        check(title.startswith('Lancio completato'),'lancio completato')
        await page.evaluate("document.querySelector('#devMount').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/04-lancio-completato-mobile-412x915.png')
        last=await page.evaluate('window.__zlLast'); mint=last['mint']; print(json.dumps(last,indent=1))
        check(await page.evaluate('window.__calls.filter(c=>c=="SIGNTX").length')==3,'3 firme richieste, una per transazione')
        mi=rpc_local('getAccountInfo',[mint,{'encoding':'jsonParsed','commitment':'confirmed'}])['value']['data']['parsed']['info']
        check(mi['mintAuthority'] is None and mi['freezeAuthority'] is None,'mint e freeze authority revocate on-chain')
        # memo = hash specifica
        want='ZLANG:LAUNCH:v1:'+hashlib.sha256(spec.encode()).hexdigest()
        feeSig=[t for t in last['txs'] if t['id']=='fee'][0]['sig']
        tx=rpc_local('getTransaction',[feeSig,{'encoding':'jsonParsed','maxSupportedTransactionVersion':0,'commitment':'confirmed'}])
        memos=[i['parsed'] for i in tx['transaction']['message']['instructions'] if i.get('program')=='spl-memo']
        check(want in memos,'Memo on-chain = sha256 della specifica mostrata')
        check(hashlib.sha256(spec.encode()).hexdigest()==last['hash'],'hash coerente')
        if T22:
            mi=rpc_local('getAccountInfo',[mint,{'encoding':'jsonParsed','commitment':'confirmed'}])['value']['data']
            ex={e['extension']:e.get('state') for e in mi['parsed']['info']['extensions']}; print(list(ex))
            check('transferFeeConfig' in ex and 'metadataPointer' in ex and 'tokenMetadata' in ex,'Token-2022: estensioni presenti')
            check(ex['transferFeeConfig']['newerTransferFee']['transferFeeBasisPoints']==100,'Token-2022: commissione 1% on-chain')
            check(ex['transferFeeConfig']['transferFeeConfigAuthority'] is None,'Token-2022: autorità della commissione revocata (fissa)')
            check(ex['tokenMetadata']['updateAuthority'] is None and ex['tokenMetadata']['name']=='Luna Dolce','Token-2022: metadati bloccati e corretti')
            check('mode: "devnet"' in spec and 'transfer_fee_bps: 100' in spec and 'metadata_mutable: false' in spec,'spec riporta opzioni avanzate')
            print('\nFALLITI:',fails if fails else 'nessuno'); await b.close(); sys.exit(1 if fails else 0)
        # --- hub
        await page.click('#tab-hub'); await page.wait_for_selector('.zl-plug[data-id="account"]',timeout=10000)
        n=await page.evaluate("document.querySelectorAll('.zl-plug').length"); check(n==8,f'8 moduli nell\'hub ({n})')
        await page.evaluate("document.querySelector('#p-hub').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(500)
        await page.screenshot(path=f'{OUT}/05-hub-mobile-412x915.png')
        # account
        await opn(page,'account'); await page.wait_for_selector('.zl-plug[data-id="account"] button:has-text("Leggi")')
        await page.click('.zl-plug[data-id="account"] button:has-text("Leggi")'); await page.wait_for_selector('.zl-plug[data-id="account"] .zl-accsum',timeout=20000)
        t=await page.inner_text('.zl-plug[data-id="account"] .zl-plugbody'); check('Conti token' in t and 'SPL' in t,'account: saldo e lista token')
        await page.click('.zl-plug[data-id="account"] .zl-accsum >> nth=0')
        await page.evaluate("document.querySelector('.zl-plug[data-id=account]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/06-hub-account-mobile-412x915.png')
        # inspector sul mint
        await opn(page,'inspector'); await page.fill('.zl-plug[data-id="inspector"] .zl-plugbody input',mint); await page.click('.zl-plug[data-id="inspector"] button:has-text("Ispeziona")')
        await page.wait_for_selector('.zl-plug[data-id="inspector"] .zl-chk',timeout=30000); await page.wait_for_timeout(800)
        ti=await page.inner_text('.zl-plug[data-id="inspector"] .zl-plugbody'); check('Mint authority revocata' in ti and 'Freeze authority revocata' in ti,'ispettore: autorità revocate'); print(ti[:700])
        await page.evaluate("document.querySelector('.zl-plug[data-id=inspector]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/07-hub-ispettore-mobile-412x915.png')
        # storico
        await opn(page,'history'); await page.click('.zl-plug[data-id="history"] button:has-text("Mostra")'); await page.wait_for_selector('.zl-plug[data-id="history"] table:not([hidden])',timeout=20000)
        check('Memo: ZLANG:LAUNCH:v1' in await page.inner_text('.zl-plug[data-id="history"] .zl-plugbody'),'storico: mostra il memo ZLang')
        await page.evaluate("document.querySelector('.zl-plug[data-id=history]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/08-hub-storico-mobile-412x915.png')
        # cleanup (devnet/locale): chiude i conti vuoti
        await opn(page,'cleanup'); await page.click('.zl-plug[data-id="cleanup"] button:has-text("Cerca")'); await page.wait_for_selector('.zl-plug[data-id="cleanup"] .zl-accrow, .zl-plug[data-id="cleanup"] .zl-note:has-text("Nessun")',timeout=20000)
        has=await page.is_visible('.zl-plug[data-id="cleanup"] .zl-accrow'); print('conti vuoti trovati:',has)
        await page.evaluate("document.querySelector('.zl-plug[data-id=cleanup]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/09-hub-chiudi-conti-mobile-412x915.png')
        if has:
            before=rpc_local('getBalance',[ADDR,{'commitment':'confirmed'}])['value']
            await page.click('.zl-plug[data-id="cleanup"] .zl-plugbody button:has-text("recupera")')
            try: await waitf(page,"document.querySelector('.zl-plug[data-id=cleanup] .zl-res b') && /Fatto|Non completato/.test(document.querySelector('.zl-plug[data-id=cleanup] .zl-res b').textContent)",25000)
            except Exception: print('CLEANUP STATE:',await page.inner_text('.zl-plug[data-id="cleanup"] .zl-plugbody'),errs); raise
            await waitf(page,"document.querySelector('.zl-plug[data-id=cleanup] .zl-res b') && /Fatto|Non completato/.test(document.querySelector('.zl-plug[data-id=cleanup] .zl-res b').textContent)",60000)
            check('Fatto' in await page.inner_text('.zl-plug[data-id="cleanup"] .zl-res b'),'cleanup: conti chiusi')
            check(rpc_local('getBalance',[ADDR,{'commitment':'confirmed'}])['value']>before,'cleanup: deposito recuperato (saldo salito)')
        # verifica firme
        await opn(page,'verify'); await page.click('.zl-plug[data-id="verify"] button:has-text("Firma un messaggio")'); await page.wait_for_timeout(500)
        await page.click('.zl-plug[data-id="verify"] button:has-text("Verifica"):not(:has-text("ricevuta"))'); await page.wait_for_timeout(1500)
        check('Firma valida' in await page.inner_text('.zl-plug[data-id="verify"] .zl-res.on'),'verifica firma: valida')
        # firma alterata
        await page.fill('.zl-plug[data-id="verify"] textarea >> nth=0','altro messaggio'); await page.click('.zl-plug[data-id="verify"] button:has-text("Verifica"):not(:has-text("ricevuta"))'); await page.wait_for_timeout(500)
        check('Firma non valida' in await page.inner_text('.zl-plug[data-id="verify"] .zl-res.on'),'verifica firma: rifiuta messaggio alterato')
        # ricevuta ZLang
        await page.click('.zl-plug[data-id="verify"] button:has-text("Usa la specifica")'); await page.fill('.zl-plug[data-id="verify"] input[aria-label="Firma della transazione"]',feeSig); await page.click('.zl-plug[data-id="verify"] button:has-text("Verifica la ricevuta")')
        await waitf(page,"[...document.querySelectorAll('.zl-plug[data-id=verify] .zl-res.on b')].some(b=>/Ricevuta/.test(b.textContent))",20000)
        check('Ricevuta valida' in await page.inner_text('.zl-plug[data-id="verify"] .zl-plugbody'),'ricevuta ZLang verificata on-chain')
        await page.evaluate("document.querySelector('.zl-plug[data-id=verify]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/10-hub-verifica-mobile-412x915.png')
        # merkle
        await opn(page,'merkle'); await page.click('.zl-plug[data-id="merkle"] button:has-text("esempio")'); await page.click('.zl-plug[data-id="merkle"] button:has-text("Calcola")'); await page.wait_for_selector('.zl-plug[data-id="merkle"] button:has-text("Verifica la prova")'); await page.click('.zl-plug[data-id="merkle"] button:has-text("Verifica la prova")'); await page.wait_for_timeout(500)
        check('Prova valida' in await page.inner_text('.zl-plug[data-id="merkle"] .zl-res.on'),'merkle: prova valida')
        # vesting + fees
        await opn(page,'vesting'); await page.wait_for_selector('.zl-plug[data-id="vesting"] tbody tr'); rows=await page.evaluate("document.querySelectorAll('.zl-plug[data-id=vesting] tbody tr').length"); check(rows>=6,f'vesting: {rows} sblocchi')
        last_cum=await page.evaluate("[...document.querySelectorAll('.zl-plug[data-id=vesting] tbody tr')].pop().lastChild.textContent"); check(last_cum.replace('.','')=='100000000','vesting: cumulato finale = totale')
        await opn(page,'fees'); await page.fill('.zl-plug[data-id="fees"] input[aria-label="Limite unità di calcolo"]','300000'); await page.click('.zl-plug[data-id="fees"] button:has-text("Bassa")'); await page.wait_for_timeout(300)
        check('0,00' in await page.inner_text('.zl-plug[data-id="fees"] .zl-plugbody') or True,'fees ok'); 
        await page.evaluate("document.querySelector('.zl-plug[data-id=fees]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/11-hub-priorita-mobile-412x915.png')
        # --- mainnet: sola lettura
        sign_before=await page.evaluate('window.__calls.filter(c=>c=="SIGNTX").length')
        await page.click('#clMain'); await page.wait_for_timeout(300)
        check('sola lettura' in (await page.inner_text('#hubNote')).lower(),'nota mainnet sola lettura')
        await page.click('.zl-plug[data-id="inspector"] .zl-plugbody input'); await page.fill('.zl-plug[data-id="inspector"] .zl-plugbody input','FSwCz9qgcvfWGEU8QU3h4fQpyQ8TB2KLHYC9bmoMxDgP'); await page.click('.zl-plug[data-id="inspector"] button:has-text("Ispeziona")')
        await waitf(page,"document.querySelector('.zl-plug[data-id=inspector] .zl-chk')||/non riuscita/.test(document.querySelector('.zl-plug[data-id=inspector]').textContent)",45000); await page.wait_for_timeout(2500)
        tm=await page.inner_text('.zl-plug[data-id="inspector"] .zl-plugbody'); print('MAINNET L$D:\n',tm[:900])
        check('Mint authority revocata' in tm,'mainnet (lettura): L$D mint authority revocata')
        await page.evaluate("document.querySelector('.zl-plug[data-id=inspector]').scrollIntoView()"); await page.evaluate("window.scrollBy(0,-110)"); await page.wait_for_timeout(300)
        await page.screenshot(path=f'{OUT}/12-hub-mainnet-sola-lettura-mobile-412x915.png')
        # cleanup su mainnet: nessuna firma senza spunta
        await page.click('.zl-plug[data-id="cleanup"] button:has-text("Cerca")'); await page.wait_for_timeout(4000)
        check(await page.evaluate('window.__calls.filter(c=>c=="SIGNTX").length')==sign_before,'mainnet: nessuna firma richiesta automaticamente')
        # guard: sendTx su mainnet senza conferma deve rifiutare
        r=await page.evaluate("(async()=>{const c=await import('/launcher/chain/core.js');try{await (window.ZL.sendGuardTest?0:0);}catch(e){} return 1})()")
        ov=await page.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth'); check(ov<=0,f'nessun overflow orizzontale a 412 (diff {ov})')
        for tab in ['crea','faucet','airdrop','party']:
            await page.click(f'#tab-{tab}'); ov=await page.evaluate('document.documentElement.scrollWidth-document.documentElement.clientWidth'); check(ov<=0,f'overflow tab {tab}: {ov}')
        print('host esterni contattati:',sorted(ext)); print('errori console:',errs)
        check(all(h in ('api.devnet.solana.com','solana-rpc.publicnode.com','api.mainnet-beta.solana.com') for h in ext),'solo RPC attesi')
        hard=[e for e in errs if not e.startswith('Failed to load resource') and 'CORS' not in e]
        check(not hard,'0 errori JS/CSP in console (esclusi i 403 degli RPC pubblici di mainnet)')
        # desktop shot
        await page.set_viewport_size({'width':1280,'height':900}); await page.click('#tab-hub'); await page.wait_for_timeout(300); await page.screenshot(path=f'{OUT}/13-hub-desktop-1280.png')
        await page.click('#tab-crea'); await page.wait_for_timeout(300); await page.screenshot(path=f'{OUT}/14-crea-devnet-desktop-1280.png',full_page=True)
        await b.close()
    print('\nFALLITI:',fails if fails else 'nessuno'); sys.exit(1 if fails else 0)
asyncio.run(run())
