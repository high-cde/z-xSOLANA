import json,sys
def write(path,R,rx=None,keep=None):
    d={}
    for r in R:
        assert len(r)==5,(r[0][:60],len(r))
        d[r[0]]=list(r[1:])
    if rx: d['__rx__']=rx
    if keep: d['__keep__']=keep
    json.dump(d,open(path,'w'),ensure_ascii=False,indent=0)
    print(path,len(R))
