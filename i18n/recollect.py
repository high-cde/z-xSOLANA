import json,sys,asyncio
sys.path.insert(0,'/workspace/i18n-20261205')
from harness import run
C=json.load(open('pages-ov.json')); only=sys.argv[1].split(',')
pages={k:v for k,v in C['pages'].items() if k in only}
col=json.load(open('collect-ov.json'))
for w in (360,1280):
    r=asyncio.run(run(C['site'],pages,sys.argv[2] if len(sys.argv)>2 else 'es-ES','collect',viewport=(w,800 if w<500 else 900),shots=None,actions=C.get('actions'),inject=True,prefix='/assets/i18n/'))
    for p,v in r.items():
        e=col.setdefault(p,{'errors':[],'misses':{}})
        n=0
        for k,kind in (v['misses'] or {}).items():
            if k not in e['misses']: e['misses'][k]=kind; n+=1
        print(w,p,'new',n)
json.dump(col,open('collect-ov.json','w'),ensure_ascii=False)
