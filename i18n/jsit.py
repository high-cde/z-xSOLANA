import json,re,sys,subprocess
sys.path.insert(0,'/workspace/i18n-20261205')
from jsstrings import cands
IT=re.compile(r"\b(il|lo|la|le|gli|di|del|della|dei|delle|che|non|per|con|una|un|nel|nella|sono|è|da|in|al|alla|più|solo|tuo|tua|tuoi|nessun\w*|ancora|errore|scegli|scrivi|salva\w*|apri|chiudi|annulla|prova\w*|conferma\w*|file|carica\w*|puoi|devi|hai|ho|vuoi|questo|questa|mese|giorno|giorni|oggi|ciclo|dati)\b|[àèéìòù]",re.I)
def run(files):
    out=[]
    for f in files:
        try: s=open(f,encoding='utf-8',errors='replace').read()
        except Exception: continue
        for q in cands(s):
            if IT.search(q) and q not in out: out.append(q)
    return out
if __name__=='__main__':
    dict_=sys.argv[1]; files=sys.argv[2:]
    cur=set(open(f'work/{dict_}.txt').read().split('\n')) if __import__('os').path.exists(f'work/{dict_}.txt') else set()
    new=[q for q in run(files) if q not in cur]
    open(f'work/{dict_}.js.txt','w').write('\n'.join(new))
    print(dict_,len(new),sum(len(x) for x in new))
