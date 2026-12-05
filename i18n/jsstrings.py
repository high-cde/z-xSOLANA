import re, sys, json, html
from html.parser import HTMLParser
class T(HTMLParser):
    def __init__(s): super().__init__(); s.out=[]
    def handle_data(s,d):
        d=re.sub(r'\s+',' ',d).strip()
        if d: s.out.append(d)
    def handle_starttag(s,tag,attrs):
        for k,v in attrs:
            if k in ('placeholder','title','aria-label','alt') and v: s.out.append(v)
LIT=re.compile(r'"((?:[^"\\\n]|\\.)*)"|\'((?:[^\'\\\n]|\\.)*)\'|`((?:[^`\\]|\\.)*)`', re.S)
def unesc(s):
    try: return json.loads('"'+s.replace('"','\\"').replace("\\'","'").replace('\\`','`')+'"') if '\\' in s else s
    except Exception: return s
def cands(src):
    res=[]
    # strip comments roughly
    src=re.sub(r'/\*[\s\S]*?\*/','',src)
    src=re.sub(r'(?m)^\s*//.*$','',src)
    for m in LIT.finditer(src):
        s=m.group(1) if m.group(1) is not None else (m.group(2) if m.group(2) is not None else m.group(3))
        if s is None: continue
        parts=re.split(r'\$\{[^}]*\}', s) if m.group(3) is not None else [s]
        for p in parts:
            p=unesc(p)
            if '<' in p and '>' in p:
                t=T(); 
                try: t.feed(p)
                except Exception: pass
                segs=t.out
            else: segs=[p]
            for q in segs:
                q=re.sub(r'\s+',' ',html.unescape(q)).strip()
                if len(q)<2 or not re.search(r'[A-Za-zÀ-ÿ]{2}',q): continue
                if re.fullmatch(r'[\w.\-#:/\[\]=*>+~ ,()$@!%&|?^"\']+',q) and not re.search(r'[A-Za-zÀ-ÿ]{3,} [A-Za-zÀ-ÿ]{2,}',q):
                    # identifier-ish unless looks like words with spaces
                    if not re.search(r'[àèéìòù]',q) and not re.fullmatch(r'[A-ZÀ-Ý][a-zà-ÿ]{2,}',q): continue
                if re.match(r'^(https?:|/|#|\.|data:|M\d|rgba?\(|var\(|application/|text/)',q): continue
                if re.search(r'[{};]\s*$|^\s*[{}]|=>|function\b', q): continue
                res.append(q)
    return res
if __name__=='__main__':
    out={}
    for f in sys.argv[1:]:
        out[f]=list(dict.fromkeys(cands(open(f,encoding='utf-8',errors='replace').read())))
    print(json.dumps(out,ensure_ascii=False,indent=0))
