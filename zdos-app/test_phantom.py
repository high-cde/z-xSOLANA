import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch()
        pg=await b.new_page(viewport={'width':412,'height':915})
        await pg.goto('https://x-zdos.it/app/#pay',wait_until='networkidle'); await pg.wait_for_timeout(800)
        captured={}
        async def handler(route):
            captured['url']=route.request.url; await route.fulfill(status=200, body='ok')
        await pg.route('https://phantom.app/**', handler)
        await pg.click('#wConnect'); await pg.wait_for_timeout(1500)
        url=captured['url']; print('deeplink:', url[:160])
        # simulate Phantom: encrypt {public_key, session} to dapp key
        back=await pg.evaluate('''(u)=>{ const q=new URL(u).searchParams; return q.get('dapp_encryption_public_key')+'|'+q.get('redirect_link'); }''', url)
        await pg.goto('https://x-zdos.it/app/',wait_until='networkidle')
        dappPk, redirect = back.split('|')
        ret=await pg.evaluate('''([dappPk,redirect])=>{
          const B58="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
          function enc(bytes){let d=[0];for(const b of bytes){let c=b;for(let j=0;j<d.length;j++){c+=d[j]<<8;d[j]=c%58;c=(c/58)|0}while(c){d.push(c%58);c=(c/58)|0}}let o="";for(let i=0;i<bytes.length&&bytes[i]===0;i++)o+="1";for(let i=d.length-1;i>=0;i--)o+=B58[d[i]];return o}
          function dec(s){let b=[0];for(const ch of s){let c=B58.indexOf(ch);for(let j=0;j<b.length;j++){c+=b[j]*58;b[j]=c&255;c>>=8}while(c){b.push(c&255);c>>=8}}for(let i=0;i<s.length&&s[i]==="1";i++)b.push(0);return new Uint8Array(b.reverse())}
          const ph=nacl.box.keyPair(); const nonce=nacl.randomBytes(24);
          const msg=new TextEncoder().encode(JSON.stringify({public_key:"A4JY5VGS1oGSqMxW6a7EtwTg7q6wjG3uxVpNaHPyG9PJ",session:"x"}));
          const box=nacl.box(msg,nonce,dec(dappPk),ph.secretKey);
          const u=new URL(redirect); u.searchParams.set('phantom_encryption_public_key',enc(ph.publicKey)); u.searchParams.set('nonce',enc(nonce)); u.searchParams.set('data',enc(box));
          return u.toString(); }''',[dappPk,redirect])
        await pg.goto(ret,wait_until='networkidle'); await pg.wait_for_timeout(3000)
        print('after return url:', pg.url)
        print('wallet box:', (await pg.inner_text('#walletBox')).replace('\n',' | '))
        await b.close()
asyncio.run(main())
