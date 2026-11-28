import requests, json, sys
B=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:4221/api/radar18'
H={'Host':'ourvelvet.online','Origin':'https://ourvelvet.online','X-Real-IP':'9.9.9.9'}
def S(w=None, age=True):
    import random
    s=requests.Session(); s.headers.update(H); s.headers['X-Real-IP']='10.%d.%d.%d'%(random.randint(1,250),random.randint(1,250),random.randint(1,250))
    if age: s.cookies.set('ovr_age','1')
    if w: s.cookies.set('zdos_firma',w)
    return s
def P(s,path,d=None,m='POST'):
    r=s.request(m,B+path,json=d) if m=='POST' else s.get(B+path)
    try: j=r.json()
    except: j={'raw':r.text[:100]}
    return r.status_code,j
anon=S(age=False)
print('no age', P(anon,'/radar',m='GET')[0])
print('age bad', P(anon,'/age',{'adult':True})[0])
print('age ok', P(anon,'/age',{'adult':True,'consenso':True}))
A=S('walletAAAA111'); Bs=S('walletBBBB222')
prof=lambda h,role,area,bio='Mi piace il jazz.': {'handle':h,'ruolo':role,'area':area,'interessi':['Viaggi','Cinema'],'limiti':['Solo giochi leggeri'],'bio':bio,'seed':'abc123','maggiorenne':True,'consenso':True}
print('create A', P(A,'/profilo',prof('zz_test_a','Mistress','milano'))[1].get('ok'))
for bad in ['scrivimi su telegram','chiama 3331234567','150 euro a incontro','ho 16 anni','mail a@b.com','sito www.x.it','sono escort','prezzo 50 €','ho 30 e piaccio']:
    c,j=P(A,'/profilo',prof('zz_test_a','Mistress','milano',bad)); print(' bio',repr(bad),c,j.get('errore'))
print('handle demo_', P(Bs,'/profilo',prof('demo_x','Master','roma'))[1].get('errore'))
print('create B', P(Bs,'/profilo',prof('zz_test_b','Master','roma'))[1].get('ok'))
print('dup handle', P(S('walletCCCC'),'/profilo',prof('zz_test_a','Master','roma'))[1].get('errore'))
c,j=P(A,'/radar',m='GET'); print('radar A', c, [(p['handle'],p['km'],p['demo']) for p in j['profili']][:6], len(j['profili']))
print('radar role', [p['handle'] for p in P(A,'/radar?ruolo=Master',m='GET')[1]['profili']])
print('swipe demo', P(A,'/swipe',{'a':'demo_velluto','azione':'like'})[1])
print('like B', P(A,'/swipe',{'a':'zz_test_b','azione':'like'})[1])
print('chat before match', P(A,'/chat/richiedi',{'a':'zz_test_b'}))
print('B likes A', P(Bs,'/swipe',{'a':'zz_test_a','azione':'like'})[1])
print('matches A', P(A,'/match',m='GET')[1]['match'][0]['stato'])
print('msg before open', P(A,'/chat/invia',{'a':'zz_test_b','testo':'ciao'})[0])
print('A requests', P(A,'/chat/richiedi',{'a':'zz_test_b'}))
print('A accepts own?', P(A,'/chat/rispondi',{'a':'zz_test_b','accetta':True})[0])
print('B accepts', P(Bs,'/chat/rispondi',{'a':'zz_test_a','accetta':True}))
print('send', P(A,'/chat/invia',{'a':'zz_test_b','testo':'Ciao! Aperitivo virtuale?'}))
print('send bad', P(A,'/chat/invia',{'a':'zz_test_b','testo':'scrivimi su whatsapp 3331234567'}))
print('read B', P(Bs,'/chat?a=zz_test_a',m='GET')[1])
print('report A->B', P(A,'/segnala',{'a':'zz_test_b','motivo':'altro'}))
print('chat after report', P(Bs,'/chat?a=zz_test_a',m='GET')[0])
print('radar A excludes B', 'zz_test_b' not in [p['handle'] for p in P(A,'/radar',m='GET')[1]['profili']])
print('rename', P(A,'/profilo',prof('zz_test_x','Mistress','milano'))[1])
print('guest radar', P(S(),'/radar?area=torino',m='GET')[1]['profili'][0])
print('wrong origin', requests.post(B+'/profilo',json={},headers={**H,'Origin':'https://evil.example'},cookies={'ovr_age':'1'}).status_code)
print('wrong host', requests.get(B+'/radar',headers={'Host':'x-zdos.it','X-Real-IP':'9.9.9.9'},cookies={'ovr_age':'1'}).status_code)
print('delete A', P(A,'/profilo/elimina',{})[1]); print('delete B', P(Bs,'/profilo/elimina',{})[1])
