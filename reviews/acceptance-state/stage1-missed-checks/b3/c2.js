const out={}; const g=S.guest, r2=S.r2, r1=S.r1;
out.show=await S.decideUI({'Опис':'Показувати','Фото 1 з 2':'Показувати','Відео':'Показувати'});
await g.reload(); await r2.reload(); await g.waitForTimeout(2000);
out.shown={guest:await S.pub(g)};
// SPA navigation away, hide, go back
await g.getByRole('link',{name:/вулиця Центральна, 2/}).click(); await g.waitForTimeout(2000);
await r2.getByRole('link',{name:'Мої звернення'}).click(); await r2.waitForTimeout(1500);
out.objectWin=(await g.locator('body').innerText()).slice(0,900);
out.objectImgs=await g.locator('[role=dialog] img, aside img').count();
out.hide=await S.decideUI({'Опис':'Приховати','Фото 1 з 2':'Приховати','Фото 2 з 2':'Приховати','Відео':'Приховати'});
const watch=()=>{window.__seen=[]; new MutationObserver(()=>{const m=document.querySelector('main'); if(!m) return; const t=m.innerText; const s=(t.includes('CHARTER1')?'TEXT ':'')+(m.querySelectorAll('img[alt^="Фото"]').length)+'img '+(m.querySelector('video')?'video':''); if(window.__seen.at(-1)!==s) window.__seen.push(s)}).observe(document.body,{subtree:true,childList:true,characterData:true});};
for (const [k,p] of [['guest',g],['r2',r2]]) { await p.evaluate(watch); await p.goBack(); await p.waitForTimeout(3000); out[k+'back']={seen:await p.evaluate(()=>window.__seen), now:await S.pub(p)}; }
// full page load elsewhere then back
for (const [k,p] of [['guest',g],['r2',r2]]) { await p.goto('http://localhost:8373/help').catch(()=>{}); await p.waitForTimeout(800); await p.goBack(); await p.waitForTimeout(2500); out[k+'back2']=await S.pub(p); }
// now show only photo 2; r1 goes away and back
await r1.reload(); await r1.waitForTimeout(1500); out.r1allHidden=await S.pub(r1);
await r1.getByRole('link',{name:'Мої звернення'}).first().click(); await r1.waitForTimeout(1200);
out.one=await S.decideUI({'Фото 2 з 2':'Показувати'});
await r1.evaluate(watch); await r1.goBack(); await r1.waitForTimeout(2500); out.r1back={seen:await r1.evaluate(()=>window.__seen), now:await S.pub(r1)};
await g.reload(); await g.waitForTimeout(2000); out.guestPhoto2=await S.pub(g);
return out;
