import re,urllib.request,urllib.parse,collections
seeds=["https://x-zdos.it/","https://ourvelvet.online/","https://zdesk.x-zdos.it/","https://x-zdos.it/legale/","https://x-zdos.it/app/","https://mind.x-zdos.it/","https://swap.x-zdos.it/","https://ourvelvet.online/mint-lsd/metadata.json","https://ourvelvet.online/aria/"]
hosts={urllib.parse.urlparse(s).netloc for s in seeds}
seen=set();q=collections.deque(seeds);hits=[];n=0
while q and n<260:
  u=q.popleft()
  if u in seen: continue
  seen.add(u)
  try:
    r=urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":"zdos-crawl"}),timeout=15)
    ct=r.headers.get("content-type",""); b=r.read(3_000_000).decode("utf-8","ignore")
  except Exception: continue
  n+=1
  for m in re.finditer("discord|velvethub",b,re.I):
    hits.append((u,m.group(0).lower(),b[max(0,m.start()-50):m.end()+30].replace("\n"," ")))
  if "html" in ct:
    for h in re.findall(r'(?:href|src)=["\']([^"\'#]+)',b):
      v=urllib.parse.urljoin(u,h); p=urllib.parse.urlparse(v)
      if p.netloc in hosts and p.scheme=="https" and not re.search(r"\.(png|jpe?g|webp|gif|svg|ico|mp4|mp3|woff2?|pdf|zip|apk)$",p.path,re.I) and "/launcher/znote" not in p.path:
        q.append(v.split("?")[0])
print("pagine:",n)
for h in hits: print(h[0],"|",h[1],"|",h[2][:140])
