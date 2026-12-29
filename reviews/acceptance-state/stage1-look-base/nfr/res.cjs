const L=require('./lib.cjs');const {U,pw,go,D,measure,axe,walk,walkSummary}=L;
const CITY=U.res+'/cities/11111111-1111-4111-8111-111111111111';
const SPACING=require('./reflow.cjs').SPACING;
// compact output: only what is out of line
async function check(p,l,{walkIt=true,axeIt=true,shot=true}={}){
  const m=await p.evaluate(measure);const o={};
  for(const k of ['text','small','small16','borders','icons','targets','clipped','overlap'])if(m[k]?.length)o[k]=m[k].slice(0,8);
  o.min=m.minText;if(m.overflow)o.overflow=m.overflow;if(m.dialogOverflow)o.dialogOverflow=m.dialogOverflow;o.h=m.headings;o.title=m.title;
  console.log('## '+l,JSON.stringify(o));
  if(axeIt){const a=await L.axe(p);if(a.length)console.log('  axe',JSON.stringify(a));}
  if(shot)await p.screenshot({path:D+'/shots/'+l.replace(/[^\p{L}\p{N}-]+/gu,'_')+'.png',fullPage:true});
  if(walkIt){const s=walkSummary(await walk(p));const bad=s.bad.filter(x=>!/^(УК|EN) –/.test(x));console.log('  tab',s.order.replace(/@\d+,\d+/g,'').slice(0,600),'| min',s.minRatio,'| bad',JSON.stringify(bad).slice(0,900));}
}
module.exports={check,SPACING,CITY};
if(require.main===module)(async()=>{const b=await pw.chromium.launch();
for(const loc of ['en','uk']){
 const c=await b.newContext({storageState:D+'/state_r2.json',viewport:{width:1280,height:800}});await c.addInitScript(l=>localStorage.setItem('msrp.locale',l),loc);const p=await c.newPage();p.setDefaultTimeout(8000);
 const active=()=>p.evaluate(()=>document.activeElement.tagName+':'+(document.activeElement.getAttribute('name')||document.activeElement.innerText.slice(0,50)));
 const step=async(l,f,o)=>{try{await f();await p.waitForTimeout(800);await check(p,`${loc} res ${l}`,o);}catch(e){console.log('FAILSTEP',loc,l,e.message.slice(0,300));}};
 await step('city',()=>go(p,CITY));
 await step('district',()=>go(p,CITY+'/districts/c1058917-e54d-422d-86d6-9da863aa072c'));
 await step('search',async()=>{await go(p,CITY);await p.locator('main input, aside input').first().fill('центральна 6');await p.keyboard.press('Enter');await p.waitForTimeout(1500);});
 await step('object',async()=>{await p.locator('a[href*="object="]').first().click();await p.waitForSelector('dialog[open]');await p.waitForTimeout(1500);});
 console.log('  focused',await active(),JSON.stringify(await p.locator('dialog[open] button, dialog[open] a').allInnerTexts()));
 await step('form',async()=>{await p.locator('dialog[open]').getByRole('button',{name:/report|complain|повідом|поскарж|подати/i}).first().click();await p.waitForTimeout(1000);});
 console.log('  focused',await active());
 await step('form ERR',async()=>{await p.locator('dialog[open] form button[type=submit]').last().click();},{walkIt:false});
 console.log('  focused',await active());
 await step('my',()=>go(p,U.res+'/my-complaints'));
 await step('complaint closed',()=>go(p,U.res+'/my-complaints/ed000e81-1c3d-4a2a-8e3b-686c55cb07e1'));
 await step('complaint reopened',()=>go(p,U.res+'/my-complaints/3a86d54e-bbb0-4d55-8285-ebc300b31a2d'));
 await step('account',()=>go(p,U.res+'/account'));
 await go(p,CITY);const nav=[];for(const sel of ['header a[href="/my-complaints"]','main li a','header a[href="/account"]','header a[href="/"]']){try{await p.locator(sel).first().click();await p.waitForTimeout(1500);nav.push([sel,await active()]);}catch(e){nav.push([sel,'fail'])}}
 console.log(loc,'NAVFOCUS',JSON.stringify(nav));
 for(const [w,h] of [[360,640],[320,640]]){await p.setViewportSize({width:w,height:h});for(const [n,u] of [['city',CITY],['my',U.res+'/my-complaints'],['complaint',U.res+'/my-complaints/3a86d54e-bbb0-4d55-8285-ebc300b31a2d'],['account',U.res+'/account']])await step(`${w} ${n}`,async()=>{await go(p,u);if(w===320)await p.addStyleTag({content:SPACING});},{walkIt:w===320,axeIt:false});}
 await c.close();}
await b.close();})();
