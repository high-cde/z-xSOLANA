import json,re,sys,os
L=json.load(open('/tmp/ov-inject.json'))
for e in L:
    f=e['file']; s=open(f,encoding='utf-8').read()
    if 'assets/i18n/zi18n.js' in s: print('skip',f); continue
    n=re.sub(r'(<head[^>]*>)',lambda m:m.group(1)+'\n'+e['tag'],s,count=1)
    if n==s: print('NOHEAD',f); continue
    tmp=f+'.i18n.tmp'; open(tmp,'w',encoding='utf-8').write(n)
    st=os.stat(f); os.chmod(tmp,st.st_mode); os.chown(tmp,st.st_uid,st.st_gid); os.replace(tmp,f); print('ok',f)
