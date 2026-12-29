S.mk=async(text)=>{ const f=await S.ctl('files',{who:'r1',photos:1,videos:0}); const ids=f.match(/"[0-9a-f-]{36}"/g); const r=await S.ctl('submitText',{who:'r1',category:'Road surfacing',district:'West',text,mediaIds:'['+ids.join(',')+']',objectId:''}); const id=r.match(/"id":"([^"]+)"/)?.[1]; return {id, r:r.slice(0,200)}; };
const c=await S.mk('b4 C: яма біля будинку, для перевірки причин'); S.C=c;
const fo=await S.ctl('showAndFollow',{complaintId:c.id,follower:'r2'});
const p=S.pl;
await p.getByRole('button',{name:'Add reason'}).click(); const d=p.getByRole('dialog');
await d.getByLabel('Name in Ukrainian').fill('Приватна територія'); await d.getByLabel('Name in English').fill('Private property'); await d.getByRole('button',{name:/Save|Add/}).click(); await p.waitForTimeout(1500);
return [c,fo, await S.txt(), await p.getByRole('status').allInnerTexts()];
