const p=S.pl; const out=[]; const d='/Users/ivn/Documents/github/mspr/reviews/acceptance-state/stage1-missed-checks/b3/';
const sw=()=>p.evaluate(()=>{const g=document.querySelector('[role=dialog],[role=alertdialog]'); return [document.documentElement.scrollWidth, g?g.scrollWidth+'/'+g.clientWidth+' right='+Math.round(g.getBoundingClientRect().right):null]});
for (const n of ['ЖЖЖ','🚧']) {
  const card=p.locator('main article').filter({hasText:n});
  await card.getByRole('button',{name:/Редагувати/}).click(); await p.waitForTimeout(600); out.push({edit:n,sw:await sw()}); await p.screenshot({path:d+`ch4-edit-${n==='🚧'?'emoji':'nospace'}.png`}); await p.getByRole('dialog').getByRole('button',{name:'Скасувати'}).click(); await p.waitForTimeout(400);
  await card.getByRole('button',{name:/Вимкнути/}).click(); await p.waitForTimeout(600); const g=p.getByRole('alertdialog').or(p.getByRole('dialog')); if(await g.count()){out.push({disable:n,sw:await sw()}); await p.screenshot({path:d+`ch4-disable-${n==='🚧'?'emoji':'nospace'}.png`}); await g.getByRole('button',{name:'Скасувати'}).click(); await p.waitForTimeout(400);} else out.push({disable:n,noDialog:true});
}
// rename a reason into a look-alike through the edit dialog
const c=p.locator('main article').filter({hasText:'Дублікат.'});
await c.getByRole('button',{name:/Редагувати/}).click(); await p.waitForTimeout(500);
let g=p.getByRole('dialog'); await g.getByRole('textbox',{name:'Назва українською'}).fill('дублікат'); await g.getByRole('button',{name:'Зберегти'}).click(); await p.waitForTimeout(1000);
out.push({renameToExisting:(await g.innerText()).replace(/\n+/g,'|')}); await g.getByRole('button',{name:'Скасувати'}).click();
await S.ctl('newResident',{name:'r7',locale:'uk'});
const ids=[]; for (let i=0;i<3;i++){ const r=await S.ctl('submitText',{who:'r7',category:'Road surfacing',district:'West',text:'CH4 звернення '+(i+1),mediaIds:'',objectId:''}); const id=r.match(/"id":"([^"]+)"/)?.[1]; ids.push(id||r); if(id) await S.ctl('showAndFollow',{complaintId:id,follower:'r2'}); }
S.c4=ids; out.push(ids);
return out;
