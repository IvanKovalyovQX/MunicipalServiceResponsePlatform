const out={}; const g=S.guest; const a=S.c1;
const shots='/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/';
out.r=[];
for (const mode of ['slow','offline']) {
  await S.decideUI({'Опис':'Показувати','Фото 1 з 2':'Показувати','Фото 2 з 2':'Показувати','Відео':'Показувати'});
  await g.goto('http://localhost:8373/complaints/'+a.id); await g.waitForTimeout(2000);
  await g.getByRole('link',{name:/вулиця Центральна, 2/}).click(); await g.waitForTimeout(2000);
  await S.decideUI({'Опис':'Приховати','Фото 1 з 2':'Приховати','Фото 2 з 2':'Приховати','Відео':'Приховати'});
  const urls=[]; const h=async(route)=>{ const u=route.request().url(); if(u.includes(a.id)){urls.push(u.replace(/\?.*/,'')); if(mode==='slow'){await new Promise(r=>setTimeout(r,6000)); return route.continue();} return route.abort();} return route.continue(); };
  await g.route('**/api/**',h);
  await g.goBack(); await g.waitForTimeout(2000);
  const early=await S.pub(g); await g.screenshot({path:shots+`ch1-back-${mode}.png`,fullPage:true});
  await g.waitForTimeout(12000);
  const late=await S.pub(g); const body=(await g.locator('main').innerText()).slice(0,500);
  await g.unroute('**/api/**',h);
  out.r.push({mode,urls,early,late,body});
}
return out;
