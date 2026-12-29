import json,re,sys,html,urllib.request,urllib.parse,http.cookiejar,uuid,os
CTL='http://localhost:8590'
RES='http://localhost:8573'
def page():
    return urllib.request.urlopen(CTL,timeout=30).read().decode()
def ctl(action,**f):
    r=urllib.request.urlopen(CTL+'/'+action,urllib.parse.urlencode(f).encode(),timeout=60).read().decode()
    m=re.search(r'<p role=status>(.*?)</p>',r,re.S)
    return html.unescape(m.group(1)) if m else r[:500]
def call(who,method,path,body=None):
    s=ctl('call',who=who,method=method,path=path,body=json.dumps(body,ensure_ascii=False) if body is not None else '',noCsrf='')
    m=re.search(r'→ (\d+)\s*(.*)',s,re.S)
    if not m: return (0,s)
    t=m.group(2).strip()
    try: t=json.loads(t)
    except Exception: pass
    return (int(m.group(1)),t)
class Res:
    def __init__(s,who):
        s.o=urllib.request.build_opener(); s.ck={}
        st,b=s.req('POST','/auth/login',{'email':who+'@example.test','password':'Sunny-Harbor-2026'})
        assert st<300,(st,b)
    def req(s,m,p,body=None,h={}):
        hd={'content-type':'application/json','x-msrp-csrf':'1','origin':RES}; hd.update(h)
        if s.ck: hd['cookie']='; '.join(k+'='+v for k,v in s.ck.items())
        r=urllib.request.Request(RES+'/api/v1'+p,json.dumps(body).encode() if body is not None else None,hd,method=m)
        try:
            x=s.o.open(r,timeout=30); t=x.read().decode()
            for c in x.headers.get_all('set-cookie') or []:
                k,v=c.split(';')[0].split('=',1); s.ck[k]=v
            return x.status,(json.loads(t) if t else None)
        except urllib.error.HTTPError as e: return e.code,e.read().decode()
def jpg():
    p=os.path.join(os.path.dirname(os.path.abspath(__file__)),'b-photo.jpg')
    return open(p,'rb').read()
def upload(ticket,data):
    bnd=uuid.uuid4().hex; out=b''
    for k,v in ticket['upload']['fields'].items():
        out+=f'--{bnd}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode()
    out+=f'--{bnd}\r\nContent-Disposition: form-data; name="file"; filename="p.jpg"\r\nContent-Type: image/jpeg\r\n\r\n'.encode()+data+f'\r\n--{bnd}--\r\n'.encode()
    urllib.request.urlopen(urllib.request.Request(ticket['upload']['url'],out,{'content-type':'multipart/form-data; boundary='+bnd}),timeout=30).read()
import time
C='11111111-1111-4111-8111-111111111111'
WEST='9decfc35-4a7f-4556-8c93-96a9fe0d91b6'; EAST='a70ef44d-81e0-4a84-a612-80599ded1a44'
OBJ={'W':'f4c16e96-8ebe-4041-8838-b4eb86355d1f','E':'c89365ef-e426-43c8-8d34-2fc749b146c7'}
RS='d7afaf2c-cb68-55aa-a86d-0db0519d9fcf'
def complain(who,text,side='W',cat=RS):
    r=Res(who); d=jpg()
    st,t=r.req('POST','/media/uploads',{'kind':'PHOTO','size':len(d),'cityId':C}); assert st==201,(st,t)
    upload(t,d); r.req('POST','/media/%s/complete'%t['id'])
    for i in range(20):
        st,b=r.req('POST','/complaints',{'objectId':OBJ[side],'categoryId':cat,'description':text,'mediaIds':[t['id']]},{'idempotency-key':str(uuid.uuid4())})
        if st<300: return b
        time.sleep(1)
    raise Exception((st,b))
def get(cid,who='pa-a'):
    return call(who,'GET','/staff/complaints/'+cid)[1]
def evidence(who):
    d=jpg()
    st,t=call(who,'POST','/staff/media/uploads',{'kind':'PHOTO','size':len(d)}); assert st==201,(st,t)
    upload(t,d); call(who,'POST','/staff/media/%s/complete'%t['id']); time.sleep(3); return t['id']
def act(who,cid,verb,**body):
    v=get(cid,who).get('version')
    return call(who,'POST','/staff/complaints/%s/%s'%(cid,verb),dict(version=v,**body))
