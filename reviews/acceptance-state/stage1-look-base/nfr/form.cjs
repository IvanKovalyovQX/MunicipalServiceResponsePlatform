const L=require('./lib.cjs');const {U,pw,go,D}=L;const {check,SPACING,CITY}=require('./res.cjs');
(async()=>{const b=await pw.chromium.launch();
for(const [loc,w,h] of [['en',1280,800],['uk',1280,800],['uk',320,640]]){
 const c=await b.newContext({storageState:D+'/state_r2.json',viewport:{width:w,height:h}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);
 const active=()=>p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.getAttribute('name')||document.activeElement.innerText.slice(0,50)));
 await go(p,CITY);await p.locator('main input, aside input').first().fill('центральна 6');await p.keyboard.press('Enter');await p.waitForTimeout(1500);
 await p.locator('a[href*="object="]').first().focus();await p.keyboard.press('Enter');await p.waitForSelector('dialog[open]');await p.waitForTimeout(1500);
 console.log(loc,w,'open focus',await active());
 await p.locator('dialog[open]').getByRole('link',{name:/^(Submit a complaint|Подати звернення)$/}).focus();await p.keyboard.press('Enter');await p.waitForTimeout(1500);
 console.log('form focus',await active(),p.url().slice(-40));
 if(w===320)await p.addStyleTag({content:SPACING});
 await check(p,`${loc} ${w} res form`);
 const sub=p.locator('dialog[open] form button[type=submit]').last();if(await sub.count()){await sub.click();await p.waitForTimeout(800);console.log('after submit focus',await active());
  console.log(JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('[aria-invalid],[data-invalid]')].map(e=>[e.tagName,e.name,e.getAttribute('aria-invalid'),(e.getAttribute('aria-describedby')||'').split(' ').map(i=>document.getElementById(i)?.innerText).join('|')]))));
  await check(p,`${loc} ${w} res form ERR`,{walkIt:false,axeIt:false});}
 else console.log('no submit; dialog text',(await p.locator('dialog[open]').innerText()).slice(0,300));
 await c.close();}
await b.close();})();
