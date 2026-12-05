import json, sys, asyncio
sys.path.insert(0,'/workspace/i18n-20261205')
from harness import run
cfgf=sys.argv[1]; langs=sys.argv[2].split(','); only=sys.argv[3].split(',') if len(sys.argv)>3 and sys.argv[3] else None
widths=[int(x) for x in (sys.argv[4].split(',') if len(sys.argv)>4 else ['1280'])]
shots=sys.argv[5] if len(sys.argv)>5 else None
C=json.load(open(cfgf))
pages={k:v for k,v in C['pages'].items() if not only or k in only}
keep=set()
import glob,re
DATE=re.compile(r'\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec|monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tue|wed|thu|fri|sat|sun|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre|lunes|martes|mi[eé]rcoles|jueves|viernes|s[aá]bado|domingo|janvier|f[eé]vrier|mars|avril|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[eé]cembre|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|januar|februar|m[aä]rz|juni|juli|oktober|dezember|montag|dienstag|mittwoch|donnerstag|freitag|samstag|sonntag)\b',re.I)

for f in glob.glob('/workspace/i18n-20261205/tr/*/*.json'):
    _d=json.load(open(f)); keep|=set(_d.get('__keep__',[]))
    for _k,_v in _d.items():
        if _k=='__keys__':
            for _a in _v.values(): keep|=set(x.strip() for x in _a)
        elif isinstance(_v,list) and len(_v)==4 and all(isinstance(x,str) for x in _v): keep|=set(x.strip() for x in _v)
for lang in langs:
  for w in widths:
    r=asyncio.run(run(C['site'],pages,lang,'collect',viewport=(w,800 if w<500 else 900),shots=shots,actions=C.get('actions'),inject=C.get('inject',True),prefix=C.get('prefix','/assets/i18n/')))
    for p,v in r.items():
        ms=[k for k,kind in (v['misses'] or {}).items() if kind!='f' and k not in keep and not (DATE.search(k) and len(k)<60) and not re.fullmatch(r'[\W\d_]*',k)]
        print(f"[{lang} {w}] {p} lang={v['lang']} sw={v['switch']} hscroll={v['hscroll']} miss={len(ms)} err={[e for e in v['errors']][:3]}")
        for m in ms[:int(sys.argv[6]) if len(sys.argv)>6 else 8]: print('    -',m[:140])
