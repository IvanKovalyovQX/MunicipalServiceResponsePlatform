const L=require('./lib.cjs');const {U,pw,go,D}=L;const {CITY}=require('./res.cjs');
const obj=async p=>{await p.locator('main input, aside input').first().fill('центральна 6');await p.keyboard.press('Enter');await p.waitForTimeout(1200);await p.locator('a[href*="object="]').first().click();await p.waitForTimeout(1500);};
const items=[
 [null,'res_signin',U.res+'/sign-in',async p=>{await p.locator('form button[type=submit]').click();}],
 [null,'portal_access',U.portal+'/request-access'],[null,'panel_setup',U.panel+'/setup-needed'],
 ['r2','res_list',U.res+'/my-complaints'],['r2','res_object',CITY+'/districts/c1058917-e54d-422d-86d6-9da863aa072c',obj],
 ['exw','portal_list',U.portal+'/complaints'],['exw','portal_rejected',U.portal+'/complaints?status=REJECTED'],['pa','portal_pa_staff',U.portal+'/staff'],
 ['panel','panel_departments',U.panel+'/cities/11111111-1111-4111-8111-111111111111/departments'],
 ['panel','panel_dialog',U.panel+'/cities/11111111-1111-4111-8111-111111111111/departments',async p=>{await p.locator('main button',{hasText:'Delete'}).first().click();await p.waitForTimeout(800);}],
 ['panel','panel_cats',U.panel+'/cities/11111111-1111-4111-8111-111111111111'],
];
(async()=>{const b=await pw.chromium.launch();
for(const s of ['dark','light'])for(const [who,n,url,act] of items){
 const c=await b.newContext({...(who?{storageState:D+`/state_${who}.json`}:{}),viewport:{width:1280,height:800},forcedColors:'active',colorScheme:s});await c.addInitScript(()=>localStorage.setItem('msrp.locale','en'));const p=await c.newPage();p.setDefaultTimeout(8000);
 try{await go(p,url);if(act){await act(p);await p.waitForTimeout(700);}
  await p.screenshot({path:D+`/shots/fc2_${s}_${n}.png`});
  if(s==='dark'){const t=await p.evaluate(()=>[...document.querySelectorAll('[role=tab],nav a')].map(e=>{const c=getComputedStyle(e);return [e.innerText,c.fontWeight,c.borderBottomWidth,c.borderBottomColor,e.getAttribute('aria-selected')||e.getAttribute('aria-current')]}));if(t.length)console.log(n,JSON.stringify(t));}
  // focus picture: third Tab stop
  if(!n.includes('dialog')){await p.evaluate(()=>{document.activeElement?.blur();document.body.tabIndex=-1;document.body.focus();});await p.keyboard.press('Tab');await p.keyboard.press('Tab');await p.screenshot({path:D+`/shots/fc2_${s}_${n}_focus.png`,clip:{x:0,y:0,width:1280,height:200}});}
 }catch(e){console.log('FAIL',n,e.message.slice(0,200));}
 await c.close();}
await b.close();})();
