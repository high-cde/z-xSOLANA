import json, collections
import b1,b2,b3,b4,b5
T = [
 ("finanza","Finanza personale","💶",b1.FIN,False),
 ("cripto","Cripto e blockchain","🪙",b1.CRI,False),
 ("solana","Solana","◎",b1.SOL,False),
 ("tecnologia","Tecnologia","📱",b2.TEC,False),
 ("informatica","Informatica","💻",b2.INF,False),
 ("storia","Storia","🏛️",b2.STO,False),
 ("geografia","Geografia","🌍",b2.GEO,False),
 ("scienza","Scienza","🔬",b3.SCI,False),
 ("musica","Musica","🎵",b3.MUS,False),
 ("cinema","Cinema","🎬",b4.CIN,False),
 ("sport","Sport","⚽",b4.SPO,False),
 ("viaggi","Viaggi","✈️",b4.VIA,False),
 ("cultura","Cultura generale","📚",b5.CUL,False),
 ("consenso","Consenso e cultura del piacere","🌹",b5.CON,True),
]
out=[]; bad=0
for tid,nome,ic,qs,ad in T:
    seen=set(); L=[]
    for t in qs:
        q,opts=t[0],list(t[1:])
        if not (3<=len(opts)<=4) or len(set(opts))!=len(opts) or q in seen: print("BAD",tid,q); bad+=1; continue
        seen.add(q); L.append([q,opts])
    out.append({"id":tid,"nome":nome,"icona":ic,"adulti":ad,"q":L})
    print(tid,len(L))
json.dump({"versione":1,"temi":out},open("quiz-bank.json","w",encoding="utf8"),ensure_ascii=False,separators=(",",":"))
print("bad",bad,"tot",sum(len(t["q"]) for t in out))
