const L=require('./lib.cjs');const {U,pw,go,settle,D}=L;const {check,SPACING}=require('./res.cjs');
const form=(path,data)=>fetch(U.ctl+path,{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
async function link(addr){for(let i=0;i<20;i++){const s=await (await fetch(U.mail+'/api/v1/search?query='+encodeURIComponent('to:'+addr))).json();if(s.messages?.length){const m=await (await fetch(U.mail+'/api/v1/message/'+s.messages[0].ID)).json();const l=m.Text.match(/https?:\/\/\S+/);if(l)return l[0];}await new Promise(r=>setTimeout(r,2000));}throw new Error('no mail');}
async function totp(secret){await form('/code',{secret});const t=await (await fetch(U.ctl)).text();return t.match(/<p role=status>.*?<\/p>/)[0].match(/(?<!\d)\d{6}(?!\d)/g).pop();}
(async()=>{const b=await pw.chromium.launch();
const run=async(loc,w,h,email)=>{
 const c=await b.newContext({viewport:{width:w,height:h},permissions:['clipboard-read','clipboard-write']});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(10000);
 const spaced=async()=>{if(w===320)await p.addStyleTag({content:SPACING});};
 const forced=async n=>{for(const s of ['light','dark']){await p.emulateMedia({forcedColors:'active',colorScheme:s});await p.screenshot({path:D+`/shots/fc_${s}_${n}_${loc}.png`,fullPage:true});}await p.emulateMedia({forcedColors:'none',colorScheme:'light'});};
 const active=()=>p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.getAttribute('name')||document.activeElement.innerText.slice(0,50)));
 await go(p,U.portal+'/request-access');await spaced();
 await p.fill('input[name=name]','Nfr Tester');await p.fill('input[name=email]',email);
 const sel=p.locator('select');await sel.nth(0).selectOption({index:1});await sel.nth(1).selectOption({index:2});await p.waitForTimeout(800);
 await p.locator('form input[type=checkbox]').first().check();
 await check(p,`${loc} ${w} access filled`,{axeIt:w>400,walkIt:true});await forced('access');
 await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);console.log('after send focus',await active());await check(p,`${loc} ${w} access done`,{walkIt:false,axeIt:false});
 // approve
 const a=await b.newContext({storageState:D+'/state_pa.json',viewport:{width:1280,height:800}});await a.addInitScript(()=>localStorage.setItem('msrp.locale','en'));const q=await a.newPage();q.setDefaultTimeout(10000);
 await go(q,U.portal+'/requests');const card=q.getByRole('article').filter({hasText:email});await card.getByRole('button',{name:'Review'}).click();await q.waitForTimeout(500);await check(q,`${loc} ${w} pa review request`,{walkIt:false,axeIt:w>400});await card.getByRole('button',{name:'Approve'}).click();await q.getByText('Request approved').waitFor();await a.close();
 await p.goto(await link(email));await settle(p);await spaced();await p.fill('input[type=password]','Quiet-Meadow-2026');await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);console.log('password saved focus',await active());
 await check(p,`${loc} ${w} password done`,{walkIt:false,axeIt:false});
 await go(p,U.portal+'/sign-in');await p.fill('input[type=email]',email);await p.fill('input[type=password]','Quiet-Meadow-2026');await p.locator('form button[type=submit]').click();await p.waitForURL('**/2fa/setup');await settle(p);console.log('setup focus',await active());await spaced();
 await check(p,`${loc} ${w} setup`,{axeIt:w>400});await forced('setup');
 console.log('qr',JSON.stringify(await p.evaluate(()=>{const e=document.querySelector('main svg[class], main [class*=qr], main canvas, main img');if(!e)return null;const s=getComputedStyle(e);return [e.tagName,e.getAttribute('role'),e.getAttribute('aria-label')?.slice(0,40),e.getAttribute('alt'),s.forcedColorAdjust,Math.round(e.getBoundingClientRect().width)];})),'code font',await p.locator('code').evaluate(e=>getComputedStyle(e).fontSize));
 await p.emulateMedia({forcedColors:'active',colorScheme:'dark'});await p.locator('main [class*=qr]').first().screenshot({path:D+`/shots/fc_dark_qr_${loc}.png`}).catch(e=>console.log('qr shot',e.message.slice(0,100)));await p.emulateMedia({forcedColors:'none'});
 await p.locator('form button[type=submit]').click();await p.waitForTimeout(600);console.log('empty code focus',await active());
 const secret=await p.locator('code').innerText();await p.fill('form input',await totp(secret));await p.locator('form button[type=submit]').click();await p.waitForTimeout(2000);await settle(p);console.log('codes focus',await active(),p.url().replace(U.portal,''));await spaced();
 await check(p,`${loc} ${w} codes`,{axeIt:w>400});await forced('codes');
 await p.locator('form button[type=submit]').click();await p.waitForTimeout(600);console.log('codes err focus',await active(),JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('[aria-invalid]')].map(e=>(e.getAttribute('aria-describedby')||'').split(' ').map(i=>document.getElementById(i)?.innerText)))));await check(p,`${loc} ${w} codes ERR`,{walkIt:false,axeIt:false});await forced('codes_err');
 await c.close();};
await run('en',1280,800,'nfr-a@example.test');
await run('uk',320,640,'nfr-b@example.test');
await b.close();})();
