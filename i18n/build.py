import json, sys, re, os, glob, html
ROOT='/workspace/i18n-20261205'
def norm(s): return re.sub(r'[\s\u00a0]+',' ',s).strip()
EDGE=re.compile(r'^((?:[\s\u00a0\u2190-\u2bff\u2700-\u27bf\ufe0f\u200d•·*#|>«»"“”\'‘’\-–—✦]|[\U00010000-\U0010ffff])*)([\s\S]*?)([\s\u00a0•·→↗←↓↑›»”"’\':;.,!?…*\-–—|✦]*)$')
def load_master(site):
    M={}; RX=[]; KEEP=set(); global KEYS; KEYS={}
    for f in sorted(glob.glob(f'{ROOT}/tr/{site}/*.json'))+sorted(glob.glob(f'{ROOT}/tr/common/*.json')):
        d=json.load(open(f))
        for k,v in d.items():
            if k=='__rx__': RX+=v; continue
            if k=='__keep__': KEEP|=set(v); continue
            if k=='__keys__': KEYS.update(v); continue
            assert isinstance(v,list) and len(v)==4, (f,k)
            for x in v: assert isinstance(x,str) and x.strip(), (f,k,v)
            # placeholder check
            ph=sorted(re.findall(r'<\d+>|</\d+>|<br>',k))
            for x in v:
                assert sorted(re.findall(r'<\d+>|</\d+>|<br>',x))==ph, ('placeholders',f,k,x)
            M[norm(k)]=v
    return M,RX,KEEP
def page_text(cfg, live):
    t=''
    for s in cfg.get('src',[]):
        fn=live+s
        if os.path.exists(fn): t+=open(fn,encoding='utf-8',errors='replace').read()+'\n'
    t2=html.unescape(t)
    t2=t2.replace("\\'","'").replace('\\"','"')
    return norm(re.sub(r'<[^>]+>',' ',t2))+' '+norm(re.sub(r'<[^>]+>','',t2))+' '+norm(t2)
KEYDICTS={'zd-app':('dia.',),'ov-shop':('shop.',),'ov-common':('dia.','shop.'),'xz-ztag':('ztag.',)}
def build(site, cfgf, collectf, outdir):
    C=json.load(open(cfgf)); live=C.get('live',ROOT+'/live')
    col=json.load(open(collectf)) if collectf and os.path.exists(collectf) else {}
    M,RX,KEEP=load_master(site)
    bydict={}
    for p,cfg in C['pages'].items():
        for dn in cfg['dict'].split(','):
            bydict.setdefault(dn,[]).append(p)
    os.makedirs(outdir,exist_ok=True)
    report={}
    for dn,paths in bydict.items():
        keys=set(); misses=set()
        for p in paths:
            ms=(col.get(p,{}) or {}).get('misses') or {}
            misses|=set(norm(k) for k in ms)
            txt=page_text(C['pages'][p],live)
            for k in M:
                if k in misses: keys.add(k); continue
                kk=re.sub(r'</?\d+>|<br>','',k)
                if kk and kk in txt: keys.add(k)
        for m in misses:
            if m in M: keys.add(m)
            else:
                mm=EDGE.match(m)
                if mm and mm.group(2) in M: keys.add(mm.group(2))
        d={k:M[k] for k in sorted(keys)}
        body='ZI18N.add('+json.dumps(d,ensure_ascii=False,separators=(',',':'))+');'
        if KEYS and dn in KEYDICTS: body+='ZI18N.keys('+json.dumps({k:v for k,v in KEYS.items() if k.startswith(KEYDICTS[dn])},ensure_ascii=False,separators=(',',':'))+');'
        if RX: body+='ZI18N.rx('+json.dumps(RX,ensure_ascii=False,separators=(',',':'))+');'
        open(f'{outdir}/{dn}.js','w').write(body+'\n')
        report[dn]=len(d)
    return report
if __name__=='__main__':
    site,cfgf,collectf,outdir=sys.argv[1:5]
    print(build(site,cfgf,collectf,outdir))
