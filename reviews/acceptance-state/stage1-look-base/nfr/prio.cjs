const L=require('./lib.cjs');const {U,pw,go,D}=L;const {check,SPACING}=require('./res.cjs');
const clock=now=>fetch(U.ctl+'/clock',{method:'POST',redirect:'manual',headers:{'content-type':'application/x-www-form-urlencoded'},body:'now='+encodeURIComponent(now)});
const badges=p=>p.evaluate(()=>[...document.querySelectorAll('[class*=_badge_],[class*=riority]')].map(e=>{const s=getComputedStyle(e);return [e.innerText,s.color,s.backgroundColor,e.querySelector('svg')?.innerHTML.slice(0,30),e.querySelector('svg')?.getAttribute('aria-hidden')];}).filter((v,i,a)=>a.findIndex(x=>x[0]===v[0]&&x[2]===v[2])===i));
(async()=>{const b=await pw.chromium.launch();
try{
 await clock('2027-02-01T09:00:00Z');await new Promise(r=>setTimeout(r,75000));
 for(const loc of ['en','uk']){
  const c=await b.newContext({storageState:D+'/state_exw.json',viewport:{width:1280,height:900}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);
  for(const q of ['','?status=CLOSED','?status=REJECTED','?status=DONE']){await go(p,U.portal+'/complaints'+q);await check(p,`${loc} exw list${q}`,{walkIt:false,axeIt:q===''});console.log(' badges',JSON.stringify(await badges(p)));}
  await go(p,U.portal+'/complaints');
  const f=p.getByRole('button',{name:/^(Filters|Фільтри)$/});if(await f.count()&&await f.isVisible())await f.click();
  console.log('selects',JSON.stringify(await p.evaluate(()=>[...document.querySelectorAll('select,input[type=date]')].map(e=>[e.name,Math.round(e.getBoundingClientRect().height),getComputedStyle(e).borderTopColor]))));
  await check(p,`${loc} exw filters`,{axeIt:false,walkIt:loc==='en'});
  await go(p,U.portal+'/complaints/99cbac3b-3614-4692-8dc3-0363611058ba');console.log(' badges card',JSON.stringify(await badges(p)));
  const rej=p.getByRole('button',{name:/^(Reject|Відхилити)$/});await rej.click();await p.waitForTimeout(600);
  console.log('focus after open',await p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.name||document.activeElement.innerText?.slice(0,40))));
  await check(p,`${loc} exw reject form`,{walkIt:loc==='en'});
  const sub=p.locator('form button[type=submit]').last();if(await sub.count()){await sub.click();await p.waitForTimeout(600);console.log('ERR focus',await p.evaluate(()=>[document.activeElement.tagName,document.activeElement.name,document.activeElement.getAttribute('aria-invalid'),(document.activeElement.getAttribute('aria-describedby')||'').split(' ').map(i=>document.getElementById(i)?.innerText).join('|')]));await check(p,`${loc} exw reject ERR`,{walkIt:false,axeIt:false});}
  await c.close();
 }
 const c=await b.newContext({storageState:D+'/state_r2.json',viewport:{width:1280,height:900}});const p=await c.newPage();await go(p,U.res+'/my-complaints');await check(p,'res list priority',{walkIt:false});console.log(' badges',JSON.stringify(await badges(p)),(await p.locator('main').innerText()).replace(/\n/g,' ').slice(0,700));
}finally{await clock('');console.log('clock restored');await b.close();}
})();
