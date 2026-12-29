S.signres=async(k,email)=>{ const p=await S.page(k); await p.goto('http://localhost:8373/sign-in'); await p.waitForTimeout(800); await S.signin(p,email,'Sunny-Harbor-2026'); return p; };
const r1=await S.signres('r1','r1@example.test'), r2=await S.signres('r2','r2@example.test');
await r1.goto('http://localhost:8373/my-complaints/'+S.C.id); await r1.waitForTimeout(1500); await r2.goto('http://localhost:8373/complaints/'+S.C.id); await r2.waitForTimeout(1500);
await r1.screenshot({path:S.d+'ac03-r1.png',fullPage:true}); await r2.screenshot({path:S.d+'ac03-r2.png',fullPage:true});
return [await S.txt(r1), await S.txt(r2)];
