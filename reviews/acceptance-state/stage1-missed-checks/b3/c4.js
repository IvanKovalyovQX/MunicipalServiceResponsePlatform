const out={}; const g=S.guest; const a=S.c1;
const item=async()=>{ const t=await g.locator('body').innerText(); const s=t.split('У роботі та в черзі')[1]||''; return s.slice(0,420); };
await g.goto('http://localhost:8373/complaints/'+a.id); await g.waitForTimeout(1500);
await g.getByRole('link',{name:/вулиця Центральна, 2/}).click(); await g.waitForTimeout(2500);
out.winAllHidden=await item();
// window stays open while items are shown: then leave and come back
out.dec=await S.decideUI({'Опис':'Показувати'});
out.winOpen=await item();
await g.goBack(); await g.waitForTimeout(2000); out.page=await S.pub(g);
await g.goForward(); await g.waitForTimeout(2500); out.winAfter=await item();
await S.decideUI({'Фото 1 з 2':'Показувати','Фото 2 з 2':'Показувати','Відео':'Показувати','Опис':'Приховати'});
await g.reload(); await g.waitForTimeout(2500); out.winReload=await item();
await g.goto('http://localhost:8373/complaints/'+a.id); await g.waitForTimeout(2000); out.filesNoText=await S.pub(g);
await g.getByRole('button',{name:'EN – English'}).click(); await g.waitForTimeout(800); out.en=await S.pub(g); await g.getByRole('button',{name:'УК – Українська'}).click();
return out;
