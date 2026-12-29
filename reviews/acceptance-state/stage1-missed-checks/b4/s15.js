const r1=S.r1,r2=S.r2,ex=S.ex; const out={};
const g=async(p,u,n)=>{ await p.goto(u); await p.waitForTimeout(1800); await p.screenshot({path:S.d+n+'.png',fullPage:true}); return S.txt(p); };
out.r1c1=await g(r1,'http://localhost:8373/my-complaints/'+S.C1.id,'ac05-r1-c1');
out.r2c1=await g(r2,'http://localhost:8373/complaints/'+S.C1.id,'ac05-r2-c1');
out.exc1=(await g(ex,'http://localhost:8374/complaints/'+S.C1.id,'ac05-ex-c1')).split('Опис |')[1];
out.r1c2=await g(r1,'http://localhost:8373/my-complaints/'+S.C2.id,'ac05-r1-c2');
const C3=await S.mk('b4 C3: нова форма'); S.C3=C3; await S.open(C3.id,ex); out.newForm=await ex.locator('main select option').allInnerTexts();
return out;
