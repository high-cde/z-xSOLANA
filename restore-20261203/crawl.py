import re,sys,urllib.request,urllib.parse,ssl,json,concurrent.futures as cf
start=sys.argv[1:]; hosts={urllib.parse.urlparse(u).netloc for u in start}
seen={}; parents={}; q=list(start)
class NR(urllib.request.HTTPRedirectHandler):
    def redirect_request(self,*a,**k): return None
op=urllib.request.build_opener(NR)
def get(u):
    try:
        r=op.open(urllib.request.Request(u,headers={'User-Agent':'Mozilla/5.0 crawl'}),timeout=20)
        return r.status,r.headers.get('Content-Type',''),r.read(2_000_000),None
    except urllib.error.HTTPError as e: return e.code,e.headers.get('Content-Type',''),b'',e.headers.get('Location')
    except Exception as e: return 0,'',b'',str(e)
while q:
    batch=[u for u in dict.fromkeys(q) if u not in seen]; q=[]
    with cf.ThreadPoolExecutor(12) as ex:
        for u,(st,ct,body,loc) in zip(batch,ex.map(get,batch)):
            seen[u]=(st,ct,loc)
            if loc and st in (301,302,307,308):
                nu=urllib.parse.urljoin(u,loc).split('#')[0]
                if urllib.parse.urlparse(nu).netloc in hosts and nu not in seen: q.append(nu); parents.setdefault(nu,u)
            if st==200 and 'html' in ct and urllib.parse.urlparse(u).netloc in hosts:
                for m in re.findall(rb'(?:href|src)\s*=\s*["\']([^"\'#]+)',body):
                    l=m.decode('utf8','ignore').strip()
                    if l.startswith(('mailto:','tel:','javascript:','data:','sms:')) or '${' in l or '{{' in l: continue
                    nu=urllib.parse.urljoin(u,l).split('#')[0]
                    p=urllib.parse.urlparse(nu)
                    if p.scheme not in('http','https'): continue
                    if p.netloc in hosts or (len(sys.argv)>0 and p.netloc.endswith(('x-zdos.it','ourvelvet.online'))):
                        if nu not in seen: q.append(nu); parents.setdefault(nu,u)
bad=[(u,v,parents.get(u)) for u,v in seen.items() if v[0] not in (200,301,302,308)]
print("TOTAL",len(seen),"BAD",len(bad))
for u,v,p in sorted(bad): print(v[0],u,"<-",p)
json.dump({u:list(v) for u,v in seen.items()},open('crawl-'+'-'.join(hosts)+'.json','w'),indent=0)
