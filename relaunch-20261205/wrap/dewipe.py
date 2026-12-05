import re,json,os,sys
X="https://x.com/ZDOS_Core"
DURL=r"https://discord\.(?:gg|com/invite)/[A-Za-z0-9]+"
changed=[]
for root,_,fs in os.walk("."):
  for f in fs:
    p=os.path.join(root,f); t=open(p,encoding="utf-8").read(); o=t
    if p.endswith("metadata.json"):
      d=json.loads(t); d.get("extensions",{}).pop("discord",None); t=json.dumps(d,indent=2,ensure_ascii=False)+"\n"
    elif p.endswith("fonti.json"):
      d=json.loads(t); [d.pop(k) for k in list(d) if "discord" in k]; t=json.dumps(d,indent=1,ensure_ascii=False)+"\n"
    else:
      L=t.split("\n")
      for i,l in enumerate(L):
        if not re.search(DURL,l): continue
        near="\n".join(L[max(0,i-3):i+4])
        hasx="x.com/ZDOS_Core" in near
        # whole-line item (drawer/menu/tile/nav entry)
        s=l.strip()
        if hasx and (s.startswith("<a") and s.endswith("</a>") and s.count("<a")==1 or s.startswith("{ href:")):
          L[i]=None; continue
        def anc(m):
          a=m.group(0)
          if "x.com/ZDOS_Core" in l: return ""
          a=re.sub(DURL,X,a)
          inner=re.sub(r"(?i)(server |sala |ruolo su |supporto su |🎮 )?discord( ufficiale| velvet city| velvet c\w*| velvet| zdos)?","X @ZDOS_Core",a)
          return inner
        l=re.sub(r"<a\b[^>]*"+DURL+r"[^>]*>.*?</a>",anc,l)
        l=re.sub(r"(\s*·\s*){2,}"," · ",l)
        l=re.sub(DURL,X,l)
        l=re.sub(r"💬 Discord ufficiale|Discord Velvet & ZDOS|Discord Velvet","𝕏 @ZDOS_Core" if "💬" in l else "X @ZDOS_Core",l)
        L[i]=l
      t="\n".join(x for x in L if x is not None)
    if t!=o: open(p,"w",encoding="utf-8").write(t); changed.append(p)
print("\n".join(changed))
