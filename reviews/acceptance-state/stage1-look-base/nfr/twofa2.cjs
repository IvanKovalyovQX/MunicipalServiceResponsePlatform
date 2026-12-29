const L=require('./lib.cjs');const {U,pw,go,settle,D}=L;
const form=(path,data)=>fetch(U.ctl+path,{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(data)});
async function link(addr){for(let i=0;i<20;i++){const s=await (await fetch(U.mail+'/api/v1/search?query='+encodeURIComponent('to:'+addr))).json();if(s.messages?.length){const m=await (await fetch(U.mail+'/api/v1/message/'+s.messages[0].ID)).json();const l=m.Text.match(/https?:\/\/\S+/);if(l)return l[0];}await new Promise(r=>setTimeout(r,2000));}throw new Error('no mail');}
async function totp(secret){await form('/code',{secret});const t=await (await fetch(U.ctl)).text();return t.match(/<p role=status>.*?<\/p>/)[0].match(/(?<!\d)\d{6}(?!\d)/g).pop();}
(async()=>{const b=await pw.chromium.launch();
for(const [s,email] of [['dark','nfr-c@example.test'],['light','nfr-d@example.test']]){
 const c=await b.newContext({viewport:{width:1280,height:800},forcedColors:'active',colorScheme:s});const p=await c.newPage();p.setDefaultTimeout(10000);
 const shot=n=>p.screenshot({path:D+`/shots/fc2_${s}_${n}.png`,fullPage:true});
 await go(p,U.portal+'/request-access');await p.fill('input[name=name]','Nfr Tester');await p.fill('input[name=email]',email);
 await p.locator('select').nth(0).selectOption({index:1});await p.locator('select').nth(1).selectOption({index:2});await p.waitForTimeout(800);await p.locator('form input[type=checkbox]').first().check();await shot('access');
 await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);
 const a=await b.newContext({storageState:D+'/state_pa.json'});const q=await a.newPage();q.setDefaultTimeout(10000);await q.addInitScript(()=>localStorage.setItem('msrp.locale','en'));
 await go(q,U.portal+'/requests');const card=q.getByRole('article').filter({hasText:email});await card.getByRole('button',{name:'Review'}).click();await card.getByRole('button',{name:'Approve'}).click();await q.getByText('Request approved').waitFor();await a.close();
 await p.goto(await link(email));await settle(p);await shot('newpassword');await p.fill('input[type=password]','Quiet-Meadow-2026');await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);
 await go(p,U.portal+'/sign-in');await p.fill('input[type=email]',email);await p.fill('input[type=password]','Quiet-Meadow-2026');await p.locator('form button[type=submit]').click();await p.waitForURL('**/2fa/setup');await settle(p);await shot('setup');
 await p.fill('form input',await totp(await p.locator('code').innerText()));await p.locator('form button[type=submit]').click();await p.waitForTimeout(2000);await settle(p);
 await p.locator('form button[type=submit]').click();await p.waitForTimeout(600);await shot('codes_err');
 console.log(s,'ok',p.url().replace(U.portal,''));await c.close();}
await b.close();})();
