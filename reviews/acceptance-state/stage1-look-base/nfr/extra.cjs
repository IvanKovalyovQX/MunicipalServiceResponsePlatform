const L=require('./lib.cjs');const {U,pw,go,D}=L;const {check,SPACING}=require('./res.cjs');
(async()=>{const b=await pw.chromium.launch();
const fresh=async(loc='en',w=1280,h=800)=>{const c=await b.newContext({viewport:{width:w,height:h}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);return p;};
const active=p=>p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.getAttribute('name')||document.activeElement.innerText.slice(0,40)));
// Google off, and arriving late
let p=await fresh();await p.route('**/auth/providers',r=>r.fulfill({json:{google:false}}));await go(p,U.res+'/sign-in');
console.log('google off order',L.walkSummary(await L.walk(p)).order.replace(/@\d+,\d+/g,''),'divider',await p.getByText('or by email').count());
p=await fresh();let release;const gate=new Promise(r=>release=r);await p.route('**/auth/providers',async r=>{await gate;await r.continue();});await go(p,U.res+'/sign-in');await p.fill('input[type=email]','typed@example.test');await p.locator('input[type=email]').focus();release();await p.waitForTimeout(1200);
console.log('late google: focus',await active(p),'value kept',await p.inputValue('input[type=email]')==='typed@example.test',L.walkSummary(await L.walk(p)).order.replace(/@\d+,\d+/g,''));
// aria tree of header and sign-in
for(const loc of ['en','uk']){p=await fresh(loc);await go(p,U.res+'/sign-in');await p.locator('main button',{hasText:/Diia|Дію/}).click();await p.waitForTimeout(300);console.log(await p.locator('body').ariaSnapshot());}
// notices and refused
p=await fresh();for(const q of ['?error=x','?error=GOOGLE_EMAIL_UNVERIFIED','?reauth=1']){await go(p,U.res+'/sign-in'+q);await check(p,'notice res '+q,{walkIt:false});console.log(' alert',JSON.stringify(await p.locator('main [role]').evaluateAll(a=>a.map(e=>e.getAttribute('role')+':'+e.innerText.slice(0,60)))));}
for(const [app,n] of [[U.res,'res'],[U.portal,'portal'],[U.panel,'panel']]){await go(p,app+'/sign-in');await p.fill('input[type=email]','nobody-'+n+'@example.test');await p.fill('input[type=password]','Wrong-password-1234');await p.locator('form button[type=submit]').click();await p.waitForTimeout(1500);console.log(n,'refused focus',await active(p));await check(p,'refused '+n,{walkIt:n==='res'});}
// too many attempts
await go(p,U.res+'/sign-in');await p.fill('input[type=email]','nobody-many@example.test');await p.fill('input[type=password]','Wrong-password-1234');for(let i=0;i<12;i++){await p.locator('form button[type=submit]').click();await p.waitForTimeout(350);}console.log('many',(await p.locator('form').innerText()).slice(0,160).replace(/\n/g,' '),'focus',await active(p));
// waiting state
let hold;p=await fresh();await p.route('**/auth/**',async r=>{if(r.request().method()==='POST'){await new Promise(x=>hold=x);}await r.continue().catch(()=>{});});await go(p,U.res+'/sign-in');await p.fill('input[type=email]','nobody-wait@example.test');await p.fill('input[type=password]','Wrong-password-1234');const sub=p.locator('form button[type=submit]');await sub.focus();await p.keyboard.press('Enter');await p.waitForTimeout(500);
console.log('waiting',JSON.stringify(await sub.evaluate(e=>{const s=getComputedStyle(e);return {busy:e.getAttribute('aria-busy'),dis:e.getAttribute('aria-disabled'),opacity:s.opacity,cursor:s.cursor,outline:s.outlineStyle,focused:document.activeElement===e,text:e.innerText,live:[...document.querySelectorAll('[role=status]')].map(x=>x.innerText)};})));await p.screenshot({path:D+'/shots/waiting.png'});hold&&hold();
// expired session notices
const c=await b.newContext({storageState:D+'/state_noacc.json'});const q=await c.newPage();await go(q,U.panel+'/');await fetch(U.ctl+'/endSessions',{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:'email=pa-a2%40example.test'});await q.reload();await q.waitForTimeout(2000);console.log('panel after end',q.url(),(await q.locator('main').innerText()).slice(0,120).replace(/\n/g,' '));await check(q,'panel expired',{walkIt:false});
// client-side navigation on pages before sign-in
p=await fresh();await go(p,U.res+'/sign-in');const nav=[];for(const n of ['Create an account','Already have an account? Sign in','Forgot your password?']){await p.getByRole('link',{name:n}).click();await p.waitForTimeout(700);nav.push([n,await active(p)]);}await go(p,U.portal+'/sign-in');for(const n of ['Forgot your password?','Sign in','Request access']){await p.locator('main').getByRole('link',{name:n}).first().click();await p.waitForTimeout(900);nav.push([n,await active(p)]);}console.log('NAV',JSON.stringify(nav));
await b.close();})();
