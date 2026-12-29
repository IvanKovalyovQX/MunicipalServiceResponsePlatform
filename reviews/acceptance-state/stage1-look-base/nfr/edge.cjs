const L=require('./lib.cjs');const {U,pw,go,D}=L;
(async()=>{const b=await pw.chromium.launch();
for(const [n,w,h,u] of [['res_signin',360,480,U.res+'/sign-in'],['request_access',1280,640,U.portal+'/request-access']]){
 const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(()=>localStorage.setItem('msrp.locale','en'));const p=await c.newPage();await go(p,u);
 for(let i=0;i<40;i++){await p.keyboard.press('Tab');await p.waitForTimeout(80);const f=await p.evaluate(()=>{const e=document.activeElement,r=e.getBoundingClientRect();return {t:e.innerText||e.name,top:Math.round(r.top-5),bottom:Math.round(r.bottom+5),h:innerHeight};});if(f.bottom>f.h){console.log(n,w+'x'+h,JSON.stringify(f));await p.screenshot({path:D+`/shots/edge_${n}.png`});break;}}
 await c.close();}
await b.close();})();
