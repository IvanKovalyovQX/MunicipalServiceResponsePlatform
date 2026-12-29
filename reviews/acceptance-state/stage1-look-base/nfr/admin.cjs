const L=require('./lib.cjs');const {U,pw,go,D}=L;const {check,SPACING}=require('./res.cjs');
const CITY=U.panel+'/cities/11111111-1111-4111-8111-111111111111';
(async()=>{const b=await pw.chromium.launch();
for(const [loc,w,h] of [['en',1280,800],['uk',320,640]]){
 const c=await b.newContext({storageState:D+'/state_panel.json',viewport:{width:w,height:h}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);
 const active=()=>p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.getAttribute('name')||document.activeElement.innerText.slice(0,50)));
 await go(p,CITY+'/departments');if(w===320)await p.addStyleTag({content:SPACING});
 console.log(loc,'buttons',JSON.stringify(await p.locator('main button, main a').allInnerTexts()));
 const add=p.locator('main button').first();await add.focus();await p.keyboard.press('Enter');await p.waitForTimeout(800);console.log('after add focus',await active());
 await check(p,`${loc} ${w} admin add form`);
 await p.locator('form button[type=submit]').first().click();await p.waitForTimeout(700);console.log('ERR focus',await active());
 await check(p,`${loc} ${w} admin add form ERR`,{walkIt:false,axeIt:false});
 await go(p,CITY+'/departments');if(w===320)await p.addStyleTag({content:SPACING});
 const del=p.getByRole('button',{name:/Delete|Видалити/}).first();await del.focus();await p.keyboard.press('Enter');await p.waitForSelector('dialog[open]');await p.waitForTimeout(800);console.log('dialog focus',await active(),await p.locator('dialog[open]').getAttribute('aria-labelledby'));
 await check(p,`${loc} ${w} admin delete dialog`);
 await p.keyboard.press('Escape');await p.waitForTimeout(600);console.log('after Esc focus',await active(),await p.locator('dialog[open]').count());
 // header nav focus
 const nav=[];for(const s of [`a[href$="/routes"]`,'header a[href="/help"]','header a[href="/"]']){try{await p.locator(s).first().click();await p.waitForTimeout(1200);nav.push([s,await active()]);}catch(e){nav.push([s,'fail'])}}console.log('NAV',JSON.stringify(nav));
 await c.close();}
await b.close();})();
