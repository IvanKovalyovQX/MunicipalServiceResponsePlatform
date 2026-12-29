const L=require('./lib.cjs');const {U,pw,go,D}=L;const {CITY}=require('./res.cjs');
const items=[
 [null,'res_signin',U.res+'/sign-in',async p=>{await p.locator('main button',{hasText:/Diia|Дію/}).click();await p.locator('form button[type=submit]').click();}],
 [null,'res_register',U.res+'/register'],[null,'portal_signin',U.portal+'/sign-in'],[null,'panel_setup',U.panel+'/setup-needed'],[null,'portal_access',U.portal+'/request-access'],
 ['r2','res_list',U.res+'/my-complaints'],['r2','res_city',CITY],['r2','res_account',U.res+'/account'],
 ['r2','res_object',CITY+'/districts/c1058917-e54d-422d-86d6-9da863aa072c',async p=>{await p.locator('main input, aside input').first().fill('центральна 6');await p.keyboard.press('Enter');await p.waitForTimeout(1200);await p.locator('a[href*="object="]').first().click();await p.waitForTimeout(1500);}],
 ['exw','portal_list',U.portal+'/complaints'],['exw','portal_card',U.portal+'/complaints/99cbac3b-3614-4692-8dc3-0363611058ba'],
 ['pa','portal_pa_staff',U.portal+'/staff'],['root','portal_root',U.portal+'/'],['ctrl','portal_ctrl',U.portal+'/complaints/unrouted'],
 ['panel','panel_departments',U.panel+'/cities/11111111-1111-4111-8111-111111111111/departments'],['panel','panel_settings',U.panel+'/cities/11111111-1111-4111-8111-111111111111/settings'],['noacc','panel_noacc',U.panel+'/'],
 ['panel','panel_dialog',U.panel+'/cities/11111111-1111-4111-8111-111111111111/departments',async p=>{await p.getByRole('button',{name:/^(Delete|Видалити)$/}).first().click();await p.waitForTimeout(800);}],
];
(async()=>{const b=await pw.chromium.launch();
for(const [who,n,url,act] of items){
 const c=await b.newContext({...(who?{storageState:D+`/state_${who}.json`}:{}),viewport:{width:1280,height:800},forcedColors:'active',colorScheme:'light'});await c.addInitScript(()=>localStorage.setItem('msrp.locale','en'));const p=await c.newPage();p.setDefaultTimeout(8000);
 try{await go(p,url);if(act){await act(p);await p.waitForTimeout(700);}
  for(const s of ['light','dark']){await p.emulateMedia({forcedColors:'active',colorScheme:s});await p.screenshot({path:D+`/shots/fc_${s}_${n}.png`,fullPage:!n.includes('object')&&!n.includes('dialog')});}
  const seq=await L.walk(p,60);const bad=seq.filter(f=>!f.map&&(f.style==='none'||f.w<2)).map(f=>f.nm);console.log(n,'stops',seq.length,'no-frame',JSON.stringify(bad));
  const edges=await p.evaluate(()=>[...document.querySelectorAll('button,input,select,textarea,a[class*=_button_],[class*=_badge_],[role=tab]')].filter(e=>e.getBoundingClientRect().width>1&&!['radio','checkbox','file'].includes(e.type)).filter(e=>{const s=getComputedStyle(e);return !(parseFloat(s.borderTopWidth)>=1&&s.borderTopStyle!=='none')&&!(e.getAttribute('role')==='tab')&&!e.closest('[role=tablist]')}).map(e=>e.tagName+':'+e.innerText.slice(0,30)));
  if(edges.length)console.log(n,'no border',JSON.stringify(edges.slice(0,10)));
  console.log(n,'current',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('[aria-current],[aria-pressed=true],[aria-selected=true]')].map(e=>{const s=getComputedStyle(e);return [e.tagName,e.innerText.slice(0,20),s.fontWeight,s.textDecorationLine,s.borderBottomWidth,s.backgroundColor];}))));
 }catch(e){console.log('FAIL',n,e.message.slice(0,200));}
 await c.close();}
await b.close();})();
