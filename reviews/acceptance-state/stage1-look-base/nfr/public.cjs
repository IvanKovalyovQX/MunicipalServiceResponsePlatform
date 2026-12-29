const L=require('./lib.cjs');const {U,pw,check,go,ctx}=L;
(async()=>{const b=await pw.chromium.launch();
for(const loc of ['uk','en']){const p=await ctx(b,{locale:loc});
 const pages=[['res','/sign-in'],['res','/register'],['res','/check-email'],['res','/confirm-email'],['res','/confirm-email#t=bad'],['res','/forgot-password'],['res','/reset-password'],['res','/reset-password#t=bad'],['res','/account'],['res','/nope'],
 ['portal','/sign-in'],['portal','/forgot-password'],['portal','/set-password'],['portal','/set-password#t=bad'],['portal','/request-access'],['portal','/2fa'],['portal','/2fa/setup'],['portal','/recovery-codes'],
 ['panel','/sign-in'],['panel','/2fa'],['panel','/setup-needed']];
 for(const [a,path] of pages){await p.goto('about:blank');await go(p,U[a]+path);console.log('URL',p.url());await check(p,`${loc} ${a} ${path}`);
  // empty submit errors
  const sub=p.locator('main form button[type=submit]');
  if(await sub.count()){await sub.first().click();await p.waitForTimeout(900);
   const inv=await p.evaluate(()=>({focus:document.activeElement.tagName+' '+(document.activeElement.name||document.activeElement.innerText?.slice(0,60)),invalid:[...document.querySelectorAll('[aria-invalid]')].map(e=>[e.name,(e.getAttribute('aria-describedby')||'').split(' ').map(i=>document.getElementById(i)?.innerText).join('|'),getComputedStyle(e).borderTopWidth,getComputedStyle(e).borderTopColor,getComputedStyle(e).boxShadow]),alerts:[...document.querySelectorAll('[role=alert]')].map(e=>e.innerText)}));
   console.log('  ERR',JSON.stringify(inv));await check(p,`${loc} ${a} ${path} ERR`,{walkIt:false});}
 }
 await p.context().close();}
await b.close();})();
