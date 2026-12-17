import re,sys,json
def parse(path):
    s=open(path).read()
    s=re.sub(r'(?m)(?<!\\)%.*$','',s)
    out=[]
    for m in re.finditer(r'\\addplot(\+?)\s*(\[(?:[^\[\]]|\[[^\]]*\])*\])?\s*(coordinates|table)\s*(\[[^\]]*\])?\s*\{', s):
        i=m.end(); d=1; j=i
        while d: 
            if s[j]=='{': d+=1
            elif s[j]=='}': d-=1
            j+=1
        body=s[i:j-1]
        tail=s[j:j+200]
        leg=re.match(r'\s*(?:\\closedcycle;)?\s*;?\s*\\addlegendentry\{([^}]*)\}', tail)
        opts=(m.group(2) or '')
        if m.group(3)=='coordinates':
            pts=re.findall(r'\(([^()]*)\)', body)
            pts=[[x.strip() for x in p.split(',')] for p in pts]
        else:
            pts=body.strip()
        out.append(dict(opts=opts[:200], kind=m.group(3), topts=m.group(4), legend=leg.group(1) if leg else None, n=len(pts), pts=pts))
    return out
if __name__=='__main__':
    for p in sys.argv[1:]:
        print('=====',p)
        for a in parse(p):
            print(' ', a['legend'], '|', a['opts'][:140], '|', a['kind'], a['topts'], 'n=',a['n'], str(a['pts'])[:160])
